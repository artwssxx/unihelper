import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Diary } from "@/lib/diary";
import { tashToday } from "@/lib/eventWhen";
import { SITE_URL } from "@/lib/site";
import { appUrl, NEED_LOGIN_TEXT, parseCommand, type Keyboard, type TgCallback, type TgUpdate, type TgUserLite } from "@/lib/telegram/bot";
import { gpaMessage, homeworkMessage, NO_DIARY_TEXT, reminderMessage, remindStatus, scheduleMessage } from "@/lib/telegram/school";
import type { Profile } from "@/lib/types";
import { profileGpa100 } from "@/lib/scoring/strength";
import { emaktabCollect } from "./emaktab";
import { emisCollect } from "./emis";
import { loadLink, removeLink, touchLink } from "./schoolLink";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";

// Дневник в боте: /schedule, /homework, /gpa, /remind и вечернее напоминание об уроках на завтра.
// Данные — снимок дневника из аккаунта (store.diary). Если ученик включил автообновление на сайте, сервер хранит
// зашифрованную сессию (не пароль) — тогда перед ответом подтягиваем свежий дневник, если снимку больше 2 часов.

type Db = SupabaseClient;
type Row = { user_id: string; data: Record<string, unknown> | null; tg_diary_remind: boolean | null };
const STALE_MS = 2 * 3600_000;

async function rowOf(db: Db, tgId: number): Promise<Row | null> {
  const { data } = await db.from("user_state").select("user_id,data,tg_diary_remind").eq("telegram_id", tgId).maybeSingle();
  return (data as Row) ?? null;
}

/** Записать свежий снимок дневника в аккаунт (читаем данные заново прямо перед записью). */
async function saveDiary(db: Db, userId: string, diary: Diary) {
  const { data } = await db.from("user_state").select("data").eq("user_id", userId).maybeSingle();
  const d = (data?.data ?? {}) as Record<string, unknown>;
  const cur = d.diary as Diary | undefined;
  if (cur && cur.fetchedAt > diary.fetchedAt) return; // на сайте уже свежее
  await db.from("user_state").update({ data: { ...d, diary } }).eq("user_id", userId);
}

/**
 * Свежий дневник: при автообновлении и снимке старше maxAge — новый вход по сохранённой сессии.
 * Сессия кончилась — удаляем её и снимаем отметку автообновления (сайт попросит войти снова).
 */
export async function freshDiary(db: Db, userId: string, diary: Diary | undefined, maxAge = STALE_MS): Promise<{ diary: Diary | null; expired?: boolean }> {
  if (!diary) return { diary: null };
  if (!diary.auto || Date.now() - Date.parse(diary.fetchedAt) < maxAge) return { diary };
  const s = await loadLink(userId, diary.source).catch(() => null);
  if (!s) return { diary };
  const r = s.kind === "emis" ? await emisCollect(s.token, "ru") : await emaktabCollect(s.jar);
  if (r.status === "expired") {
    await removeLink(userId, diary.source);
    const off = { ...diary, auto: false };
    await saveDiary(db, userId, off);
    return { diary: off, expired: true };
  }
  if (r.status !== "ok") return { diary };
  await touchLink(userId, diary.source, s.kind === "emaktab" ? { kind: "emaktab", jar: Object.fromEntries(Object.entries(s.jar).filter(([k]) => /^UZDnevnikAuth_/i.test(k))) } : s);
  const fresh: Diary = { ...r.diary, auto: true };
  await saveDiary(db, userId, fresh);
  return { diary: fresh };
}

const diaryKb: Keyboard = { inline_keyboard: [[{ text: "Подключить дневник", web_app: { url: appUrl(SITE_URL, "/diary") } }]] };
const loginKb: Keyboard = { inline_keyboard: [[{ text: "Войти через Telegram", web_app: { url: appUrl(SITE_URL, "/dashboard") } }]] };
const EXPIRED = "Сессия дневника закончилась — данные могут быть не самыми свежими. Войди в eMaktab или EMIS на сайте ещё раз, чтобы обновление снова шло само.";

type View = { kind: "day"; offset: number } | { kind: "hw" } | { kind: "gpa" };

async function show(db: Db, chatId: number, from: TgUserLite, view: View, editId?: number) {
  const row = await rowOf(db, from.id);
  if (!row) return void (await send(chatId, NEED_LOGIN_TEXT, loginKb));
  const data = (row.data ?? {}) as Record<string, unknown>;
  const stored = data.diary as Diary | undefined;
  if (view.kind !== "gpa" && !stored) return void (await send(chatId, NO_DIARY_TEXT, diaryKb));
  if (stored?.auto && Date.now() - Date.parse(stored.fetchedAt) > STALE_MS) await tg("sendChatAction", { chat_id: chatId, action: "typing" });
  const { diary, expired } = await freshDiary(db, row.user_id, stored);
  const msg =
    view.kind === "day" ? scheduleMessage(diary!, view.offset, SITE_URL)
    : view.kind === "hw" ? homeworkMessage(diary!, SITE_URL)
    : gpaMessage(diary, data.profile ? profileGpa100(data.profile as Profile) : null, SITE_URL);
  const text = expired ? `${msg.text}\n\n${EXPIRED}` : msg.text;
  if (editId) {
    const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: msg.keyboard });
    if (r.ok) return;
  }
  await send(chatId, text, msg.keyboard);
}

async function setRemind(db: Db, chatId: number, from: TgUserLite, on: boolean | null, editId?: number) {
  const row = await rowOf(db, from.id);
  if (!row) return void (await send(chatId, NEED_LOGIN_TEXT, loginKb));
  const next = on ?? !row.tg_diary_remind;
  if (next && !(row.data as Record<string, unknown> | null)?.diary) return void (await send(chatId, `Напоминание работает по дневнику. ${NO_DIARY_TEXT}`, diaryKb));
  await db.from("user_state").update({ tg_diary_remind: next }).eq("user_id", row.user_id);
  const m = remindStatus(next);
  if (editId) {
    const r = await tg("editMessageText", { chat_id: chatId, message_id: editId, text: m.text, parse_mode: "HTML", reply_markup: m.keyboard });
    if (r.ok) return;
  }
  await send(chatId, m.text, m.keyboard);
}

const DAY_CMDS: Record<string, number> = { schedule: 0, raspisanie: 0, today: 0, tomorrow: 1, zavtra: 1 };

/** true — обновление обработано здесь. */
export async function handleSchoolUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const cq = u.callback_query;
  if (cq?.data?.startsWith("sc:")) return handleCallback(db, cq);
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  if (!cmd) return false;
  if (cmd.cmd in DAY_CMDS) await show(db, m.chat.id, m.from, { kind: "day", offset: DAY_CMDS[cmd.cmd] });
  else if (cmd.cmd === "homework" || cmd.cmd === "dz") await show(db, m.chat.id, m.from, { kind: "hw" });
  else if (cmd.cmd === "gpa" || cmd.cmd === "grades" || cmd.cmd === "baho") await show(db, m.chat.id, m.from, { kind: "gpa" });
  else if (cmd.cmd === "remind") await setRemind(db, m.chat.id, m.from, null);
  else return false;
  return true;
}

async function handleCallback(db: Db, cq: TgCallback): Promise<boolean> {
  await tg("answerCallbackQuery", { callback_query_id: cq.id });
  const chatId = cq.message?.chat.id ?? cq.from.id;
  // Сообщение с текстом меняем на месте; если это фото или другое — присылаем новое.
  const editId = cq.message && !cq.message.photo ? cq.message.message_id : undefined;
  const [, act, arg] = (cq.data ?? "").split(":");
  if (act === "d") await show(db, chatId, cq.from, { kind: "day", offset: Math.min(Math.max(Number(arg) || 0, -1), 13) }, editId);
  else if (act === "hw") await show(db, chatId, cq.from, { kind: "hw" }, editId);
  else if (act === "gpa") await show(db, chatId, cq.from, { kind: "gpa" }, editId);
  else if (act === "r") await setRemind(db, chatId, cq.from, arg === "on", editId);
  return true;
}

/**
 * Вечернее напоминание (cron около 19:00 по Ташкенту): уроки на завтра и домашка к ним — тем, кто включил /remind.
 * Один раз в день (tg_diary_reminded_on); без уроков завтра не пишем. Свежий дневник подтягиваем, пока есть время.
 */
export async function sendDiaryReminders(limit = 1000): Promise<{ checked: number; sent: number; refreshed: number }> {
  const db = supabaseAdmin();
  if (!db) return { checked: 0, sent: 0, refreshed: 0 };
  const started = Date.now();
  const today = tashToday();
  const { data } = await db
    .from("user_state")
    .select("user_id,data,telegram_id,tg_diary_reminded_on")
    .eq("tg_diary_remind", true)
    .not("telegram_id", "is", null)
    .or(`tg_diary_reminded_on.is.null,tg_diary_reminded_on.lt.${today}`)
    .limit(limit);
  let sent = 0, refreshed = 0;
  for (const row of data ?? []) {
    if (Date.now() - started > 50_000) break; // остальным — при следующем запуске
    const d = (row.data ?? {}) as Record<string, unknown>;
    let diary = d.diary as Diary | undefined;
    if (!diary || (d.demo as { active?: boolean } | undefined)?.active) continue;
    // Подтягиваем свежий дневник, только пока укладываемся во время (вход в eMaktab — несколько секунд).
    if (diary.auto && Date.now() - started < 35_000 && Date.now() - Date.parse(diary.fetchedAt) > 8 * 3600_000) {
      const f = await freshDiary(db, row.user_id, diary, 8 * 3600_000).catch(() => null);
      if (f?.diary && f.diary.fetchedAt !== diary.fetchedAt) refreshed++;
      diary = f?.diary ?? diary;
    }
    const msg = reminderMessage(diary, SITE_URL);
    if (msg) {
      const r = await send(row.telegram_id as number, msg.text, msg.keyboard);
      if (r.ok) sent++;
    }
    await db.from("user_state").update({ tg_diary_reminded_on: today }).eq("user_id", row.user_id);
  }
  return { checked: data?.length ?? 0, sent, refreshed };
}
