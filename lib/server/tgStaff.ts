import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { upcoming, whenText, type EventItem } from "@/lib/content/events";
import { SITE_URL } from "@/lib/site";
import { eventBotLink, eventShareUrl } from "@/lib/eventLinks";
import { escapeHtml, parseCommand, type Keyboard, type TgCallback, type TgMessage, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import {
  applyText, advance, back, buildEvent, checkinTicket, editField, editKeyboard, eventToDraft, flow, isBackWord, migrateDraft, navRow, parseWho, previewKeyboard, previewText,
  promptFor, staffMenu, tagsKeyboard, withLinks, type EventDraft, type StaffRole, type Step,
} from "@/lib/telegram/staff";
import { deleteItem, getContent, saveItem } from "./contentStore";
import { checkIn } from "./eventTickets";
import { ownerEventForTicket, ticketHolderName } from "./eventApplications";
import { applyReport, reportPreview, reviewPayment, type ReportTarget } from "./moderation";
import { supabaseAdmin } from "./supabase";
import { send, tg, tgFileBytes, tgUpload } from "./tgBot";
import { announceEvent } from "./tgEvents";
import { activeDraftKind, dropDraft as dropBotDraft, loadDraft as loadEventDraft, saveDraft as saveBotDraft } from "./botDrafts";

// Команда бота: модераторы добавляют ивенты (обложка, описание, ссылка на регистрацию), админы — то же
// плюс статистика, оплаты Pro, жалобы комьюнити и состав команды. Роли выдаются в админке (таблица bot_staff).
// Права проверяются при каждом сообщении и нажатии кнопки.

type Db = SupabaseClient;
const BUCKET = "event-covers";
const STAFF_COMMANDS = {
  moderator: [{ command: "event", description: "Добавить ивент" }, { command: "events", description: "Ивенты" }, { command: "staff", description: "Панель модератора" }, { command: "cancel", description: "Отменить черновик" }],
  admin: [
    { command: "staff", description: "Панель администратора" }, { command: "event", description: "Добавить ивент" }, { command: "events", description: "Ивенты" },
    { command: "stats", description: "Статистика" }, { command: "pays", description: "Оплаты Pro" }, { command: "reports", description: "Жалобы" }, { command: "team", description: "Команда бота" }, { command: "cancel", description: "Отменить черновик" },
  ],
};

/** Роль автора сообщения. Приглашение по @username привязывается к ID при первом сообщении. */
export async function staffRole(db: Db, from: TgUserLite): Promise<StaffRole | null> {
  const { data } = await db.from("bot_staff").select("role").eq("telegram_id", from.id).maybeSingle();
  if (data) return data.role as StaffRole;
  if (!from.username) return null;
  const { data: pending } = await db.from("bot_staff").select("id,role").eq("username", from.username.toLowerCase()).is("telegram_id", null).maybeSingle();
  if (!pending) return null;
  await db.from("bot_staff").update({ telegram_id: from.id }).eq("id", pending.id);
  await setStaffCommands(from.id, pending.role as StaffRole);
  return pending.role as StaffRole;
}

/** Команды в меню бота для члена команды (видны только в его чате). */
export async function setStaffCommands(chatId: number, role: StaffRole | null) {
  const scope = { type: "chat", chat_id: chatId };
  if (!role) return tg("deleteMyCommands", { scope });
  return tg("setMyCommands", { scope, commands: [...STAFF_COMMANDS[role], { command: "app", description: "Открыть UniHelper" }] });
}

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "";
/** Ссылки на запись для рассылки: без входа — регистрация, после неё сразу запись на этот ивент. */
const linksText = (id: string) =>
  [`Ссылка на запись: ${eventShareUrl(SITE_URL, id)}`, ...(BOT ? [`В боте: ${eventBotLink(BOT, id)}`] : [])].join("\n");

const log = (db: Db, from: TgUserLite, role: StaffRole, action: string, ref?: string) =>
  db.from("bot_actions").insert({ telegram_id: from.id, role, action, ref: ref ?? null }).then(() => undefined);

// ── Черновик ивента ──

async function loadDraft(db: Db, id: number): Promise<EventDraft | null> {
  const d = await loadEventDraft<EventDraft>(db, id, "event");
  return d ? migrateDraft(d) : null;
}
const saveDraft = (db: Db, id: number, d: EventDraft) => saveBotDraft(db, id, "event", d);
const dropDraft = (db: Db, id: number) => dropBotDraft(db, id, "event");

async function ask(chatId: number, d: EventDraft) {
  if (d.step === "preview") return showPreview(chatId, d);
  const p = promptFor(d);
  return send(chatId, p.text, p.keyboard);
}

async function showPreview(chatId: number, d: EventDraft) {
  const caption = `<b>Предпросмотр</b>\n\n${previewText(d)}`;
  if (d.cover) {
    const r = await tg("sendPhoto", { chat_id: chatId, photo: d.cover, caption: caption.slice(0, 1024), parse_mode: "HTML", reply_markup: previewKeyboard(d) });
    if (r.ok) return r;
  }
  return send(chatId, caption, previewKeyboard(d));
}

/** Обложка: самое крупное фото (или картинка-файл) → хранилище event-covers → публичная ссылка. */
async function uploadCover(db: Db, m: TgMessage): Promise<string | null> {
  const photo = m.photo?.length ? [...m.photo].sort((a, b) => b.width * b.height - a.width * a.height).find((p) => (p.file_size ?? 0) <= 5_000_000) : null;
  const doc = !photo && m.document?.mime_type && /^image\/(jpeg|png|webp)$/.test(m.document.mime_type) ? m.document : null;
  const fileId = photo?.file_id ?? doc?.file_id;
  if (!fileId) return null;
  const f = await tgFileBytes(fileId);
  if (!f) return null;
  const ext = (f.path.split(".").pop() ?? "jpg").toLowerCase();
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const name = `${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}-${randomBytes(4).toString("hex")}.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`;
  const { error } = await db.storage.from(BUCKET).upload(name, f.bytes, { contentType: type, upsert: false });
  if (error) {
    console.error("[tg-staff] cover", error.message);
    return null;
  }
  return db.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
}

/** Удалить файл обложки из нашего хранилища (чужие ссылки не трогаем). */
async function removeCover(db: Db, url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  if (!url || i < 0) return;
  const { error } = await db.storage.from(BUCKET).remove([decodeURIComponent(url.slice(i + marker.length))]);
  if (error) console.error("[tg-staff] cover remove", error.message);
}

/** Черновик отменён: загруженная для него обложка больше не нужна (обложку опубликованного ивента не трогаем). */
async function dropDraftWithCover(db: Db, id: number, d: EventDraft | null) {
  if (d?.cover && d.cover !== d.origCover) await removeCover(db, d.cover);
  await dropDraft(db, id);
}

async function publish(db: Db, from: TgUserLite, role: StaffRole, chatId: number, d: EventDraft) {
  if (d.eventId) return saveEdit(db, from, role, chatId, d);
  const id = `ev-${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
  const ev = buildEvent(d, id);
  const r = await saveItem("events", ev);
  if (!r.ok) return send(chatId, `Не получилось сохранить ивент: ${escapeHtml(r.error)}`);
  await dropDraft(db, from.id);
  await log(db, from, role, "event_create", id);
  await send(chatId, `<b>Опубликовано.</b> «${escapeHtml(ev.title)}» уже в ленте ивентов.\n\n${linksText(id)}`, { inline_keyboard: [[{ text: "Открыть на сайте", url: `${SITE_URL}/events#${id}` }], [{ text: "Добавить ещё", callback_data: "st:new" }]] });
  // Админам — уведомление о новом ивенте от модератора.
  if (role === "moderator") {
    const { data: admins } = await db.from("bot_staff").select("telegram_id").eq("role", "admin").not("telegram_id", "is", null);
    const who = from.username ? `@${from.username}` : escapeHtml(from.first_name ?? String(from.id));
    for (const a of admins ?? []) await send(a.telegram_id as number, `Модератор ${who} добавил ивент «${escapeHtml(ev.title)}» — ${whenText(ev)}.`, { inline_keyboard: [[{ text: "Открыть", url: `${SITE_URL}/events#${id}` }]] });
  }
  // Подписчикам с подходящими направлениями.
  const sent = await announceEvent(ev).catch(() => null);
  if (sent?.sent) await send(chatId, `Разослано подписчикам: ${sent.sent}.`);
}

/** Сохранить правку опубликованного ивента: записавшиеся, продвижение и ID остаются прежними. */
async function saveEdit(db: Db, from: TgUserLite, role: StaffRole, chatId: number, d: EventDraft) {
  const id = d.eventId!;
  if (!(await canTouchEvent(db, from, role, id))) return send(chatId, "Править можно только свои ивенты.");
  const cur = ((await getContent("events")) as EventItem[]).find((e) => e.id === id);
  if (!cur) {
    await dropDraftWithCover(db, from.id, d);
    return send(chatId, "Этого ивента уже нет на сайте — изменения не сохранены.");
  }
  const ev: EventItem = { ...buildEvent(d, id), registered: cur.registered, isPromoted: cur.isPromoted };
  const r = await saveItem("events", ev);
  if (!r.ok) return send(chatId, `Не получилось сохранить: ${escapeHtml(r.error)}`);
  if (d.origCover && d.origCover !== ev.cover) await removeCover(db, d.origCover);
  await dropDraft(db, from.id);
  await log(db, from, role, "event_edit", id);
  await send(chatId, `<b>Сохранено.</b> «${escapeHtml(ev.title)}» обновлён на сайте.`, { inline_keyboard: [[{ text: "Открыть на сайте", url: `${SITE_URL}/events#${id}` }], [{ text: "Мои ивенты", callback_data: "st:events" }]] });
}

// ── Ивенты: список, правка и удаление ──

async function ownEventIds(db: Db, tgId: number): Promise<Set<string>> {
  const { data } = await db.from("bot_actions").select("ref").eq("action", "event_create").eq("telegram_id", tgId).limit(500);
  return new Set((data ?? []).map((x) => x.ref as string));
}

async function listEvents(db: Db, from: TgUserLite, role: StaffRole, chatId: number) {
  const all = upcoming((await getContent("events")) as EventItem[]);
  const own = role === "admin" ? null : await ownEventIds(db, from.id);
  const list = (own ? all.filter((e) => own.has(e.id)) : all).slice(0, 10);
  if (!list.length) return send(chatId, own ? "Ты пока не добавлял ивентов. Нажми «Добавить ивент»." : "Предстоящих ивентов нет.", { inline_keyboard: [[{ text: "Добавить ивент", callback_data: "st:new" }]] });
  await send(chatId, `<b>${own ? "Твои ивенты" : "Предстоящие ивенты"}</b> (${list.length}${own ? "" : ` из ${all.length}`})`);
  for (const e of list) {
    await send(chatId, `<b>${escapeHtml(e.title)}</b>\n${whenText(e)} · ${escapeHtml(e.location)}\n${escapeHtml(e.organizer)}\n\n${linksText(e.id)}`, {
      inline_keyboard: [[{ text: "Открыть", url: `${SITE_URL}/events#${e.id}` }, { text: "Изменить", callback_data: `st:evedit:${e.id}` }, { text: "Удалить", callback_data: `st:evdel:${e.id}` }]],
    });
  }
}

async function canTouchEvent(db: Db, from: TgUserLite, role: StaffRole, id: string) {
  return role === "admin" || (await ownEventIds(db, from.id)).has(id);
}

// ── Админ: статистика, оплаты, жалобы, команда ──

async function stats(db: Db, chatId: number) {
  const n = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = (t: string) => db.from(t).select("*", { count: "exact", head: true });
  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const [accounts, active, tgLinked, payPending, payApproved, reports, staff] = await Promise.all([
    n(head("user_state")),
    n(head("user_state").gte("updated_at", weekAgo)),
    n(head("user_state").not("telegram_id", "is", null)),
    n(head("pro_launch_payments").eq("status", "pending")),
    n(head("pro_launch_payments").eq("status", "approved")),
    n(head("community_reports").eq("status", "open")),
    n(head("bot_staff")),
  ]);
  const soon = upcoming((await getContent("events")) as EventItem[]).length;
  return send(chatId, [
    "<b>Статистика UniHelper</b>",
    `Аккаунтов: ${accounts} (активны за неделю: ${active})`,
    `Подключили Telegram: ${tgLinked}`,
    `Оплаты Pro: на проверке ${payPending}, подтверждено ${payApproved}`,
    `Открытых жалоб: ${reports}`,
    `Предстоящих ивентов: ${soon}`,
    `Команда бота: ${staff}`,
  ].join("\n"), { inline_keyboard: [[{ text: "Оплаты", callback_data: "st:pays" }, { text: "Жалобы", callback_data: "st:reports" }], [{ text: "Админка", url: `${SITE_URL}/admin` }]] });
}

async function payments(db: Db, chatId: number) {
  const { data } = await db.from("pro_launch_payments").select("id,amount,created_at,receipt,receipt_type").eq("status", "pending").order("created_at").limit(5);
  if (!data?.length) return send(chatId, "Оплат на проверке нет.");
  for (const p of data) {
    const caption = `<b>Оплата Pro</b> · ${Number(p.amount ?? 30000).toLocaleString("ru-RU")} сум · ${new Date(p.created_at).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" })}\nID: <code>${p.id.slice(0, 8)}</code>`;
    const kb: Keyboard = { inline_keyboard: [[{ text: "Подтвердить", callback_data: `st:pay:a:${p.id}` }, { text: "Отклонить", callback_data: `st:pay:r:${p.id}` }]] };
    const bytes = Buffer.from(String(p.receipt ?? ""), "base64");
    const isImg = /^image\//.test(String(p.receipt_type));
    const r = bytes.length
      ? await tgUpload(isImg ? "sendPhoto" : "sendDocument", { chat_id: chatId, caption, parse_mode: "HTML", reply_markup: JSON.stringify(kb) }, { field: isImg ? "photo" : "document", bytes, name: isImg ? "receipt.jpg" : "receipt.pdf", type: String(p.receipt_type || "application/octet-stream") })
      : { ok: false };
    if (!r.ok) await send(chatId, `${caption}\n(чек не открылся — посмотри в админке)`, kb);
  }
}

async function reports(db: Db, chatId: number) {
  const { data } = await db.from("community_reports").select("id,target_type,target_id,reason,created_at").eq("status", "open").order("created_at").limit(5);
  if (!data?.length) return send(chatId, "Открытых жалоб нет.");
  for (const r of data) {
    const pv = await reportPreview(db, { type: r.target_type, id: r.target_id } as ReportTarget);
    const kind = { post: "проект", message: "сообщение", profile: "карточка", org: "организация" }[r.target_type as ReportTarget["type"]] ?? r.target_type;
    await send(chatId, `<b>Жалоба</b> на ${kind}: ${escapeHtml(r.reason ?? "")}\n\n${escapeHtml((pv?.text ?? "(материал удалён)").slice(0, 700))}`, {
      inline_keyboard: [[{ text: "Скрыть", callback_data: `st:rep:hide:${r.id}` }, { text: "Отклонить жалобу", callback_data: `st:rep:dismiss:${r.id}` }]],
    });
  }
}

async function team(db: Db, chatId: number) {
  const { data } = await db.from("bot_staff").select("telegram_id,username,role,label").order("role").order("created_at");
  const lines = (data ?? []).map((s) => `• ${s.role === "admin" ? "админ" : "модератор"}: ${s.username ? `@${escapeHtml(s.username)}` : ""}${s.telegram_id ? ` <code>${s.telegram_id}</code>` : " (ещё не писал боту)"}${s.label ? ` — ${escapeHtml(s.label)}` : ""}`);
  return send(chatId, ["<b>Команда бота</b>", ...lines, "", "Добавить модератора: <code>/mod @username</code> или <code>/mod 123456789</code>", "Убрать: <code>/unmod @username</code>", "Админов назначают в админке сайта."].join("\n"));
}

async function addModerator(db: Db, from: TgUserLite, chatId: number, arg: string) {
  const who = parseWho(arg);
  if (!who) return send(chatId, "Укажи @username или числовой Telegram ID: <code>/mod @username</code>. Свой ID человек узнает командой /id.");
  const row: Record<string, unknown> = { role: "moderator", added_by: `tg:${from.id}`, ...("telegramId" in who ? { telegram_id: who.telegramId } : { username: who.username }) };
  const { data: exists } = await db.from("bot_staff").select("role").or("telegramId" in who ? `telegram_id.eq.${who.telegramId}` : `username.eq.${who.username}`).maybeSingle();
  if (exists) return send(chatId, exists.role === "admin" ? "Это администратор — его права меняются только в админке." : "Он уже модератор.");
  const { error } = await db.from("bot_staff").insert(row);
  if (error) return send(chatId, "Не получилось добавить. Попробуй ещё раз.");
  if ("telegramId" in who) await setStaffCommands(who.telegramId, "moderator");
  await log(db, from, "admin", "mod_add", "telegramId" in who ? String(who.telegramId) : who.username);
  return send(chatId, `Готово: ${"telegramId" in who ? `<code>${who.telegramId}</code>` : `@${escapeHtml(who.username)}`} — модератор. Пусть напишет боту /staff.`);
}

async function removeModerator(db: Db, from: TgUserLite, chatId: number, arg: string) {
  const who = parseWho(arg);
  if (!who) return send(chatId, "Укажи @username или числовой ID: <code>/unmod @username</code>.");
  const q = db.from("bot_staff").select("id,telegram_id,role");
  const { data } = await ("telegramId" in who ? q.eq("telegram_id", who.telegramId) : q.eq("username", who.username)).maybeSingle();
  if (!data) return send(chatId, "Такого модератора нет.");
  if (data.role === "admin") return send(chatId, "Администраторов убирают только в админке.");
  await db.from("bot_staff").delete().eq("id", data.id);
  if (data.telegram_id) await setStaffCommands(data.telegram_id as number, null);
  await log(db, from, "admin", "mod_remove", "telegramId" in who ? String(who.telegramId) : who.username);
  return send(chatId, "Модератор убран.");
}

const needAdmin = (chatId: number) => send(chatId, "Это может только администратор.");

// ── Вход: сообщения и кнопки команды ──

/** true — обновление обработано командой бота (дальше обычная логика не нужна). */
export async function handleStaffUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  if (u.callback_query?.data?.startsWith("st:")) return handleCallback(db, u.callback_query);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  // QR билета ученика: /start ci_<билет> — отметка присутствия (только команда бота).
  const ticket = cmd?.cmd === "start" ? checkinTicket(cmd.arg) : null;
  if (ticket) {
    const role = await staffRole(db, m.from);
    // Владелец ивента «по заявке» (не из команды бота) отмечает билеты своего ивента.
    const ownerOf = role === "admin" ? null : await ownerEventForTicket(m.from.id, ticket);
    if (!role && !ownerOf) {
      await send(m.chat.id, "Это билет на ивент UniHelper. Отметить присутствие может только организатор: команда бота или владелец этого ивента.");
      return true;
    }
    const own = role === "admin" ? null : new Set([...(role ? await ownEventIds(db, m.from.id) : []), ...(ownerOf ? [ownerOf] : [])]);
    const r = await checkIn(ticket, `tg:${m.from.id}`, own);
    // Имя из заявки — чтобы на входе сверить человека, а не только QR.
    const who = r.ok ? await ticketHolderName(ticket) : null;
    const whoLine = who ? `\nУчастник: <b>${escapeHtml(who)}</b> — сверь с документом или именем.` : "";
    await send(
      m.chat.id,
      r.ok
        ? r.already ? `Уже отмечено: «${escapeHtml(r.event)}».${whoLine}` : `<b>Присутствие отмечено.</b> «${escapeHtml(r.event)}» — участие появится в портфолио ученика.${whoLine}`
        : r.reason === "not_found" ? "Билет не найден. Попроси ученика открыть билет на сайте ещё раз (раздел «Ивенты»)."
        : r.reason === "cancelled" ? "Запись по этому билету отменена."
        : r.reason === "not_yours" ? "Это билет на чужой ивент: отмечать можно только на своих."
        : "Не получилось отметить. Попробуй ещё раз через минуту.",
    );
    if (role) await log(db, m.from, role, "event_checkin", ticket);
    return true;
  }
  const STAFF_CMDS = ["staff", "admin", "event", "events", "cancel", "draft", "stats", "pays", "reports", "team", "mod", "unmod"];
  if (cmd && !STAFF_CMDS.includes(cmd.cmd)) return false;
  const role = await staffRole(db, m.from);
  if (!role) return false;
  const chatId = m.chat.id;
  const from = m.from;

  if (cmd) {
    switch (cmd.cmd) {
      case "staff": case "admin": {
        const menu = staffMenu(role);
        await send(chatId, menu.text, menu.keyboard);
        return true;
      }
      case "event": {
        const d = advance({ step: "cover" });
        await saveDraft(db, from.id, d);
        await ask(chatId, d);
        return true;
      }
      case "draft": {
        const d = await loadDraft(db, from.id);
        if (!d) await send(chatId, "Черновика нет. Новый ивент: /event");
        else await ask(chatId, d);
        return true;
      }
      case "cancel":
        await dropDraftWithCover(db, from.id, await loadDraft(db, from.id));
        await send(chatId, "Черновик удалён.");
        return true;
      case "events":
        await listEvents(db, from, role, chatId);
        return true;
    }
    if (role !== "admin") {
      await needAdmin(chatId);
      return true;
    }
    if (cmd.cmd === "stats") await stats(db, chatId);
    else if (cmd.cmd === "pays") await payments(db, chatId);
    else if (cmd.cmd === "reports") await reports(db, chatId);
    else if (cmd.cmd === "team") await team(db, chatId);
    else if (cmd.cmd === "mod") await addModerator(db, from, chatId, cmd.arg);
    else if (cmd.cmd === "unmod") await removeModerator(db, from, chatId, cmd.arg);
    return true;
  }

  // Не команда: ввод для черновика ивента (если он есть и это последний открытый мастер).
  if ((await activeDraftKind(db, from.id)) !== "event") return false;
  const d = await loadDraft(db, from.id);
  if (!d) return false;
  const typed = m.text ?? m.caption ?? "";
  if (isBackWord(typed)) {
    const next = back(d);
    await saveDraft(db, from.id, next);
    await ask(chatId, next);
    return true;
  }
  if (d.step === "cover") {
    if (!m.photo?.length && !m.document) {
      await send(chatId, "Пришли обложку как фото или нажми «Без обложки».", promptFor(d).keyboard);
      return true;
    }
    await tg("sendChatAction", { chat_id: chatId, action: "upload_photo" });
    const url = await uploadCover(db, m);
    if (!url) {
      await send(chatId, "Не получилось сохранить картинку (JPG, PNG или WebP до 5 МБ). Пришли другую или нажми «Без обложки».", promptFor(d).keyboard);
      return true;
    }
    // Заменили обложку, загруженную для этого черновика, — старую удаляем (обложку опубликованного ивента — при сохранении).
    if (d.cover && d.cover !== d.origCover) await removeCover(db, d.cover);
    const next = advance({ ...d, cover: url });
    await saveDraft(db, from.id, next);
    await ask(chatId, next);
    return true;
  }
  const text = m.text != null ? withLinks(m.text, m.entities) : withLinks(m.caption ?? "", m.caption_entities);
  if (!text.trim()) {
    await send(chatId, "Сейчас нужен текст.");
    return true;
  }
  const r = applyText(d, text);
  if ("error" in r) {
    await send(chatId, r.error, promptFor(d).keyboard);
    return true;
  }
  await saveDraft(db, from.id, r.draft);
  await ask(chatId, r.draft);
  return true;
}

async function handleCallback(db: Db, cq: TgCallback): Promise<boolean> {
  const answer = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text } : {}) });
  const role = await staffRole(db, cq.from);
  const chatId = cq.message?.chat.id ?? cq.from.id;
  if (!role) {
    await answer("Нет прав");
    return true;
  }
  const from = cq.from;
  const data = cq.data!;
  const [, act, a1, a2] = data.split(":");

  if (act === "new") {
    const d = advance({ step: "cover" });
    await saveDraft(db, from.id, d);
    await answer();
    await ask(chatId, d);
    return true;
  }
  if (act === "events") {
    await answer();
    await listEvents(db, from, role, chatId);
    return true;
  }
  if (act === "evdel" || act === "evdel!" || act === "evedit") {
    const id = data.slice(data.indexOf(":", 3) + 1);
    if (!(await canTouchEvent(db, from, role, id))) {
      await answer("Можно менять только свои ивенты");
      return true;
    }
    const ev = ((await getContent("events")) as EventItem[]).find((e) => e.id === id);
    if (!ev) {
      await answer("Ивента уже нет");
      return true;
    }
    if (act === "evedit") {
      // Правка: ивент становится черновиком с предпросмотром; незаконченный черновик заменяется.
      const prev = await loadDraft(db, from.id);
      if (prev && prev.eventId !== id) await dropDraftWithCover(db, from.id, prev);
      const d = eventToDraft(ev);
      await saveDraft(db, from.id, d);
      await answer();
      if (prev && prev.eventId !== id) await send(chatId, "Незаконченный черновик удалён — открываю ивент для правки.");
      await showPreview(chatId, d);
      return true;
    }
    if (act === "evdel") {
      await answer();
      await send(chatId, `Удалить ивент «${escapeHtml(ev.title)}»? Он пропадёт с сайта, вернуть нельзя.`, { inline_keyboard: [[{ text: "Да, удалить", callback_data: `st:evdel!:${id}` }, { text: "Нет", callback_data: "st:noop" }]] });
      return true;
    }
    await deleteItem("events", id);
    await removeCover(db, ev.cover);
    await log(db, from, role, "event_delete", id);
    await answer("Удалено");
    if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
    await send(chatId, `Ивент «${escapeHtml(ev.title)}» удалён с сайта.`);
    return true;
  }
  if (act === "noop") {
    await answer();
    return true;
  }

  // Админские кнопки.
  if (["stats", "pays", "reports", "team", "pay", "rep"].includes(act)) {
    if (role !== "admin") {
      await answer("Нужны права администратора");
      return true;
    }
    if (act !== "pay" && act !== "rep") await answer();
    if (act === "stats") await stats(db, chatId);
    else if (act === "pays") await payments(db, chatId);
    else if (act === "reports") await reports(db, chatId);
    else if (act === "team") await team(db, chatId);
    else if (act === "pay") {
      const ok = await reviewPayment(db, a2, a1 === "a");
      await log(db, from, role, a1 === "a" ? "pay_approve" : "pay_reject", a2);
      await answer(ok === null ? "Ошибка базы" : ok ? (a1 === "a" ? "Подтверждено: Pro включён" : "Отклонено") : "Уже проверена");
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
      if (ok) await send(chatId, a1 === "a" ? "Оплата подтверждена, Pro включён." : "Оплата отклонена.");
    } else if (act === "rep") {
      const ok = await applyReport(db, a2, a1 === "hide" ? "hide" : "dismiss");
      await log(db, from, role, `report_${a1}`, a2);
      await answer(ok ? (a1 === "hide" ? "Скрыто" : "Жалоба отклонена") : "Жалобы уже нет");
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
    }
    return true;
  }

  // Мастер ивента.
  const d = await loadDraft(db, from.id);
  if (!d) {
    await answer("Черновик не найден");
    await send(chatId, "Черновика нет. Новый ивент: /event");
    return true;
  }
  let next: EventDraft | null = null;
  if (act === "cancel") {
    await dropDraftWithCover(db, from.id, d);
    await answer("Отменено");
    await send(chatId, d.eventId ? "Правка отменена, ивент не изменился." : "Черновик удалён.");
    return true;
  }
  // Кнопка из более раннего сообщения, которая сама отвечает на шаг (тип, дата, формат, запись, пропуск), —
  // переходим к этому шагу и применяем: так можно передумать, не нажимая «Назад» несколько раз.
  const skipStep: Record<string, Step> = { cover: "cover", questions: "questions", uz: "desc_uz", en: "desc_en" };
  const target: Step | undefined =
    act === "type" ? "type" : act === "nodate" ? "date" : act === "notime" ? "time" : act === "fmt" || act === "online" ? "place" : act === "reg" ? "reg"
    : act === "skip" && a1 ? skipStep[a1] : undefined;
  const cur: EventDraft = target && d.step !== target && flow(d).includes(target) ? { ...d, step: target } : d;
  const skip = act === "skip" && (!a1 || skipStep[a1] === cur.step);
  if (act === "back") next = back(d);
  else if (act === "keep") next = d.editing ? { ...d, step: "preview", editing: false } : advance(d);
  else if (skip && cur.step === "cover") {
    if (cur.cover && cur.cover !== cur.origCover) await removeCover(db, cur.cover);
    next = advance({ ...cur, cover: null });
  } else if (skip && cur.step === "questions") next = advance({ ...cur, questions: [], questionsDone: true });
  else if (skip && cur.step === "desc_uz") next = advance({ ...cur, descriptionUz: "" });
  else if (skip && cur.step === "desc_en") next = advance({ ...cur, descriptionEn: "" });
  else if (act === "type" && cur.step === "type") next = advance({ ...cur, type: a1 as EventDraft["type"], typeLabel: undefined });
  else if (act === "nodate" && cur.step === "date") next = advance({ ...cur, date: "", endDate: undefined, time: undefined, endTime: undefined });
  else if (act === "notime" && cur.step === "time") next = advance({ ...cur, time: null, endTime: undefined });
  else if ((act === "online" || (act === "fmt" && a1 === "online")) && cur.step === "place") next = advance({ ...cur, format: "online", location: "Онлайн", awaitHybrid: false });
  else if (act === "fmt" && a1 === "hybrid" && cur.step === "place") next = { ...cur, awaitHybrid: true };
  else if (act === "tag" && d.step === "tags") {
    const tags0 = d.tags ?? [];
    const tags = a1 === "any" ? (tags0.includes("any") ? [] : ["any"]) : tags0.includes(a1) ? tags0.filter((t) => t !== a1) : [...tags0.filter((t) => t !== "any"), a1];
    const upd = { ...d, tags };
    await saveDraft(db, from.id, upd);
    await answer();
    if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: tagsKeyboard(tags, navRow(upd)) });
    return true;
  } else if (act === "tagx" && d.step === "tags") {
    const tags = (d.tags ?? []).filter((_, i) => i !== Number(a1));
    const upd = { ...d, tags };
    await saveDraft(db, from.id, upd);
    await answer();
    if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: tagsKeyboard(tags, navRow(upd)) });
    return true;
  } else if (act === "tags" && d.step === "tags") next = advance({ ...d, tagsDone: true, tags: d.tags?.length ? d.tags : ["any"] });
  else if (act === "reg" && cur.step === "reg") {
    // Выбор способа записи — дальше всегда его шаги (ссылка или места), даже если они уже заполнены: видно «Сейчас: …».
    const mode = a1 === "ext" ? "external" : "unihelper";
    const x: EventDraft = { ...cur, registrationMode: mode };
    next = { ...x, step: mode === "external" ? "url" : "capacity" };
  } else if (act === "edit" && !a1) {
    await answer();
    await send(chatId, "Что изменить?", editKeyboard(d));
    return true;
  } else if (act === "edit" && a1) next = editField(d, a1);
  else if (act === "preview") next = advance({ ...d, editing: false });
  else if (act === "pub") {
    if (d.step !== "preview") {
      await answer("Сначала заполни все поля");
      return true;
    }
    await answer("Публикуем…");
    await publish(db, from, role, chatId, d);
    return true;
  }
  if (!next) {
    await answer("Эта кнопка уже не к месту");
    await ask(chatId, d);
    return true;
  }
  await saveDraft(db, from.id, next);
  await answer();
  await ask(chatId, next);
  return true;
}
