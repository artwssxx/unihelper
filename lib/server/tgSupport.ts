import "server-only";
import { SITE_URL } from "@/lib/site";
import { parseSupportCallback, REPLY_WINDOW_MS, replyPrompt, staffCard, ticketNo } from "@/lib/support";
import { appUrl, parseCommand, type TgUpdate } from "@/lib/telegram/bot";
import { activeDraftKind, dropDraft, loadDraft, saveDraft } from "./botDrafts";
import { openTickets, setTicketStatus, staffReply } from "./support";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";

// Поддержка в боте: карточки обращений у команды (bot_staff) с кнопками hd:r (ответить), hd:x (закрыть), hd:o (открыть снова);
// после «Ответить» следующее сообщение (черновик вида support, не дольше часа) уходит ученику ответом; /cancel — не отвечать.
// /support: команде — открытые обращения, остальным — кнопка «Написать в поддержку» (страница /support в мини-приложении).

type Draft = { ticketId: string; at: number };

async function staffRole(db: NonNullable<ReturnType<typeof supabaseAdmin>>, tgId: number): Promise<string | null> {
  const { data } = await db.from("bot_staff").select("role").eq("telegram_id", tgId).maybeSingle();
  return (data?.role as string | undefined) ?? null;
}

const nameOf = (f: { username?: string; first_name?: string }) => (f.username ? `@${f.username}` : f.first_name ?? "команда");

/** true — обновление обработано здесь. */
export async function handleSupportUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;

  // ── Кнопки карточки ──
  const cq = u.callback_query;
  if (cq) {
    const c = parseSupportCallback(cq.data);
    if (!c) return false;
    const answer = (text?: string, alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });
    if (!(await staffRole(db, cq.from.id))) return answer("Только для команды UniHelper").then(() => true);
    if (c.action === "reply") {
      await saveDraft(db, cq.from.id, "support", { ticketId: c.id, at: Date.now() } satisfies Draft);
      // «Кто нажал последним, тому и текст»: ожидание ответа по заявке на ивент снимаем.
      await db.from("tg_contacts").update({ reply_app: null, reply_until: null }).eq("telegram_id", cq.from.id);
      await answer();
      await send(cq.message?.chat.id ?? cq.from.id, replyPrompt(c.id));
      return true;
    }
    const ok = await setTicketStatus(c.id, c.action === "close" ? "closed" : "open", nameOf(cq.from));
    await answer(ok ? (c.action === "close" ? "Обращение закрыто" : "Обращение снова открыто") : "Обращение не найдено", !ok);
    return true;
  }

  // ── Сообщения в личке ──
  const m = u.message;
  if (!m?.from || m.chat.type !== "private" || !m.text) return false;
  const cmd = parseCommand(m.text);

  if (cmd?.cmd === "support") {
    if (await staffRole(db, m.from.id)) {
      const list = await openTickets(10);
      if (!list.length) await send(m.chat.id, "Открытых обращений в поддержку нет.");
      else {
        await send(m.chat.id, `<b>Ждут ответа: ${list.length}${list.length === 10 ? "+" : ""}</b> — самые старые первыми.`);
        for (const t of list) {
          const card = staffCard(t);
          await send(m.chat.id, card.text, card.reply_markup);
        }
      }
      return true;
    }
    await send(m.chat.id, "Нашёл ошибку, есть идея или вопрос? Напиши в поддержку UniHelper — ответ придёт сюда и на сайт.", {
      inline_keyboard: [[{ text: "Написать в поддержку", web_app: { url: appUrl(SITE_URL, "/support") } }]],
    });
    return true;
  }

  // Ответ на обращение — только если «Ответить» нажато последним и не больше часа назад.
  if ((await activeDraftKind(db, m.from.id)) !== "support") return false;
  const draft = await loadDraft<Draft>(db, m.from.id, "support");
  if (!draft?.ticketId || Date.now() - (draft.at ?? 0) > REPLY_WINDOW_MS) {
    await dropDraft(db, m.from.id, "support");
    return false;
  }
  if (cmd) {
    if (cmd.cmd !== "cancel") return false;
    await dropDraft(db, m.from.id, "support");
    await send(m.chat.id, "Хорошо, ответ не отправлен.");
    return true;
  }
  if (!(await staffRole(db, m.from.id))) {
    await dropDraft(db, m.from.id, "support");
    return false;
  }
  const r = await staffReply(draft.ticketId, m.text, { name: nameOf(m.from), via: "bot" });
  if (!r.ok && r.error === "invalid") {
    await send(m.chat.id, "Ответ пустой или длиннее 2000 символов — напиши ещё раз. /cancel — не отвечать.");
    return true;
  }
  await dropDraft(db, m.from.id, "support");
  await send(m.chat.id, r.ok ? `Ответ на обращение №${ticketNo(draft.ticketId)} отправлен ученику.` : "Не получилось отправить ответ — обращение не найдено или поддержка недоступна.");
  return true;
}
