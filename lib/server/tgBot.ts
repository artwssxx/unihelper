import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRegistration, MockHistoryItem, StepStatus, Stored } from "@/lib/clientStore";
import { studentSnapshot } from "@/lib/advisorContext";
import type { EventItem } from "@/lib/content/events";
import { buildRoadmap, effectiveStatus, monthLabel } from "@/lib/roadmap";
import { criteriaLine, mockTimeline, speakingStats } from "@/lib/speakingHistory";
import { SITE_URL } from "@/lib/site";
import {
  appUrl, COMMANDS, GROUP_ADMIN_COMMANDS, GROUP_COMMANDS, digestText, HELP_TEXT, mainKeyboard, NEED_LOGIN_TEXT, startKeyboard, newMessageText, parseCommand, readLinkCode, welcomeText,
  type DigestEvent, type DigestStep, type Keyboard, type TgUpdate,
} from "@/lib/telegram/bot";
import type { Profile, Program } from "@/lib/types";
import { appendTurn, chatMessages, freshHistory, NEW_CHAT_CALLBACK, NEW_CHAT_COMMANDS, NEW_CHAT_TEXT, type AiTurn } from "@/lib/telegram/aiHistory";
import { aiEnabled, isBusyReply, streamChat } from "./ai";
import { mdToTgHtml, splitMessage, TG_TEXT_LIMIT } from "@/lib/telegram/longText";
import { getContent } from "./contentStore";
import { takeQuota } from "./rateLimit";
import { supabaseAdmin } from "./supabase";

// Telegram-бот UniHelper: команды, привязка аккаунта, ответы ИИ, напоминания и уведомления.

const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";
const apiBase = () => (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/$/, "");
export const botEnabled = () => Boolean(token());

/** Секрет вебхука: Telegram присылает его в заголовке X-Telegram-Bot-Api-Secret-Token. */
export function webhookSecret(): string {
  return process.env.TELEGRAM_WEBHOOK_SECRET || createHash("sha256").update(`webhook:${token()}`).digest("hex").slice(0, 48);
}
/** Ключ подписи кодов привязки аккаунта (/start l…). */
export function linkSecret(): string {
  return createHash("sha256").update(`link:${token()}`).digest("hex");
}

export async function tg<T = unknown>(method: string, payload: Record<string, unknown>): Promise<{ ok: boolean; result?: T; description?: string }> {
  if (!botEnabled()) return { ok: false, description: "no_token" };
  try {
    const res = await fetch(`${apiBase()}/bot${token()}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; result?: T; description?: string };
    if (!j.ok) console.error(`[tg] ${method}`, j.description);
    return j;
  } catch (e) {
    console.error(`[tg] ${method}`, (e as Error).message, (e as Error & { cause?: { code?: string } }).cause?.code ?? "");
    return { ok: false, description: "network" };
  }
}

/** Отправка файла (multipart): sendPhoto / sendDocument с байтами, а не ссылкой. */
export async function tgUpload(method: "sendPhoto" | "sendDocument", fields: Record<string, string | number>, file: { field: "photo" | "document"; bytes: Buffer; name: string; type: string }) {
  if (!botEnabled()) return { ok: false, description: "no_token" };
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  form.append(file.field, new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name);
  try {
    const res = await fetch(`${apiBase()}/bot${token()}/${method}`, { method: "POST", body: form, signal: AbortSignal.timeout(20_000) });
    const j = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; description?: string };
    if (!j.ok) console.error(`[tg] ${method}`, j.description);
    return j;
  } catch (e) {
    console.error(`[tg] ${method}`, (e as Error).message, (e as Error & { cause?: { code?: string } }).cause?.code ?? "");
    return { ok: false, description: "network" };
  }
}

/** Скачать файл, присланный боту (фото обложки). Не больше maxBytes. */
export async function tgFileBytes(fileId: string, maxBytes = 5_000_000): Promise<{ bytes: Buffer; path: string } | null> {
  const f = await tg<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!f.ok || !f.result?.file_path || (f.result.file_size ?? 0) > maxBytes) return null;
  try {
    const res = await fetch(`${apiBase()}/file/bot${token()}/${f.result.file_path}`, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length <= maxBytes ? { bytes, path: f.result.file_path } : null;
  } catch {
    return null;
  }
}

export const send = (chatId: number, text: string, keyboard?: Keyboard) =>
  tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...(keyboard ? { reply_markup: keyboard } : {}) });

const openKb = (label = "Открыть UniHelper", to = "/dashboard"): Keyboard => ({ inline_keyboard: [[{ text: label, web_app: { url: appUrl(SITE_URL, to) } }]] });

type StateRow = { user_id: string; data: Record<string, unknown> | null; display_name: string | null; tg_notify: boolean; telegram_id: number | null };

async function stateByTelegram(db: SupabaseClient, tgId: number): Promise<StateRow | null> {
  const { data } = await db.from("user_state").select("user_id,data,display_name,tg_notify,telegram_id").eq("telegram_id", tgId).maybeSingle();
  return (data as StateRow) ?? null;
}

const firstName = (row: { display_name: string | null } | null, fallback?: string) => (row?.display_name || fallback || "").split(/\s+/)[0] || null;

// ── План и моки ──

export async function planSteps(data: Record<string, unknown>, now = new Date()): Promise<DigestStep[]> {
  const profile = data.profile as Profile | undefined;
  if (!profile) return [];
  const programs = (await getContent("programs")) as Program[];
  const stored = (data.roadmap ?? {}) as Record<string, StepStatus>;
  const horizon = new Date(now.getFullYear(), now.getMonth() + 2, 1).toISOString().slice(0, 10);
  return buildRoadmap(profile, (data.myPrograms as string[]) ?? [], now, programs)
    .map((i) => ({ i, st: effectiveStatus(i, stored[i.id], now) }))
    .filter(({ i, st }) => st !== "done" && i.due < horizon)
    .sort((a, b) => Number(b.st === "overdue") - Number(a.st === "overdue") || a.i.due.localeCompare(b.i.due))
    .map(({ i, st }) => ({ title: i.title, month: monthLabel(i.due), overdue: st === "overdue" }));
}

export async function upcomingEvents(data: Record<string, unknown>, now = new Date(), days = 14): Promise<DigestEvent[]> {
  const regs = (data.events ?? {}) as Record<string, EventRegistration>;
  const ids = Object.entries(regs).filter(([, r]) => r.status === "registered").map(([id]) => id);
  if (!ids.length) return [];
  const events = (await getContent("events")) as EventItem[];
  const until = now.getTime() + days * 86400_000;
  return events
    .filter((e) => ids.includes(e.id) && new Date(e.startsAt).getTime() >= now.getTime() && new Date(e.startsAt).getTime() <= until)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((e) => ({ title: e.title, date: new Date(e.startsAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Tashkent" }) }));
}

function mocksText(data: Record<string, unknown>): string {
  const mocks = ((data.mocks ?? []) as MockHistoryItem[]).filter((m) => m.status === "completed");
  const rows = mockTimeline(mocks, data.speaking).slice(0, 5);
  if (!rows.length) return "Моков пока нет. Первый мок займёт 30–60 минут — результат будет примерной оценкой, а не официальным баллом.";
  const name = (m: MockHistoryItem) => (m.exam === "sat" ? `SAT ${m.section === "math" ? "Math" : "Reading & Writing"}` : `IELTS ${m.section === "reading" ? "Reading" : m.section === "listening" ? "Listening" : "Writing"}`);
  const score = (m: MockHistoryItem) => (m.band != null ? `band ${m.band}` : m.scoreLow != null ? `${m.scoreLow}–${m.scoreHigh}` : "без оценки");
  const day = (at: string) => new Date(at).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" });
  const sp = speakingStats(data.speaking);
  return [
    "<b>Последние моки</b> (примерная оценка)",
    ...rows.map((r) => (r.kind === "mock" ? `• ${name(r.item)}: ${score(r.item)} — ${day(r.at)}` : `• IELTS Speaking: band ${fmtBand(r.item.overall)} (${criteriaLine(r.item)}) — ${day(r.at)}`)),
    ...(sp.best ? ["", `Лучший Speaking: band ${fmtBand(sp.best.overall)}, попыток: ${sp.count}.`] : []),
  ].join("\n");
}
const fmtBand = (x: number) => String(x).replace(".", ",");

// ── История переписки с Юни (tg_ai_history, только сервер) ──
// Последние сообщения ученика и ответы Юни, обрезанные, не старше суток: Юни понимает уточнения («а в Корее?»).
// Личные данные: не в аналитику, не родителям, не в админку; /new и кнопка «Новый разговор» удаляют сразу.

async function loadHistory(db: SupabaseClient, tgId: number, userId: string): Promise<AiTurn[]> {
  const { data, error } = await db.from("tg_ai_history").select("user_id,messages").eq("telegram_id", tgId).maybeSingle();
  if (error) console.error("[tg] history", error.message);
  // Telegram привязали к другому аккаунту — чужую историю не берём.
  if (!data || data.user_id !== userId) return [];
  return freshHistory(data.messages, Date.now());
}

async function saveHistory(db: SupabaseClient, tgId: number, userId: string, messages: AiTurn[]): Promise<void> {
  const { error } = await db
    .from("tg_ai_history")
    .upsert({ telegram_id: tgId, user_id: userId, messages, updated_at: new Date().toISOString() }, { onConflict: "telegram_id" });
  if (error) console.error("[tg] history save", error.message);
}

async function dropHistory(db: SupabaseClient, tgId: number): Promise<void> {
  await db.from("tg_ai_history").delete().eq("telegram_id", tgId);
}

// Автоочистка истории старше суток — не чаще раза в час на инстанс.
let historyCleanedAt = 0;
async function cleanupHistory(db: SupabaseClient): Promise<void> {
  if (Date.now() - historyCleanedAt < 3_600_000) return;
  historyCleanedAt = Date.now();
  const { error } = await db.rpc("tg_ai_history_cleanup");
  if (error) console.error("[tg] history cleanup", error.message);
}

/** Клавиатура под ответом Юни: продолжить в приложении и начать разговор заново. */
const answerKb = (): Keyboard => ({
  inline_keyboard: [[{ text: "Продолжить в приложении", web_app: { url: appUrl(SITE_URL, "/assistant") } }], [{ text: "Новый разговор", callback_data: NEW_CHAT_CALLBACK }]],
});

/**
 * Ответ Юни в Telegram: делим на 2–4 сообщения по абзацам (лимит 4096), ссылки и жирный — HTML.
 * Не принял HTML или после разметки длиннее лимита — эта часть уходит обычным текстом. Кнопки — у последней части.
 */
export async function sendLong(chatId: number, text: string, opts: { replyTo?: number; keyboard?: Keyboard; maxParts?: number } = {}): Promise<number[]> {
  const parts = splitMessage(text, { limit: 3500, maxParts: opts.maxParts ?? 4 });
  const ids: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const base = {
      chat_id: chatId,
      link_preview_options: { is_disabled: true },
      ...(i === 0 && opts.replyTo ? { reply_parameters: { message_id: opts.replyTo, allow_sending_without_reply: true } } : {}),
      ...(i === parts.length - 1 && opts.keyboard ? { reply_markup: opts.keyboard } : {}),
    };
    const html = mdToTgHtml(parts[i]!);
    let r = html.length <= TG_TEXT_LIMIT ? await tg<{ message_id: number }>("sendMessage", { ...base, text: html, parse_mode: "HTML" }) : null;
    if (!r?.ok) r = await tg<{ message_id: number }>("sendMessage", { ...base, text: parts[i]! });
    if (r?.ok && r.result?.message_id) ids.push(r.result.message_id);
  }
  return ids;
}

// ── Обработка обновления ──

export async function handleUpdate(u: TgUpdate): Promise<void> {
  const db = supabaseAdmin();
  if (u.callback_query) {
    const cq = u.callback_query;
    if (cq.data === NEW_CHAT_CALLBACK) {
      if (db) await dropHistory(db, cq.from.id);
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Начали новый разговор" });
      await send(cq.from.id, NEW_CHAT_TEXT);
    } else if (cq.data?.startsWith("notify:") && db) {
      const on = cq.data === "notify:on";
      const row = await stateByTelegram(db, cq.from.id);
      if (row) await db.from("user_state").update({ tg_notify: on }).eq("user_id", row.user_id);
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: row ? (on ? "Напоминания включены" : "Напоминания выключены") : "Сначала войди в UniHelper" });
    } else await tg("answerCallbackQuery", { callback_query_id: cq.id });
    return;
  }
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return;
  const chatId = m.chat.id;
  const from = m.from;
  const cmd = parseCommand(m.text);

  if (cmd?.cmd === "start" && cmd.arg.startsWith("l")) {
    const userId = readLinkCode(cmd.arg, linkSecret());
    if (!userId || !db) {
      await send(chatId, "Ссылка для подключения устарела. Открой профиль на сайте и нажми «Подключить Telegram» ещё раз.");
      return;
    }
    await db.from("user_state").update({ telegram_id: null }).eq("telegram_id", from.id).neq("user_id", userId);
    // Новый аккаунт — переписка с Юни начинается заново.
    await dropHistory(db, from.id);
    const { error } = await db
      .from("user_state")
      .upsert({ user_id: userId, telegram_id: from.id, telegram_username: from.username ?? null, tg_notify: true, tg_linked_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) {
      console.error("[tg] link", error.message);
      await send(chatId, "Не получилось подключить аккаунт. Попробуй ещё раз через минуту.");
      return;
    }
    await send(chatId, "<b>Аккаунт подключён.</b> Буду присылать план на неделю и уведомления о новых сообщениях в комьюнити. Выключить — /notify.", mainKeyboard(SITE_URL));
    return;
  }

  if (cmd?.cmd === "start" || cmd?.cmd === "app" || cmd?.cmd === "menu") {
    await send(chatId, cmd.cmd === "start" ? welcomeText(from.first_name) : "Открыть UniHelper:", cmd.cmd === "start" ? startKeyboard(SITE_URL) : mainKeyboard(SITE_URL));
    return;
  }
  if (cmd?.cmd === "id" || cmd?.cmd === "whoami") {
    await send(chatId, `Твой Telegram ID: <code>${from.id}</code>${from.username ? `\nUsername: @${from.username}` : ""}\nЕго передают администратору, чтобы выдать роль модератора.`);
    return;
  }
  if (cmd?.cmd === "help") {
    await send(chatId, HELP_TEXT, mainKeyboard(SITE_URL));
    return;
  }

  const row = db ? await stateByTelegram(db, from.id) : null;
  const data = (row?.data ?? {}) as Record<string, unknown>;

  if (cmd?.cmd === "plan") {
    if (!row) return void (await send(chatId, NEED_LOGIN_TEXT, openKb("Войти через Telegram")));
    if (!data.profile) return void (await send(chatId, "Сначала пройди оценку профиля — 3 минуты, и я соберу план по месяцам.", openKb("Оценить профиль", "/quiz")));
    const steps = await planSteps(data);
    const text = steps.length
      ? ["<b>Шаги на ближайшие два месяца</b>", ...steps.slice(0, 8).map((s) => `${s.overdue ? "• просрочено:" : "•"} ${s.title} — ${s.month}`)].join("\n")
      : "На ближайшие два месяца всё сделано. Загляни в дорожную карту — там шаги на весь сезон.";
    await send(chatId, text, openKb("Открыть дорожную карту", "/roadmap"));
    return;
  }
  if (cmd?.cmd === "mocks") {
    if (!row) return void (await send(chatId, NEED_LOGIN_TEXT, openKb("Войти через Telegram")));
    await send(chatId, mocksText(data), openKb("Пройти мок", "/mocks"));
    return;
  }
  if (cmd?.cmd === "notify" || cmd?.cmd === "stop") {
    // Отписка от рассылок — и для тех, кто просто писал боту (без аккаунта).
    if (db) await db.from("tg_contacts").update({ muted: cmd.cmd === "stop" ? true : row ? row.tg_notify : false }).eq("telegram_id", from.id);
    if (!row && db && cmd.cmd === "stop") return void (await send(chatId, "Рассылки выключены. Включить снова — /notify."));
    if (!row && db) return void (await send(chatId, "Рассылки включены. Выключить — /stop. Чтобы получать план и напоминания, войди в UniHelper.", openKb("Войти через Telegram")));
    if (!row || !db) return void (await send(chatId, NEED_LOGIN_TEXT, openKb("Войти через Telegram")));
    const on = cmd.cmd === "stop" ? false : !row.tg_notify;
    await db.from("user_state").update({ tg_notify: on }).eq("user_id", row.user_id);
    await send(chatId, on ? "Напоминания включены: раз в неделю пришлю план, а ещё — новые сообщения из комьюнити." : "Напоминания выключены. Включить снова — /notify.");
    return;
  }
  if (cmd && NEW_CHAT_COMMANDS.includes(cmd.cmd)) {
    if (db) await dropHistory(db, from.id);
    await send(chatId, NEW_CHAT_TEXT);
    return;
  }
  // «/ask вопрос» — вопрос Юни; «/ask» без текста (из меню команд Telegram отправляет её сразу) — открываем поле ответа.
  const askCmd = cmd?.cmd === "ask" || cmd?.cmd === "savol";
  if (askCmd && (cmd?.arg ?? "").length < 3) {
    await tg("sendMessage", { chat_id: chatId, text: "Напиши свой вопрос — Юни ответит. Можно и без команды: просто отправь сообщение.", reply_markup: { force_reply: true, input_field_placeholder: "Вопрос Юни о поступлении" } });
    return;
  }
  if (cmd && !askCmd) {
    await send(chatId, HELP_TEXT);
    return;
  }

  // Обычное сообщение — вопрос для AI Advisor.
  const q = (askCmd ? cmd?.arg ?? "" : m.text ?? "").trim();
  if (!q) return;
  if (!row || !data.profile) {
    await send(chatId, "Чтобы ответить по делу, мне нужен твой профиль. Открой UniHelper и пройди оценку — это 3 минуты.", openKb("Оценить профиль", "/quiz"));
    return;
  }
  if (!aiEnabled()) {
    await send(chatId, "AI Advisor сейчас недоступен. Посмотри план (/plan) или открой приложение.", mainKeyboard(SITE_URL));
    return;
  }
  if (!takeQuota(`tg:${from.id}:ai`, 15).ok) {
    await send(chatId, "На сегодня вопросы закончились. Продолжить можно в приложении.", openKb("Открыть AI Advisor", "/assistant"));
    return;
  }
  await tg("sendChatAction", { chat_id: chatId, action: "typing" });
  // Тот же контекст, что на сайте: «Мой список», моки, дневник (расписание, домашка, оценки) — только итоги.
  const programs = (await getContent("programs")) as Program[];
  const snapshot = (() => {
    try {
      return studentSnapshot(data as Partial<Stored>, programs, data.profile as Profile);
    } catch {
      return "";
    }
  })();
  // Последние сообщения разговора (не старше суток) — чтобы Юни понимала уточнения «а в Корее?».
  const history = db ? await loadHistory(db, from.id, row.user_id) : [];
  const reader = streamChat(data.profile as Profile, chatMessages(history, q), "ru", snapshot).getReader();
  const dec = new TextDecoder();
  let answer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    answer += dec.decode(value, { stream: true });
  }
  answer = answer.trim();
  const failed = !answer || isBusyReply(answer);
  // Длинный ответ — до 4 сообщений подряд (лимит Telegram 4096 знаков); кнопки — у последнего.
  await sendLong(chatId, answer || "Не получилось ответить. Попробуй переформулировать вопрос.", { keyboard: answerKb(), maxParts: 4 });
  // Ошибку ИИ в историю не пишем: следующий вопрос пойдёт с прежним разговором.
  if (db && !failed) {
    await saveHistory(db, from.id, row.user_id, appendTurn(history, q, answer, Date.now()));
    await cleanupHistory(db);
  }
}

// ── Уведомления о сообщениях комьюнити ──

/** Шлём одно уведомление на «серию» непрочитанных: следующее — только после того, как участник откроет чат. */
export async function notifyNewMessage(db: SupabaseClient, chatId: string, senderId: string, body: string): Promise<void> {
  if (!botEnabled()) return;
  const { data: members } = await db.from("community_chat_members").select("user_id,last_read_at,notified_at").eq("chat_id", chatId).neq("user_id", senderId);
  const now = Date.now();
  const eligible = (members ?? []).filter(
    (m) => now - new Date(m.last_read_at).getTime() > 60_000 && (!m.notified_at || new Date(m.notified_at) <= new Date(m.last_read_at)),
  );
  if (!eligible.length) return;
  const { data: states } = await db
    .from("user_state")
    .select("user_id,telegram_id")
    .in("user_id", eligible.map((m) => m.user_id))
    .not("telegram_id", "is", null)
    .eq("tg_notify", true);
  if (!states?.length) return;
  const [{ data: chat }, { data: sender }] = await Promise.all([
    db.from("community_chats").select("kind,org_id").eq("id", chatId).maybeSingle(),
    db.from("community_profiles").select("display_name,hidden_by_admin").eq("user_id", senderId).maybeSingle(),
  ]);
  const orgName = chat?.kind === "org" && chat.org_id ? (await db.from("community_orgs").select("name").eq("id", chat.org_id).maybeSingle()).data?.name : undefined;
  const author = sender && !sender.hidden_by_admin ? sender.display_name : "Участник";
  const text = newMessageText(author, body, chat?.kind === "org", orgName);
  for (const s of states) {
    const r = await send(s.telegram_id as number, text, openKb("Открыть чат", `/community/chats?c=${chatId}`));
    if (r.ok) await db.from("community_chat_members").update({ notified_at: new Date().toISOString() }).eq("chat_id", chatId).eq("user_id", s.user_id);
  }
}

// ── Еженедельный дайджест ──

export async function sendDigests(limit = 300): Promise<{ checked: number; sent: number }> {
  const db = supabaseAdmin();
  if (!db || !botEnabled()) return { checked: 0, sent: 0 };
  const weekAgo = new Date(Date.now() - 6 * 86400_000).toISOString();
  const { data } = await db
    .from("user_state")
    .select("user_id,data,display_name,telegram_id,tg_last_digest_at")
    .not("telegram_id", "is", null)
    .eq("tg_notify", true)
    .or(`tg_last_digest_at.is.null,tg_last_digest_at.lt.${weekAgo}`)
    .limit(limit);
  let sent = 0;
  for (const row of data ?? []) {
    const d = (row.data ?? {}) as Record<string, unknown>;
    if (d.demo) continue;
    const text = digestText(firstName(row), await planSteps(d), await upcomingEvents(d));
    if (text) {
      const r = await send(row.telegram_id as number, text, openKb("Открыть дорожную карту", "/roadmap"));
      if (r.ok) sent++;
    }
    await db.from("user_state").update({ tg_last_digest_at: new Date().toISOString() }).eq("user_id", row.user_id);
  }
  return { checked: data?.length ?? 0, sent };
}

// ── Настройка бота (из админки) ──

export async function setupBot(): Promise<{ ok: boolean; steps: { name: string; ok: boolean; note?: string }[] }> {
  const steps: { name: string; ok: boolean; note?: string }[] = [];
  const run = async (name: string, method: string, payload: Record<string, unknown>) => {
    const r = await tg(method, payload);
    steps.push({ name, ok: r.ok, note: r.description });
  };
  // chat_member и my_chat_member — вступления по ссылкам и права бота в группах (приходят, если бот — админ).
  await run("Вебхук", "setWebhook", { url: `${SITE_URL}/api/telegram/webhook`, secret_token: webhookSecret(), allowed_updates: ["message", "callback_query", "chat_member", "my_chat_member"], drop_pending_updates: true });
  await run("Команды", "setMyCommands", { commands: COMMANDS, language_code: "" });
  await run("Команды в группах", "setMyCommands", { commands: GROUP_COMMANDS, scope: { type: "all_group_chats" } });
  await run("Команды админов групп", "setMyCommands", { commands: [...GROUP_COMMANDS, ...GROUP_ADMIN_COMMANDS], scope: { type: "all_chat_administrators" } });
  await run("Кнопка меню", "setChatMenuButton", { menu_button: { type: "web_app", text: "UniHelper", web_app: { url: `${SITE_URL}/tg` } } });
  await run("Описание", "setMyDescription", { description: "UniHelper помогает поступить за рубеж на грант: подбор вузов с честной оценкой, моки SAT и IELTS, план по месяцам и комьюнити. Нажми «Старт»." });
  await run("Короткое описание", "setMyShortDescription", { short_description: "Поступление за рубеж на грант — по плану. Подбор вузов, моки, комьюнити." });
  return { ok: steps.every((s) => s.ok), steps };
}

export async function botStatus() {
  const [me, hook] = await Promise.all([tg<{ username: string; first_name: string }>("getMe", {}), tg<{ url: string; pending_update_count: number; last_error_message?: string }>("getWebhookInfo", {})]);
  return {
    configured: botEnabled(),
    username: me.result?.username ?? null,
    webhook: hook.result?.url ?? null,
    webhookOk: hook.result?.url === `${SITE_URL}/api/telegram/webhook`,
    pending: hook.result?.pending_update_count ?? 0,
    lastError: hook.result?.last_error_message ?? null,
  };
}
