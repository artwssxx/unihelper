import "server-only";
import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRegistration } from "@/lib/clientStore";
import { EVENT_TAG_LABEL, upcoming, type EventItem } from "@/lib/content/events";
import { SITE_URL } from "@/lib/site";
import { appUrl, escapeHtml, parseCommand, type Keyboard, type TgCallback, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import { checkinLink } from "@/lib/telegram/checkin";
import { eventIdFromStart, eventJoinPath } from "@/lib/eventLinks";
import { announceMessage, cardMessage, confirmMessage, listMessage, matchesSub, subMessage, tgLang, toggleSub, type Feed, type RegState } from "@/lib/telegram/events";
import { getContent } from "./contentStore";
import { saveTicket } from "./eventTickets";
import { announceEventToGroups } from "./tgGroups";
import { supabaseAdmin } from "./supabase";
import { send, tg, tgUpload } from "./tgBot";

// Ивенты в боте для учеников: лента (/events), карточка, запись в один клик с билетом-QR, отмена,
// подписка на новые ивенты по направлениям (/subscribe) и рассылка подписчикам при публикации.
// Запись через бота — тот же билет на сервере (event_tickets), что и на сайте; сайт подхватывает его сам.

type Db = SupabaseClient;
const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "";
const isExample = (e: EventItem) => e.organizer.startsWith("[Пример]");

async function liveEvents(): Promise<EventItem[]> {
  return upcoming(((await getContent("events")) as EventItem[]).filter((e) => !isExample(e)));
}

async function subOf(db: Db, tgId: number): Promise<string[] | null> {
  const { data } = await db.from("tg_contacts").select("event_tags").eq("telegram_id", tgId).maybeSingle();
  return (data?.event_tags as string[] | null) ?? null;
}

type Account = { user_id: string; data: Record<string, unknown> | null };
const hasProfile = (acc: Account | null) => Boolean((acc?.data as { profile?: unknown } | null)?.profile);
async function accountOf(db: Db, tgId: number): Promise<Account | null> {
  const { data } = await db.from("user_state").select("user_id,data").eq("telegram_id", tgId).maybeSingle();
  return (data as Account) ?? null;
}

async function ticketOf(db: Db, userId: string, eventId: string): Promise<{ ticket: string; status: RegState["status"] } | null> {
  const { data } = await db.from("event_tickets").select("ticket,status").eq("user_id", userId).eq("event_id", eventId).maybeSingle();
  return data ? { ticket: data.ticket as string, status: data.status as RegState["status"] } : null;
}

/** Мест больше нет: записей на сервере (и числа из ленты) не меньше, чем мест. */
async function isFull(db: Db, e: EventItem): Promise<boolean> {
  if (e.registrationMode !== "unihelper" || !e.capacity) return false;
  const { count } = await db.from("event_tickets").select("ticket", { count: "exact", head: true }).eq("event_id", e.id).in("status", ["registered", "attended"]);
  return Math.max(e.registered, count ?? 0) >= e.capacity;
}

/** Направления из анкеты — подсказка в подписке. */
function profileTags(acc: Account | null): string[] {
  const p = (acc?.data?.profile ?? null) as { major?: string; majors?: string[] } | null;
  const majors = [...(p?.majors ?? []), ...(p?.major ? [p.major] : [])];
  return [...new Set(majors.filter((t) => t in EVENT_TAG_LABEL && t !== "any"))];
}

/** Отправить карточку: с обложкой — фото с подписью (до 1024 символов), иначе текстом. */
async function sendCard(chatId: number, m: { text: string; keyboard: Keyboard; cover: string | null }) {
  if (m.cover && m.text.length <= 1024) {
    const r = await tg("sendPhoto", { chat_id: chatId, photo: m.cover, caption: m.text, parse_mode: "HTML", reply_markup: m.keyboard });
    if (r.ok) return r;
  }
  return send(chatId, m.text, m.keyboard);
}

async function showList(db: Db, chatId: number, from: TgUserLite, page: number, feed: Feed | null, editId?: number) {
  const [events, sub] = await Promise.all([liveEvents(), subOf(db, from.id)]);
  const f: Feed = feed ?? (sub?.length && !sub.includes("any") ? "m" : "a");
  const msg = listMessage(events, page, f, sub, SITE_URL);
  if (editId) {
    const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text: msg.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: msg.keyboard });
    if (r.ok) return;
  }
  await send(chatId, msg.text, msg.keyboard);
}

async function regState(db: Db, acc: Account | null, e: EventItem): Promise<RegState> {
  const t = acc ? await ticketOf(db, acc.user_id, e.id) : null;
  return { linked: Boolean(acc), profile: hasProfile(acc), status: t?.status === "cancelled" ? null : t?.status ?? null, full: await isFull(db, e) };
}

async function sendTicket(chatId: number, e: EventItem, ticket: string, status: string) {
  const caption = status === "waitlist"
    ? `<b>Ты в листе ожидания</b> на «${escapeHtml(e.title)}». Если кто-то отменит запись, ты перейдёшь в участники.`
    : `<b>Твой билет</b> на «${escapeHtml(e.title)}». Покажи QR организатору на входе — участие появится в портфолио с пометкой «подтверждено».`;
  const kb: Keyboard = { inline_keyboard: [[{ text: "Отменить запись", callback_data: `ev:c:${e.id}` }], [{ text: "Открыть на сайте", web_app: { url: appUrl(SITE_URL, `/events#${e.id}`) } }]] };
  if (status === "registered" && BOT) {
    const png = await QRCode.toBuffer(checkinLink(BOT, ticket), { margin: 2, width: 480, color: { dark: "#0E1A3A", light: "#FFFFFF" } });
    const r = await tgUpload("sendPhoto", { chat_id: chatId, caption, parse_mode: "HTML", reply_markup: JSON.stringify(kb) }, { field: "photo", bytes: png, name: "ticket.png", type: "image/png" });
    if (r.ok) return;
  }
  await send(chatId, caption, kb);
}

/** Запись в данных аккаунта — чтобы сразу была видна на главной и в недельной сводке (сайт и сам подхватит её с сервера). */
async function storeRegistration(db: Db, acc: Account, eventId: string, reg: EventRegistration) {
  const { data } = await db.from("user_state").select("data").eq("user_id", acc.user_id).maybeSingle();
  const d = (data?.data ?? {}) as Record<string, unknown>;
  const events = { ...((d.events ?? {}) as Record<string, EventRegistration>), [eventId]: reg };
  await db.from("user_state").update({ data: { ...d, events } }).eq("user_id", acc.user_id);
}

async function register(db: Db, chatId: number, from: TgUserLite, e: EventItem) {
  const acc = await accountOf(db, from.id);
  // Как на сайте: сначала аккаунт и анкета, потом запись — после анкеты мини-приложение сразу откроет запись на этот ивент.
  if (!acc || !hasProfile(acc)) {
    await send(
      chatId,
      acc ? "Осталась короткая анкета (3 минуты) — после неё сразу откроется запись на этот ивент." : "Чтобы записаться, нужен аккаунт UniHelper: вход через Telegram в одно касание и короткая анкета — после неё сразу откроется запись на этот ивент.",
      { inline_keyboard: [[{ text: acc ? "Заполнить анкету и записаться" : "Зарегистрироваться и записаться", web_app: { url: appUrl(SITE_URL, eventJoinPath(e.id)) } }]] },
    );
    return;
  }
  const cur = await ticketOf(db, acc.user_id, e.id);
  if (cur && cur.status !== "cancelled") return sendTicket(chatId, e, cur.ticket, cur.status ?? "registered");
  const status = (await isFull(db, e)) ? "waitlist" : "registered";
  const ticket = randomUUID();
  if (!(await saveTicket(acc.user_id, e.id, ticket, status))) {
    await send(chatId, "Не получилось записаться. Попробуй ещё раз через минуту.");
    return;
  }
  await storeRegistration(db, acc, e.id, { status, ticket, sharedFields: ["name"], at: new Date().toISOString() }).catch(() => undefined);
  await sendTicket(chatId, e, ticket, status);
}

async function cancel(db: Db, chatId: number, from: TgUserLite, e: EventItem) {
  const acc = await accountOf(db, from.id);
  const cur = acc ? await ticketOf(db, acc.user_id, e.id) : null;
  if (!acc || !cur || cur.status === "cancelled") return void (await send(chatId, "Записи на этот ивент нет."));
  if (cur.status === "attended") return void (await send(chatId, "Участие уже подтверждено организатором — отменить нельзя."));
  await saveTicket(acc.user_id, e.id, cur.ticket, "cancelled");
  await storeRegistration(db, acc, e.id, { status: "cancelled", ticket: cur.ticket, sharedFields: ["name"], at: new Date().toISOString() }).catch(() => undefined);
  await send(chatId, `Запись на «${escapeHtml(e.title)}» отменена.`, { inline_keyboard: [[{ text: "Ивенты", callback_data: "ev:l:0:a" }]] });
}

async function showSub(db: Db, chatId: number, from: TgUserLite, editId?: number) {
  const [sub, acc] = await Promise.all([subOf(db, from.id), accountOf(db, from.id)]);
  const msg = subMessage(sub, sub?.length ? [] : profileTags(acc));
  if (editId) {
    const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text: msg.text, parse_mode: "HTML", reply_markup: msg.keyboard });
    if (r.ok) return;
  }
  await send(chatId, msg.text, msg.keyboard);
}

async function setSub(db: Db, from: TgUserLite, tags: string[] | null) {
  await db.from("tg_contacts").upsert({ telegram_id: from.id, username: from.username?.toLowerCase() ?? null, event_tags: tags?.length ? tags : null, updated_at: new Date().toISOString() }, { onConflict: "telegram_id" });
}

/** true — обновление обработано здесь. */
export async function handleEventsUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const cq = u.callback_query;
  if (cq?.data?.startsWith("ev:")) return handleCallback(db, cq);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  // Ссылка на конкретный ивент: t.me/<бот>?start=ev_<id> — сразу карточка с записью.
  const deep = cmd?.cmd === "start" ? eventIdFromStart(cmd.arg) : null;
  if (deep) {
    const e = ((await getContent("events")) as EventItem[]).find((x) => x.id === deep);
    if (!e) await send(m.chat.id, "Этого ивента уже нет. Посмотри другие — /events.");
    else {
      const acc = await accountOf(db, m.from.id);
      await sendCard(m.chat.id, cardMessage(e, await regState(db, acc, e), SITE_URL, tgLang(m.from.language_code), undefined, BOT || undefined));
    }
    return true;
  }
  if (cmd?.cmd === "events" || cmd?.cmd === "ivents" || (cmd?.cmd === "start" && cmd.arg === "events")) {
    await showList(db, m.chat.id, m.from, 0, null);
    return true;
  }
  if (cmd?.cmd === "subscribe" || cmd?.cmd === "podpiska") {
    await showSub(db, m.chat.id, m.from);
    return true;
  }
  return false;
}

async function handleCallback(db: Db, cq: TgCallback): Promise<boolean> {
  const answer = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text } : {}) });
  const chatId = cq.message?.chat.id ?? cq.from.id;
  const msgId = cq.message?.message_id;
  const [, act, ...rest] = (cq.data ?? "").split(":");
  const arg = rest.join(":");
  const from = cq.from;
  const lang = tgLang(from.language_code);
  if (act === "noop") return answer().then(() => true);
  if (act === "l") {
    const [p, f] = rest;
    await answer();
    // Текстовое сообщение со списком меняем на месте, из карточки (фото) — присылаем новое.
    await showList(db, chatId, from, Number(p) || 0, f === "m" ? "m" : "a", cq.message?.photo ? undefined : msgId);
    return true;
  }
  if (act === "sub") {
    await answer();
    await showSub(db, chatId, from);
    return true;
  }
  if (act === "s") {
    const sub = await subOf(db, from.id);
    if (arg === "done") {
      await answer(sub?.length ? "Подписка сохранена" : "Не присылаю");
      if (msgId) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } });
      await send(chatId, sub?.length ? "Готово: новые ивенты по выбранным направлениям пришлю сюда. Изменить — /subscribe." : "Новые ивенты присылать не буду. Включить — /subscribe.", { inline_keyboard: [[{ text: "Смотреть ивенты", callback_data: "ev:l:0:m" }]] });
      return true;
    }
    if (arg === "off") {
      await setSub(db, from, null);
      await answer("Не присылаю");
      await showSub(db, chatId, from, msgId);
      return true;
    }
    await setSub(db, from, toggleSub(sub, arg));
    await answer();
    await showSub(db, chatId, from, msgId);
    return true;
  }
  const events = (await getContent("events")) as EventItem[];
  const e = events.find((x) => x.id === arg);
  if (!e) return answer("Ивента уже нет").then(() => true);
  if (act === "o") {
    await answer();
    const acc = await accountOf(db, from.id);
    const sub = await subOf(db, from.id);
    await sendCard(chatId, cardMessage(e, await regState(db, acc, e), SITE_URL, lang, { page: 0, feed: sub?.length && !sub.includes("any") ? "m" : "a" }, BOT || undefined));
    return true;
  }
  if (act === "r") {
    await answer();
    if (e.registrationMode !== "unihelper") return sendCard(chatId, cardMessage(e, { linked: true, status: null, full: false }, SITE_URL, lang)).then(() => true);
    const acc = await accountOf(db, from.id);
    if (!acc || !hasProfile(acc)) await register(db, chatId, from, e);
    else {
      const cur = await ticketOf(db, acc.user_id, e.id);
      if (cur && cur.status !== "cancelled") await sendTicket(chatId, e, cur.ticket, cur.status ?? "registered");
      else {
        const c = confirmMessage(e, await isFull(db, e));
        await send(chatId, c.text, c.keyboard);
      }
    }
    return true;
  }
  if (act === "R") {
    await answer("Записываю…");
    if (msgId) await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } });
    if (e.registrationMode === "unihelper") await register(db, chatId, from, e);
    return true;
  }
  if (act === "t") {
    await answer();
    const acc = await accountOf(db, from.id);
    const cur = acc ? await ticketOf(db, acc.user_id, e.id) : null;
    if (!cur || cur.status === "cancelled") await send(chatId, "Записи на этот ивент нет.");
    else await sendTicket(chatId, e, cur.ticket, cur.status ?? "registered");
    return true;
  }
  if (act === "c") {
    await answer();
    await cancel(db, chatId, from, e);
    return true;
  }
  await answer();
  return true;
}

/**
 * Новый ивент — подписчикам с подходящими направлениями. Один раз на ивент (таблица event_announcements);
 * прошедшие и демонстрационные не рассылаем. Пачками, чтобы не упереться в лимит Telegram (~30 сообщений в секунду).
 */
export async function announceEvent(e: EventItem): Promise<{ sent: number } | null> {
  const db = supabaseAdmin();
  if (!db || isExample(e) || !upcoming([e]).length) return null;
  const { data: claimed, error } = await db.from("event_announcements").upsert({ event_id: e.id }, { onConflict: "event_id", ignoreDuplicates: true }).select("event_id");
  if (error || !claimed?.length) return null;
  const subs: { telegram_id: number; event_tags: string[] }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("tg_contacts").select("telegram_id,event_tags").not("event_tags", "is", null).range(from, from + 999);
    subs.push(...((data ?? []) as typeof subs));
    if (!data || data.length < 1000) break;
  }
  const to = subs.filter((s) => matchesSub(e.tags, s.event_tags));
  let sent = 0;
  for (let i = 0; i < to.length; i += 25) {
    const part = to.slice(i, i + 25);
    const res = await Promise.all(part.map((s) => sendCard(s.telegram_id, announceMessage(e, SITE_URL, "ru", BOT || undefined))));
    sent += res.filter((r) => r.ok).length;
    if (i + 25 < to.length) await new Promise((r) => setTimeout(r, 1100));
  }
  // Чаты с включённой лентой ивентов.
  sent += await announceEventToGroups(e, matchesSub).catch(() => 0);
  await db.from("event_announcements").update({ recipients: sent }).eq("event_id", e.id);
  return { sent };
}
