import "server-only";
import { appUrl, parseCommand, type TgUpdate } from "@/lib/telegram/bot";
import {
  ACCEPTED_TEXT, ACCOUNT_FOUND, ACCOUNT_MISSING, ASK_NAME, ASK_READY, ASK_REASON, BETA_INTRO, DECLINED_READY, REJECTED_TEXT,
  accountPrompt, appendReason, betaLink, betaSummary, checkName, checkReason, isBetaStart, parseBetaCallback, readyKeyboard, reasonDraft, resolvedLine, resumeText, staffCard,
  type BetaApp,
} from "@/lib/telegram/beta";
import { SITE_URL } from "@/lib/site";
import { supabaseAdmin } from "./supabase";
import { tg } from "./tgBot";

// Бот: заявка на бета-тест приложения (/start beta, /beta, кнопки bt:*, ответы текстом на шагах «имя» и «почему»).
// Команда бота (bot_staff) получает карточку с кнопками «Принять / Отклонить»; /betaapps — сводка и ссылка.

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "";
const ACTIVE = ["draft", "awaiting_account", "submitted", "accepted"];
const FIELDS = "id,telegram_id,username,full_name,ready,reason,step,status,user_id,submitted_at,decided_at,staff_messages,updated_at";
// Текст считаем ответом на вопрос заявки, только если человек отвечал недавно — иначе это обычный вопрос Юни.
const ANSWER_WINDOW_MS = 2 * 60 * 60 * 1000;
type Db = NonNullable<ReturnType<typeof supabaseAdmin>>;
type Row = BetaApp & { staff_messages: { chat_id: number; message_id: number }[]; updated_at?: string };

async function active(db: Db, tgId: number): Promise<Row | null> {
  const { data } = await db.from("beta_applications").select(FIELDS).eq("telegram_id", tgId).in("status", ACTIVE).maybeSingle();
  return (data as Row | null) ?? null;
}

async function patch(db: Db, id: string, p: Partial<Row>) {
  await db.from("beta_applications").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id);
}

const say = (chat: number, text: string, extra: Record<string, unknown> = {}) => tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });

async function hasAccount(db: Db, tgId: number): Promise<string | null> {
  const { data } = await db.from("user_state").select("user_id").eq("telegram_id", tgId).maybeSingle();
  return (data?.user_id as string | undefined) ?? null;
}

async function staffRole(db: Db, tgId: number): Promise<string | null> {
  const { data } = await db.from("bot_staff").select("role").eq("telegram_id", tgId).maybeSingle();
  return (data?.role as string | undefined) ?? null;
}

/** Подтверждённая аккаунтом заявка уходит всей команде бота. */
async function submit(db: Db, a: Row, userId: string, chat: number) {
  const now = new Date().toISOString();
  const row: Row = { ...a, user_id: userId, status: "submitted", step: "done", submitted_at: now };
  await patch(db, a.id, { user_id: userId, status: "submitted", step: "done", submitted_at: now });
  await say(chat, ACCOUNT_FOUND);
  const { data: staff } = await db.from("bot_staff").select("telegram_id").not("telegram_id", "is", null);
  const card = staffCard(row);
  const sent: Row["staff_messages"] = [];
  for (const s of staff ?? []) {
    const r = await say(s.telegram_id as number, card.text, card.reply_markup ? { reply_markup: card.reply_markup } : {});
    const msg = r.result as { message_id?: number } | undefined;
    if (r.ok && msg?.message_id) sent.push({ chat_id: s.telegram_id as number, message_id: msg.message_id });
  }
  await patch(db, a.id, { staff_messages: sent });
}

async function askAccountOrSubmit(db: Db, a: Row, chat: number) {
  const uid = await hasAccount(db, a.telegram_id);
  if (uid) return submit(db, a, uid, chat);
  await patch(db, a.id, { step: "account", status: "awaiting_account" });
  const p = accountPrompt(appUrl(SITE_URL, "/dashboard"));
  await say(chat, p.text, { reply_markup: p.reply_markup });
}

export async function handleBetaUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;

  // ── Кнопки ──
  const cq = u.callback_query;
  if (cq) {
    const c = parseBetaCallback(cq.data);
    if (!c) return false;
    const chat = cq.message?.chat.id ?? cq.from.id;
    if (c.kind === "decide") {
      if (!(await staffRole(db, cq.from.id))) {
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Только для команды UniHelper" });
        return true;
      }
      const { data } = await db.from("beta_applications").select(FIELDS).eq("id", c.id).maybeSingle();
      const a = data as Row | null;
      if (!a || a.status !== "submitted") {
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: a ? "Уже решено" : "Заявка не найдена" });
        return true;
      }
      const status = c.accept ? "accepted" : "rejected";
      // Первое решение — итоговое: обновляем только заявку, которая всё ещё ждёт.
      const { data: upd } = await db
        .from("beta_applications")
        .update({ status, decided_by: cq.from.id, decided_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", a.id)
        .eq("status", "submitted")
        .select("id");
      if (!upd?.length) {
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Уже решено" });
        return true;
      }
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: c.accept ? "Принят(а)" : "Отклонено" });
      const by = cq.from.username ? `@${cq.from.username}` : cq.from.first_name ?? "команда";
      const text = staffCard({ ...a, status }).text + resolvedLine(c.accept, by);
      for (const m of a.staff_messages ?? []) await tg("editMessageText", { chat_id: m.chat_id, message_id: m.message_id, text, parse_mode: "HTML" });
      await say(a.telegram_id, c.accept ? ACCEPTED_TEXT : REJECTED_TEXT);
      return true;
    }
    const a = await active(db, cq.from.id);
    if (!a) {
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Заявка не найдена — начни заново: /beta" });
      return true;
    }
    if (c.kind === "ready") {
      await tg("answerCallbackQuery", { callback_query_id: cq.id });
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chat, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
      if (a.step !== "ready") return true;
      if (!c.yes) {
        await patch(db, a.id, { ready: false, status: "declined", step: "done" });
        await say(chat, DECLINED_READY);
        return true;
      }
      await patch(db, a.id, { ready: true, step: "reason" });
      await say(chat, ASK_REASON);
      return true;
    }
    if (c.kind === "reason") {
      if (a.status !== "draft" || a.step !== "reason") {
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Этот шаг уже пройден" });
        return true;
      }
      if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chat, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
      if (!c.done) {
        await tg("answerCallbackQuery", { callback_query_id: cq.id });
        await patch(db, a.id, { reason: null });
        await say(chat, ASK_REASON);
        return true;
      }
      const r = checkReason(a.reason ?? "");
      if (!r.ok) {
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: r.error, show_alert: true });
        return true;
      }
      await tg("answerCallbackQuery", { callback_query_id: cq.id });
      await askAccountOrSubmit(db, { ...a, reason: r.value }, chat);
      return true;
    }
    // «Я создал(а) аккаунт»
    if (a.status !== "awaiting_account") {
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: a.status === "submitted" ? "Заявка уже у команды" : "Сначала ответь на вопросы" });
      return true;
    }
    const uid = await hasAccount(db, a.telegram_id);
    if (!uid) {
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: ACCOUNT_MISSING, show_alert: true });
      return true;
    }
    await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Аккаунт найден" });
    if (cq.message) await tg("editMessageReplyMarkup", { chat_id: chat, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } });
    await submit(db, a, uid, chat);
    return true;
  }

  // ── Сообщения в личке ──
  const m = u.message;
  if (!m?.from || m.chat.type !== "private" || !m.text) return false;
  const cmd = parseCommand(m.text);

  if (cmd?.cmd === "betaapps") {
    if (!(await staffRole(db, m.from.id))) return false;
    const { data } = await db.from("beta_applications").select("status");
    await say(m.chat.id, betaSummary((data ?? []) as { status: BetaApp["status"] }[], betaLink(BOT)));
    const { data: waiting } = await db.from("beta_applications").select(FIELDS).eq("status", "submitted").order("submitted_at").limit(10);
    for (const a of (waiting ?? []) as Row[]) {
      const card = staffCard(a);
      await say(m.chat.id, card.text, card.reply_markup ? { reply_markup: card.reply_markup } : {});
    }
    return true;
  }

  if (cmd && (cmd.cmd === "beta" || (cmd.cmd === "start" && isBetaStart(cmd.arg)))) {
    const a = await active(db, m.from.id);
    if (a) {
      if (a.status === "awaiting_account") return askAccountOrSubmit(db, a, m.chat.id).then(() => true);
      if (a.status === "draft" && a.step === "reason" && a.reason) {
        const d = reasonDraft(a.reason);
        await say(m.chat.id, d.text, d.reply_markup ? { reply_markup: d.reply_markup } : {});
        return true;
      }
      await say(m.chat.id, resumeText(a), a.step === "ready" && a.status === "draft" ? { reply_markup: readyKeyboard() } : {});
      return true;
    }
    const { error } = await db.from("beta_applications").insert({ telegram_id: m.from.id, username: m.from.username ?? null, step: "name", status: "draft" });
    if (error) {
      console.error("[beta] insert", error.message);
      await say(m.chat.id, "Не получилось начать заявку — попробуй ещё раз через минуту: /beta");
      return true;
    }
    await say(m.chat.id, BETA_INTRO);
    await say(m.chat.id, ASK_NAME);
    return true;
  }

  // Ответы текстом — только на шагах «имя» и «почему» и только у начатой недавно заявки.
  if (cmd) return false;
  const a = await active(db, m.from.id);
  if (!a || a.status !== "draft" || (a.step !== "name" && a.step !== "reason")) return false;
  if (a.updated_at && Date.now() - Date.parse(a.updated_at) > ANSWER_WINDOW_MS) return false;
  if (a.step === "name") {
    const r = checkName(m.text);
    if (!r.ok) return say(m.chat.id, `${r.error}\n\n${ASK_NAME}`).then(() => true);
    await patch(db, a.id, { full_name: r.value, step: "ready", username: m.from.username ?? a.username });
    await say(m.chat.id, ASK_READY, { reply_markup: readyKeyboard() });
    return true;
  }
  // Ответ на 3-й вопрос можно присылать несколькими сообщениями: копим и идём дальше только по «Готово».
  const reason = appendReason(a.reason, m.text);
  await patch(db, a.id, { reason });
  const draft = reasonDraft(reason);
  await say(m.chat.id, draft.text, draft.reply_markup ? { reply_markup: draft.reply_markup } : {});
  return true;
}

