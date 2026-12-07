import "server-only";
import type { EventItem } from "@/lib/content/events";
import { applicationCard, parseReviewCallback, reviewKeyboard, STATUS_LABEL, type ApplicationCfg } from "@/lib/eventForms";
import { escapeHtml, parseCommand, type TgUpdate } from "@/lib/telegram/bot";
import { getContent } from "./contentStore";
import { applicationEvent, canReview, deliverPendingFor, getApplication, resolveOwner, reviewApplication } from "./eventApplications";
import { supabaseAdmin } from "./supabase";
import { send, tg } from "./tgBot";

// Заявки на ивенты в боте: владелец ивента получает карточку заявки с кнопками решения, пишет ответ ученику,
// смотрит последние заявки (/apps). Каждый, кто пишет боту, запоминается (@username → ID), чтобы владельца можно было
// указать по @username; заявки, ждавшие владельца, досылаются при его первом сообщении.

const REPLY_TTL_MS = 30 * 60 * 1000;

/** true — обновление обработано здесь. */
export async function handleApplicationUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  // Только личные чаты: сообщения в группах — не контакты бота.
  if (u.message && u.message.chat.type !== "private") return false;
  const from = u.message?.from ?? u.callback_query?.from;
  if (!from) return false;
  // Кто писал боту: @username → ID (раз в обновление; дёшево).
  const { data: contact } = await db.from("tg_contacts").select("username,reply_app,reply_until").eq("telegram_id", from.id).maybeSingle();
  const uname = from.username?.toLowerCase() ?? null;
  if (!contact || contact.username !== uname) {
    await db.from("tg_contacts").upsert({ telegram_id: from.id, username: uname, updated_at: new Date().toISOString() }, { onConflict: "telegram_id" });
    // Новый контакт может оказаться владельцем ивента — дошлём ждавшие заявки.
    if (!contact) void deliverPendingFor(from.id, uname).catch(() => undefined);
  }

  // Кнопки решения по заявке.
  const cb = u.callback_query;
  const parsed = cb ? parseReviewCallback(cb.data) : null;
  if (cb && cb.data?.startsWith("ap:")) {
    const answer = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, ...(text ? { text } : {}) });
    if (!parsed) return answer().then(() => true);
    const app = await getApplication(parsed.id);
    const ev = app ? await applicationEvent(app.event_id) : null;
    if (!app || !ev) return answer("Заявка не найдена").then(() => true);
    if (!(await canReview(from.id, ev))) return answer("Решать по заявке может только владелец ивента").then(() => true);
    const chatId = cb.message?.chat.id ?? from.id;
    if (app.status === "cancelled") return answer("Ученик отозвал заявку").then(() => true);
    if (parsed.action === "show") {
      await answer();
      await send(chatId, card(app, ev), reviewKeyboard(app.id));
      return true;
    }
    if (parsed.action === "reply") {
      await db.from("tg_contacts").update({ reply_app: app.id, reply_until: new Date(Date.now() + REPLY_TTL_MS).toISOString() }).eq("telegram_id", from.id);
      await answer();
      await send(chatId, `Напиши ответ ученику по заявке №${app.id.slice(0, 8)} одним сообщением. Он придёт ему на сайт и в бот. /cancel — не отвечать.`);
      return true;
    }
    const next = await reviewApplication(app.id, { status: parsed.action }, "owner");
    // «Нужно уточнить» без пояснения непонятно ученику — ждём текст уточнения (до сообщений в Telegram, чтобы ответ не опередил).
    if (next && parsed.action === "needs_info") {
      await db.from("tg_contacts").update({ reply_app: app.id, reply_until: new Date(Date.now() + REPLY_TTL_MS).toISOString() }).eq("telegram_id", from.id);
    }
    await answer(next ? `Статус: ${STATUS_LABEL[parsed.action]}` : "Не получилось сохранить");
    if (next) {
      await send(chatId, `Заявка №${app.id.slice(0, 8)}: <b>${STATUS_LABEL[parsed.action]}</b>. Ученик получил уведомление.`);
      if (parsed.action === "needs_info") await send(chatId, "Напиши, что именно уточнить, — ученик увидит это вместе со статусом. /cancel — без пояснения.");
    }
    return true;
  }

  const m = u.message;
  if (!m || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);

  // Ответ ученику (после «Ответить ученику» / «Нужно уточнить»).
  if (contact?.reply_app && contact.reply_until && new Date(contact.reply_until).getTime() > Date.now()) {
    if (cmd?.cmd === "cancel") {
      await db.from("tg_contacts").update({ reply_app: null, reply_until: null }).eq("telegram_id", from.id);
      await send(m.chat.id, "Хорошо, ответ не отправлен.");
      return true;
    }
    if (!cmd && m.text?.trim()) {
      const app = await getApplication(contact.reply_app);
      const ev = app ? await applicationEvent(app.event_id) : null;
      await db.from("tg_contacts").update({ reply_app: null, reply_until: null }).eq("telegram_id", from.id);
      if (!app || !ev || !(await canReview(from.id, ev))) {
        await send(m.chat.id, "Заявка не найдена или нет прав.");
        return true;
      }
      const next = await reviewApplication(app.id, { reply: m.text.trim() }, "owner");
      await send(m.chat.id, next ? `Ответ по заявке №${app.id.slice(0, 8)} отправлен ученику.` : "Не получилось отправить ответ.");
      return true;
    }
  }

  // /apps — последние заявки на мои ивенты.
  if (cmd?.cmd === "apps") {
    const mine = await ownedEvents(from.id, uname);
    if (!mine.length) return false;
    const { data } = await db.from("event_applications").select("id,event_id,status,updated_at").in("event_id", mine.map((e) => e.id)).neq("status", "cancelled").order("updated_at", { ascending: false }).limit(15);
    const rows = (data ?? []) as { id: string; event_id: string; status: keyof typeof STATUS_LABEL; updated_at: string }[];
    if (!rows.length) {
      await send(m.chat.id, `Заявок пока нет. Ваши ивенты: ${mine.map((e) => `«${escapeHtml(e.title)}»`).join(", ")}.`);
      return true;
    }
    await send(m.chat.id, "<b>Последние заявки</b> — нажми, чтобы открыть с кнопками решения:", {
      inline_keyboard: rows.map((r) => [{ text: `№${r.id.slice(0, 8)} · ${STATUS_LABEL[r.status]} · ${mine.find((e) => e.id === r.event_id)?.title ?? r.event_id}`.slice(0, 60), callback_data: `ap:show:${r.id}` }]),
    });
    return true;
  }
  return false;
}

function card(app: NonNullable<Awaited<ReturnType<typeof getApplication>>>, ev: EventItem & { application: ApplicationCfg }) {
  return applicationCard({
    eventTitle: ev.title, status: app.status, cfg: ev.application, answers: app.answers, consents: Object.fromEntries(Object.keys(app.consents ?? {}).map((k) => [k, true])),
    files: app.files, createdAt: app.created_at, shortId: app.id.slice(0, 8), reply: app.reply,
  });
}

/** Ивенты, где этот человек — владелец заявок. */
async function ownedEvents(telegramId: number, username: string | null): Promise<(EventItem & { application: ApplicationCfg })[]> {
  const all = ((await getContent("events")) as EventItem[]).filter((e) => e.registrationMode === "application" && e.application);
  const out: (EventItem & { application: ApplicationCfg })[] = [];
  for (const e of all) {
    const o = e.application!.owner?.trim().replace(/^@/, "").toLowerCase();
    if (!o) continue;
    if (o === String(telegramId) || (username && o === username) || (await resolveOwner(e.application!.owner)) === telegramId) out.push(e as EventItem & { application: ApplicationCfg });
  }
  return out;
}
