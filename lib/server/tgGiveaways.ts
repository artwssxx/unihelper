import "server-only";
import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml, isInChat, parseCommand, type Keyboard, type TgCallback, type TgChatMember, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import {
  announceKeyboard, announceText, applyGwButton, applyGwText, draftParts, entryText, fmtEnds, fromShort, gwBack, gwNext, gwPrompt, joinPrompt, migrateGwDraft,
  modesOf, partRule, partsOf, partsRow, pickAllWinners, postLink, prizeOf, reminderKeyboard, reminderText, remindWait, resultsText, shortId, topAlert,
  unitOf, winnerLines, type Candidate, type Giveaway, type GwDraft, type GwMode, type GwResults, type Leaders,
} from "@/lib/telegram/giveaways";
import { nameOf, type Person } from "@/lib/telegram/groups";
import { activeDraftKind, dropDraft, loadDraft, saveDraft } from "./botDrafts";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";
import { BOT, canManage, invitedCount, joinUrl, personalInviteLink, sendInviteDm } from "./tgGroups";

// Розыгрыши: мастер в личке бота (админы чата и администраторы бота), пост в чате с кнопками «Участвовать»,
// «Моя ссылка-приглашение», «Рейтинг»; итоги — автоматически в дату окончания (ленивая проверка на каждом
// обновлении бота и ежедневный cron) или вручную. Победителей выбирает код (crypto), не ИИ.

type Db = SupabaseClient;
const COLS = "id,chat_id,title,prize,description,image,mode,pick,winners,min_score,parts,one_prize,starts_at,ends_at,status,message_id,created_by,results,reminded_at,reminder_msg,reminders";

async function giveawayById(db: Db, id: string): Promise<Giveaway | null> {
  const { data } = await db.from("tg_giveaways").select(COLS).eq("id", id).maybeSingle();
  return (data as Giveaway) ?? null;
}
async function participants(db: Db, id: string): Promise<number> {
  return (await db.from("tg_giveaway_entries").select("user_id", { count: "exact", head: true }).eq("giveaway_id", id)).count ?? 0;
}
async function chatInfo(db: Db, chatId: number): Promise<{ title: string; username: string | null; type: string } | null> {
  const { data } = await db.from("tg_groups").select("title,username,type").eq("chat_id", chatId).maybeSingle();
  return data ? { title: (data.title as string) ?? String(chatId), username: data.username as string | null, type: data.type as string } : null;
}

/** Чаты, где человек может провести розыгрыш: все — администратору бота, иначе — где он админ. */
async function manageableChats(db: Db, userId: number): Promise<{ chat_id: number; title: string | null }[]> {
  const { data } = await db.from("tg_groups").select("chat_id,title").in("bot_status", ["member", "administrator"]).order("updated_at", { ascending: false }).limit(40);
  const out: { chat_id: number; title: string | null }[] = [];
  for (const g of (data ?? []) as { chat_id: number; title: string | null }[]) if (await canManage(db, g.chat_id, userId)) out.push(g);
  return out;
}

// ── Мастер ──

async function ask(db: Db, chatId: number, userId: number, d: GwDraft) {
  const p = gwPrompt(d, d.step === "chat" ? await manageableChats(db, userId) : []);
  if (d.step === "preview" && d.image) {
    if (p.text.length <= 1024) {
      const r = await tg("sendPhoto", { chat_id: chatId, photo: d.image, caption: p.text, parse_mode: "HTML", reply_markup: p.keyboard });
      if (r.ok) return;
    } else await tg("sendPhoto", { chat_id: chatId, photo: d.image });
  }
  await send(chatId, p.text, p.keyboard);
}

export async function startWizard(db: Db, user: TgUserLite, chatId: number | null) {
  let d: GwDraft = { step: "chat" };
  if (chatId != null) {
    if (!(await canManage(db, chatId, user.id))) return void (await send(user.id, "Розыгрыш в этом чате могут создать только его админы."));
    const c = await chatInfo(db, chatId);
    d = gwNext({ step: "chat", chatId, chatTitle: c?.title ?? String(chatId) });
  }
  await saveDraft(db, user.id, "giveaway", d);
  await ask(db, user.id, user.id, d);
}

async function publish(db: Db, user: TgUserLite, d: GwDraft) {
  const parts = draftParts(d);
  if (d.chatId == null || !d.title || !parts.length || parts.length !== (d.parts?.length ?? 0) || !d.endsAt) return void (await send(user.id, "Заполни все шаги розыгрыша."));
  if (!(await canManage(db, d.chatId, user.id))) return void (await send(user.id, "Ты больше не админ этого чата — опубликовать нельзя."));
  const row = {
    chat_id: d.chatId, title: d.title, description: d.description || null, image: d.image || null, ...partsRow(parts), one_prize: !d.multiWin,
    starts_at: new Date().toISOString(), ends_at: d.endsAt, status: "active", created_by: user.id,
  };
  const { data, error } = await db.from("tg_giveaways").insert(row).select(COLS).single();
  if (error || !data) return void (await send(user.id, "Не получилось сохранить розыгрыш. Попробуй ещё раз."));
  const g = data as Giveaway;
  const text = announceText(g, 0);
  const kb = announceKeyboard(g, BOT, 0);
  // Длинный текст не влезает в подпись к фото (1024): тогда фото отдельным сообщением, пост с кнопками — текстом.
  const asCaption = Boolean(g.image) && text.length <= 1024;
  if (g.image && !asCaption) await tg("sendPhoto", { chat_id: g.chat_id, photo: g.image });
  const r = asCaption
    ? await tg<{ message_id: number }>("sendPhoto", { chat_id: g.chat_id, photo: g.image, caption: text, parse_mode: "HTML", reply_markup: kb })
    : await tg<{ message_id: number }>("sendMessage", { chat_id: g.chat_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: kb });
  if (!r.ok || !r.result) {
    await db.from("tg_giveaways").delete().eq("id", g.id);
    return void (await send(user.id, "Бот не смог написать в чат. Проверь, что он там есть и может писать (в канале — администратором), и опубликуй снова."));
  }
  // image у строки — «пост с подписью к фото»: от этого зависит, как обновлять пост.
  await db.from("tg_giveaways").update({ message_id: r.result.message_id, ...(g.image && !asCaption ? { image: null } : {}) }).eq("id", g.id);
  await dropDraft(db, user.id, "giveaway");
  const c = await chatInfo(db, g.chat_id);
  const link = postLink(g.chat_id, c?.username, r.result.message_id);
  await send(user.id, `<b>Розыгрыш опубликован.</b> Итоги подведу сам ${fmtEnds(g.ends_at)} (по Ташкенту).${modesOf(g).has("referral") ? "\nДля приглашений боту нужно право «Пригласительные ссылки» и обновления о новых участниках — сделай его админом." : ""}`, {
    inline_keyboard: [...(link ? [[{ text: "Открыть пост", url: link }]] : []), [{ text: "Управление розыгрышем", callback_data: `gw:o:${shortId(g.id)}` }]],
  });
}

// ── Карточка розыгрыша для организатора ──

async function adminCard(db: Db, chatId: number, g: Giveaway) {
  const n = await participants(db, g.id);
  const c = await chatInfo(db, g.chat_id);
  const lines = [
    `<b>${escapeHtml(g.title)}</b> · ${escapeHtml(c?.title ?? "")}`,
    ...partsOf(g).map((p, i, all) => `${all.length > 1 ? `${i + 1}. ` : "Приз: "}${escapeHtml(p.prize)} — ${partRule(p)}`),
    ...(partsOf(g).length > 1 ? [g.one_prize === false ? "Можно выиграть несколько призов" : "Один человек — один приз"] : []),
    `Статус: ${g.status === "active" ? `идёт, итоги ${fmtEnds(g.ends_at)}` : g.status === "finished" ? "итоги подведены" : "отменён"} · участников: ${n}`,
    ...(g.reminders ? [`Напоминаний в чате: ${g.reminders}, последнее — ${fmtEnds(g.reminded_at ?? g.starts_at)}`] : []),
    ...(g.results?.winners.length ? ["", "Победители:", ...winnerLines(g, g.results.winners)] : []),
  ];
  const id = shortId(g.id);
  const link = postLink(g.chat_id, c?.username, g.message_id);
  const kb: Keyboard = {
    inline_keyboard: [
      ...(g.status === "active"
        ? [
          [{ text: "Напомнить в чате", callback_data: `gw:rm:${id}` }, { text: "Со своим текстом", callback_data: `gw:rmt:${id}` }],
          [{ text: "Подвести итоги сейчас", callback_data: `gw:f:${id}` }],
          [{ text: "Отменить розыгрыш", callback_data: `gw:x:${id}` }],
        ]
        : []),
      ...(g.status === "finished" ? [[{ text: "Перевыбрать победителей", callback_data: `gw:rr:${id}` }]] : []),
      ...(link ? [[{ text: "Пост в чате", url: link }]] : []),
    ],
  };
  await send(chatId, lines.join("\n"), kb);
}

// ── Подсчёт и итоги ──

/** Участники розыгрыша и их очки по каждому условию (за время розыгрыша): candsFor(mode). */
async function candidates(db: Db, g: Giveaway, only?: GwMode): Promise<(m: GwMode) => (Candidate & Person)[]> {
  const { data } = await db.from("tg_giveaway_entries").select("user_id,username,first_name,joined_at").eq("giveaway_id", g.id).limit(5000);
  const entries = (data ?? []) as { user_id: number; username: string | null; first_name: string | null; joined_at: string }[];
  const modes = only ? new Set([only]) : modesOf(g);
  const score: Record<GwMode, Map<number, number>> = { random: new Map(), activity: new Map(), referral: new Map() };
  if (modes.has("activity")) {
    const day = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 10);
    const { data: r } = await db.rpc("tg_activity_rating", { p_chat: g.chat_id, p_from: day(g.starts_at), p_to: day(g.ends_at), p_limit: 5000 });
    for (const x of (r ?? []) as { user_id: number; points: number }[]) score.activity.set(Number(x.user_id), x.points);
  }
  if (modes.has("referral")) {
    const { data: r } = await db.rpc("tg_referral_rating", { p_chat: g.chat_id, p_from: g.starts_at, p_to: g.ends_at, p_limit: 5000 });
    for (const x of (r ?? []) as { user_id: number; invited: number }[]) score.referral.set(Number(x.user_id), x.invited);
  }
  return (m) => entries.map((e) => ({ user_id: Number(e.user_id), username: e.username, first_name: e.first_name, joined_at: e.joined_at, score: m === "random" ? 1 : score[m].get(Number(e.user_id)) ?? 0 }));
}

/** Случайность для лотереи — криптографическая. */
const rng = () => randomInt(0, 2 ** 31) / 2 ** 31;

/** В чате ли человек сейчас. Ошибка запроса — не исключаем (сбой Telegram не должен лишать приза). */
async function inChat(chatId: number, userId: number): Promise<boolean> {
  const r = await tg<TgChatMember>("getChatMember", { chat_id: chatId, user_id: userId });
  return !r.ok || isInChat(r.result);
}

async function finalize(db: Db, g: Giveaway, announce = true): Promise<GwResults> {
  const candsFor = await candidates(db, g);
  // Выиграть может только тот, кто в чате на момент итогов: вышедшие (по нашим записям) не участвуют, а выбранных
  // победителей проверяем в Telegram — не в чате → исключаем и выбираем заново (до 5 кругов).
  const ids = candsFor("random").map((c) => c.user_id);
  const out = new Set<number>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data: left } = await db.from("tg_group_members").select("user_id").eq("chat_id", g.chat_id).in("user_id", ids.slice(i, i + 500)).not("left_at", "is", null);
    for (const r of left ?? []) out.add(Number(r.user_id));
  }
  const checked = new Set<number>();
  let winners = pickAllWinners(partsOf(g), (m) => candsFor(m).filter((c) => !out.has(c.user_id)), g.one_prize !== false, rng);
  for (let round = 0; round < 5; round++) {
    const gone: number[] = [];
    for (const w of winners) {
      if (checked.has(w.user_id)) continue;
      checked.add(w.user_id);
      if (!(await inChat(g.chat_id, w.user_id))) gone.push(w.user_id);
    }
    if (!gone.length) break;
    for (const u of gone) out.add(u);
    winners = pickAllWinners(partsOf(g), (m) => candsFor(m).filter((c) => !out.has(c.user_id)), g.one_prize !== false, rng);
  }
  const results: GwResults = {
    participants: candsFor("random").length,
    winners: winners.map((w) => ({ user_id: w.user_id, first_name: w.first_name ?? null, username: w.username ?? null, score: w.score, part: w.part })),
    finishedAt: new Date().toISOString(),
  };
  const done: Giveaway = { ...g, status: "finished", results };
  await db.from("tg_giveaways").update({ status: "finished", results }).eq("id", g.id);
  if (!announce) return results;
  await tg("sendMessage", { chat_id: g.chat_id, text: resultsText(done, results), parse_mode: "HTML", ...(g.message_id ? { reply_parameters: { message_id: g.message_id, allow_sending_without_reply: true } } : {}) });
  await refreshPost(db, done, results.participants);
  await congratulate(g, results);
  if (g.created_by) await adminCard(db, g.created_by, done);
  return results;
}

/** Поздравления в личку: каждому — его приз (выигравшему несколько — все). */
async function congratulate(g: Giveaway, r: GwResults) {
  const byUser = new Map<number, string[]>();
  for (const w of r.winners) byUser.set(w.user_id, [...(byUser.get(w.user_id) ?? []), prizeOf(g, w)]);
  for (const [uid, prizes] of byUser) {
    await send(uid, `<b>Поздравляем!</b> Ты выиграл(а) в розыгрыше «${escapeHtml(g.title)}»: ${prizes.map(escapeHtml).join(", ")}. Организатор свяжется с тобой.`);
  }
}

async function refreshPost(db: Db, g: Giveaway, n: number) {
  if (!g.message_id) return;
  const text = announceText(g, n);
  const kb = announceKeyboard(g, BOT, n);
  const r = g.image
    ? await tg("editMessageCaption", { chat_id: g.chat_id, message_id: g.message_id, caption: text.slice(0, 1024), parse_mode: "HTML", reply_markup: kb })
    : await tg("editMessageText", { chat_id: g.chat_id, message_id: g.message_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: kb });
  return r.ok;
}

/** Подвести итоги розыгрышей, у которых наступила дата окончания. Захват — обновлением статуса, чтобы не подвести дважды. */
export async function finishDueGiveaways(scope: number[] | null = null): Promise<number> {
  const db = supabaseAdmin();
  if (!db) return 0;
  let q = db.from("tg_giveaways").select(COLS).eq("status", "active").lte("ends_at", new Date().toISOString());
  if (scope) q = q.in("chat_id", scope);
  const { data } = await q.limit(5);
  let n = 0;
  for (const g of (data ?? []) as Giveaway[]) {
    const { data: claimed } = await db.from("tg_giveaways").update({ status: "finished" }).eq("id", g.id).eq("status", "active").select("id");
    if (!claimed?.length) continue;
    await finalize(db, g);
    n++;
  }
  return n;
}

/** Текст для напоминания пришёл: проверить права ещё раз, отправить, показать карточку. */
async function remindWithNote(db: Db, user: TgUserLite, text: string) {
  const d = await loadDraft<{ id: string }>(db, user.id, "gwnote");
  const g = d ? await giveawayById(db, d.id) : null;
  if (!g) {
    await dropDraft(db, user.id, "gwnote");
    return void (await send(user.id, "Розыгрыш не найден."));
  }
  const t = text.trim();
  if (t.length < 2 || t.length > 500) return void (await send(user.id, "Текст напоминания — от 2 до 500 символов. Или нажми «Отмена».", { inline_keyboard: [[{ text: "Отмена", callback_data: "gw:rmx" }]] }));
  await dropDraft(db, user.id, "gwnote");
  if (!(await canManage(db, g.chat_id, user.id))) return void (await send(user.id, "Ты больше не админ этого чата."));
  await send(user.id, await remind(db, g, t));
  await adminCard(db, user.id, (await giveawayById(db, g.id)) ?? g);
}

// ── Счётчик участников на посте: не чаще раза в 5 секунд ──
const lastEdit = new Map<string, number>();

// ── Вход ──

/** true — обновление про розыгрыши обработано здесь. */
export async function handleGiveawayUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const cq = u.callback_query;
  if (cq?.data?.startsWith("gw:")) return callback(db, cq).then(() => true);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  if (cmd?.cmd === "giveaway" || cmd?.cmd === "konkurs" || (cmd?.cmd === "start" && cmd.arg === "giveaway")) return startWizard(db, m.from, null).then(() => true);
  if (cmd?.cmd === "start" && /^gw_[0-9a-f]{32}$/.test(cmd.arg)) return participate(db, m.from, fromShort(cmd.arg.slice(3))!).then(() => true);
  if (cmd?.cmd === "start" && /^inv_-?\d{5,20}$/.test(cmd.arg)) return inviteStart(db, m.from, Number(cmd.arg.slice(4))).then(() => true);
  if (cmd) return false;
  // Ввод для мастера — только если он открыт последним.
  const kind = await activeDraftKind(db, m.from.id);
  if (kind === "gwnote") return remindWithNote(db, m.from, m.text ?? m.caption ?? "").then(() => true);
  if (kind !== "giveaway") return false;
  const raw = await loadDraft<GwDraft>(db, m.from.id, "giveaway");
  const d = raw ? migrateGwDraft(raw) : null;
  if (!d) return false;
  if (/^(назад|back|orqaga)$/i.test(m.text?.trim() ?? "")) {
    const b = gwBack(d);
    await saveDraft(db, m.from.id, "giveaway", b);
    await ask(db, m.from.id, m.from.id, b);
    return true;
  }
  if (d.step === "image") {
    const photo = m.photo?.length ? [...m.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0] : null;
    if (!photo) {
      await send(m.chat.id, "Пришли картинку как фото или нажми «Без картинки».", gwPrompt(d).keyboard);
      return true;
    }
    const next = gwNext({ ...d, image: photo.file_id });
    await saveDraft(db, m.from.id, "giveaway", next);
    await ask(db, m.from.id, m.from.id, next);
    return true;
  }
  const r = applyGwText(d, m.text ?? m.caption ?? "");
  if ("error" in r) {
    await send(m.chat.id, r.error, gwPrompt(d).keyboard);
    return true;
  }
  await saveDraft(db, m.from.id, "giveaway", r.draft);
  await ask(db, m.from.id, m.from.id, r.draft);
  return true;
}

/**
 * Участие из лички (/start gw_<id> — «Участвовать» не участника чата, «Моя ссылка-приглашение», «Я вступил(а)»):
 * не в чате — предлагаем вступить; в чате — запись, личная ссылка (если есть приз за приглашения).
 */
async function participate(db: Db, user: TgUserLite, id: string, edit?: { chatId: number; messageId: number }): Promise<"done" | "not_member" | "over"> {
  const g = await giveawayById(db, id);
  if (!g || g.status !== "active" || Date.parse(g.ends_at) <= Date.now()) {
    await send(user.id, "Этот розыгрыш уже закончился.");
    return "over";
  }
  const c = await chatInfo(db, g.chat_id);
  if (!(await inChatStrict(g.chat_id, user.id))) {
    if (edit) return "not_member";
    const p = joinPrompt(g, c?.title ?? "чат", await joinUrl(db, g.chat_id));
    await send(user.id, p.text, p.keyboard);
    return "not_member";
  }
  const { data: was } = await db.from("tg_giveaway_entries").select("user_id").eq("giveaway_id", g.id).eq("user_id", user.id).maybeSingle();
  if (!was) await db.from("tg_giveaway_entries").insert({ giveaway_id: g.id, user_id: user.id, username: user.username ?? null, first_name: user.first_name ?? null });
  let ref: { link: string; invited: number } | null = null;
  if (modesOf(g).has("referral")) {
    const link = await personalInviteLink(db, g.chat_id, user.id);
    if (link) ref = { link, invited: await invitedCount(db, g.chat_id, user.id, g.starts_at, g.ends_at) };
  }
  const text = entryText(g, ref) + (modesOf(g).has("referral") && !ref ? "\n\nЛичную ссылку дать не могу: боту не хватает права «Пригласительные ссылки» в этом чате — напиши админу." : "");
  const r = edit ? await tg("editMessageText", { chat_id: edit.chatId, message_id: edit.messageId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } }) : null;
  if (!r?.ok) await send(user.id, text);
  if (!was) await bumpPost(db, g);
  return "done";
}

/** В чате ли человек; ошибка запроса — «нет» (при входе в розыгрыш лучше переспросить). */
async function inChatStrict(chatId: number, userId: number): Promise<boolean> {
  const r = await tg<TgChatMember>("getChatMember", { chat_id: chatId, user_id: userId });
  return r.ok && isInChat(r.result);
}

/** Обновить счётчик участников на посте — не чаще раза в 5 секунд. */
async function bumpPost(db: Db, g: Giveaway) {
  const last = lastEdit.get(g.id) ?? 0;
  if (Date.now() - last < 5000) return;
  lastEdit.set(g.id, Date.now());
  await refreshPost(db, g, await participants(db, g.id));
}

// ── Напоминание в чате (запускает организатор) ──

async function remind(db: Db, g: Giveaway, note = ""): Promise<string> {
  if (g.status !== "active" || Date.parse(g.ends_at) <= Date.now()) return "Розыгрыш уже закончился.";
  const wait = remindWait(g.reminded_at);
  if (wait) return `Напоминали недавно — следующее можно через ${wait} мин.`;
  // Захват: два нажатия подряд не дадут два сообщения.
  const stamp = new Date().toISOString();
  let q = db.from("tg_giveaways").update({ reminded_at: stamp }).eq("id", g.id);
  q = g.reminded_at ? q.eq("reminded_at", g.reminded_at) : q.is("reminded_at", null);
  const { data: claimed } = await q.select("id");
  if (!claimed?.length) return "Напоминание уже отправляется.";
  const n = await participants(db, g.id);
  const leaders: Leaders[] = [];
  for (const m of new Set(partsOf(g).map((p) => p.mode).filter((x) => x !== "random"))) {
    const rows = (await candidates(db, g, m))(m).filter((c) => c.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
    leaders.push({ mode: m, rows: rows.map((c) => ({ person: c, score: c.score })) });
  }
  if (g.reminder_msg) await tg("deleteMessage", { chat_id: g.chat_id, message_id: g.reminder_msg });
  const r = await tg<{ message_id: number }>("sendMessage", {
    chat_id: g.chat_id, text: reminderText(g, n, leaders, note), parse_mode: "HTML", link_preview_options: { is_disabled: true },
    reply_markup: reminderKeyboard(g, BOT, n), ...(g.message_id ? { reply_parameters: { message_id: g.message_id, allow_sending_without_reply: true } } : {}),
  });
  if (!r.ok || !r.result) {
    await db.from("tg_giveaways").update({ reminded_at: g.reminded_at ?? null }).eq("id", g.id);
    return "Не получилось написать в чат — проверь, что бот там есть и может писать.";
  }
  await db.from("tg_giveaways").update({ reminder_msg: r.result.message_id, reminders: (g.reminders ?? 0) + 1 }).eq("id", g.id);
  return "Напоминание отправлено в чат.";
}

/** /start inv_<чат>: личная ссылка в чат (без розыгрыша). */
async function inviteStart(db: Db, user: TgUserLite, chatId: number) {
  const c = await chatInfo(db, chatId);
  if (!c) return void (await send(user.id, "Чат не найден."));
  const member = await tg<TgChatMember>("getChatMember", { chat_id: chatId, user_id: user.id });
  if (!isInChat(member.result)) return void (await send(user.id, `Ссылку дают участникам «${escapeHtml(c.title)}».`));
  const r = await sendInviteDm(db, chatId, user, c.title);
  if (r === "no_right") await send(user.id, "Боту не хватает права «Пригласительные ссылки» в этом чате — напиши админу.");
}

async function callback(db: Db, cq: TgCallback) {
  const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
  const [, act, a1, a2] = (cq.data ?? "").split(":");
  const from = cq.from;
  // Мастер.
  if (act === "w") {
    const raw = await loadDraft<GwDraft>(db, from.id, "giveaway");
    const d = raw ? migrateGwDraft(raw) : null;
    if (a1 === "cancel") {
      await dropDraft(db, from.id, "giveaway");
      await answer("Отменено");
      return void (await send(from.id, "Черновик розыгрыша удалён."));
    }
    if (!d) return answer("Черновик не найден — начни заново: /giveaway", true);
    let next: GwDraft | null = null;
    if (a1 === "back") next = gwBack(d);
    else if (a1 === "chat" && d.step === "chat") {
      const chatId = Number(a2);
      if (!(await canManage(db, chatId, from.id))) return answer("Ты не админ этого чата", true);
      const c = await chatInfo(db, chatId);
      next = gwNext({ ...d, chatId, chatTitle: c?.title ?? String(chatId) });
    } else if (a1 === "pub" && d.step === "preview") {
      await answer("Публикую…");
      return publish(db, from, d);
    } else next = applyGwButton(d, a1, a2 ?? "");
    if (!next) return answer("Эта кнопка уже не к месту");
    await saveDraft(db, from.id, "giveaway", next);
    await answer();
    return ask(db, from.id, from.id, next);
  }
  if (act === "new") {
    await answer();
    return startWizard(db, from, a1 ? Number(a1) : null);
  }
  if (act === "rmx") {
    await dropDraft(db, from.id, "gwnote");
    await answer("Отменено");
    return void (await send(from.id, "Напоминание не отправлено."));
  }
  const id = a1 ? fromShort(a1) : null;
  const g = id ? await giveawayById(db, id) : null;
  if (!g) return answer("Розыгрыш не найден", true);
  if (act === "j") {
    if (g.status !== "active" || Date.parse(g.ends_at) <= Date.now()) return answer("Розыгрыш уже закончился", true);
    if (!(await inChatStrict(g.chat_id, from.id))) {
      // Не в чате (пересланный пост, канал без подписки): открываем бота — там предложим вступить.
      if (BOT) return void (await tg("answerCallbackQuery", { callback_query_id: cq.id, url: `https://t.me/${BOT}?start=gw_${a1}` }));
      return answer("Участвовать могут только участники чата — сначала вступи", true);
    }
    const { data: was } = await db.from("tg_giveaway_entries").select("user_id").eq("giveaway_id", g.id).eq("user_id", from.id).maybeSingle();
    if (!was) await db.from("tg_giveaway_entries").insert({ giveaway_id: g.id, user_id: from.id, username: from.username ?? null, first_name: from.first_name ?? null });
    const modes = modesOf(g);
    const tips = [...(modes.has("referral") ? ["возьми личную ссылку кнопкой «Моя ссылка-приглашение»"] : []), ...(modes.has("activity") ? ["пиши в чате по делу — очки идут в рейтинг"] : [])];
    await answer(was ? "Ты уже участвуешь" : tips.length ? `Ты участвуешь! Дальше: ${tips.join("; ")}` : "Ты участвуешь! Удачи", true);
    if (!was) await bumpPost(db, g);
    return;
  }
  if (act === "jd") {
    // «Я вступил(а) — участвовать» в личке: проверяем ещё раз, сообщение превращается в «Ты участвуешь».
    const msg = cq.message;
    const r = await participate(db, from, g.id, msg ? { chatId: msg.chat.id, messageId: msg.message_id } : undefined);
    if (r === "not_member") return answer("Пока не вижу тебя в чате. Вступи и нажми ещё раз (если нужна заявка — дождись, пока примут).", true);
    return answer(r === "done" ? "Готово, ты участвуешь" : undefined);
  }
  if (act === "top") {
    const m: GwMode = a2 === "a" ? "activity" : a2 === "r" ? "referral" : partsOf(g).find((p) => p.mode !== "random")?.mode ?? "random";
    if (m === "random") return answer("В этом розыгрыше победителей выбирают случайно", true);
    const cands = (await candidates(db, g, m))(m).filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
    const i = cands.findIndex((c) => c.user_id === from.id);
    return answer(topAlert(cands.map((c) => ({ person: c, score: c.score })), i >= 0 ? { place: i + 1, score: cands[i].score } : null, unitOf(m)), true);
  }
  if (act === "res") {
    const w = g.results?.winners ?? [];
    return answer(w.length ? `Победители: ${w.map((x) => nameOf(x).replace(/&lt;|&gt;|&amp;/g, "")).join(", ")}`.slice(0, 195) : g.status === "cancelled" ? "Розыгрыш отменён" : "Победителей нет", true);
  }
  // Управление — организатору: админу чата или администратору бота.
  if (!(await canManage(db, g.chat_id, from.id))) return answer("Управлять розыгрышем могут админы чата", true);
  if (act === "o") {
    await answer();
    return adminCard(db, cq.message?.chat.id ?? from.id, g);
  }
  if (act === "rm") {
    const text = await remind(db, g);
    await answer(text, true);
    return adminCard(db, from.id, (await giveawayById(db, g.id)) ?? g);
  }
  if (act === "rmt") {
    if (g.status !== "active") return answer("Розыгрыш уже закончился", true);
    const wait = remindWait(g.reminded_at);
    if (wait) return answer(`Напоминали недавно — следующее можно через ${wait} мин.`, true);
    await saveDraft(db, from.id, "gwnote", { id: g.id });
    await answer();
    return void (await send(from.id, `Напиши текст напоминания для «${escapeHtml(g.title)}» (до 500 символов). Бот добавит к нему призы, сколько осталось до итогов, лидеров и кнопку «Участвовать».`, { inline_keyboard: [[{ text: "Отмена", callback_data: "gw:rmx" }]] }));
  }
  if (act === "f") {
    const { data: claimed } = await db.from("tg_giveaways").update({ status: "finished" }).eq("id", g.id).eq("status", "active").select("id");
    if (!claimed?.length) return answer("Итоги уже подведены", true);
    await answer("Подвожу итоги…");
    await finalize(db, g);
    return;
  }
  if (act === "x") {
    if (a2 !== "yes") {
      await answer();
      return void (await send(from.id, `Отменить розыгрыш «${escapeHtml(g.title)}»? Участники увидят, что он отменён.`, { inline_keyboard: [[{ text: "Да, отменить", callback_data: `gw:x:${a1}:yes` }, { text: "Нет", callback_data: `gw:o:${a1}` }]] }));
    }
    await db.from("tg_giveaways").update({ status: "cancelled" }).eq("id", g.id).eq("status", "active");
    await answer("Отменён");
    await refreshPost(db, { ...g, status: "cancelled" }, await participants(db, g.id));
    return void (await send(from.id, "Розыгрыш отменён."));
  }
  if (act === "rr" && g.status === "finished") {
    await answer("Перевыбираю…");
    const r = await finalize(db, { ...g, status: "active" }, false);
    await tg("sendMessage", { chat_id: g.chat_id, text: `<b>Победители перевыбраны.</b>\n\n${resultsText({ ...g, status: "finished" }, r)}`, parse_mode: "HTML", ...(g.message_id ? { reply_parameters: { message_id: g.message_id, allow_sending_without_reply: true } } : {}) });
    await congratulate(g, r);
    return adminCard(db, from.id, { ...g, status: "finished", results: r });
  }
  return answer();
}

/** Список розыгрышей для админки бота. */
export async function giveawayList(db: Db, userId: number): Promise<{ text: string; keyboard: Keyboard }> {
  const { data } = await db.from("tg_giveaways").select("id,chat_id,title,status,ends_at").order("created_at", { ascending: false }).limit(15);
  const rows = (data ?? []) as { id: string; chat_id: number; title: string; status: string; ends_at: string }[];
  const admins = await Promise.all(rows.map(async (g) => (await canManage(db, g.chat_id, userId)) ? g : null));
  const mine = admins.filter((g): g is (typeof rows)[number] => Boolean(g));
  const label = (s: string) => (s === "active" ? "идёт" : s === "finished" ? "итоги" : "отменён");
  return {
    text: ["<b>Розыгрыши</b>", "", ...(mine.length ? mine.map((g, i) => `${i + 1}. ${escapeHtml(g.title)} · ${label(g.status)} · ${fmtEnds(g.ends_at)}`) : ["Розыгрышей пока нет."])].join("\n"),
    keyboard: { inline_keyboard: [...mine.slice(0, 10).map((g, i) => [{ text: `${i + 1}. ${g.title.slice(0, 40)}`, callback_data: `gw:o:${shortId(g.id)}` }]), [{ text: "Новый розыгрыш", callback_data: "gw:new" }]] },
  };
}

