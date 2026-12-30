import "server-only";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { SITE_URL } from "@/lib/site";
import {
  checkText, DAILY_LIMIT, FOLLOWUP_LIMIT, NOTICE_TITLE, REPLY_MAX, staffCard, ticketNo, userReplyMessage,
  type ShotType, type StaffTicket, type SupportContext, type SupportKind, type SupportReply, type SupportStatus, type SupportTicket,
} from "@/lib/support";
import { appUrl } from "@/lib/telegram/bot";
import { addNotification } from "./notifications";
import { supabaseAdmin } from "./supabase";
import { send, tg, tgUpload } from "./tgBot";

// Поддержка: обращения учеников (таблицы support_tickets/support_replies, миграция 0051; скриншоты — закрытое хранилище
// support-files). Новое обращение уходит карточкой всей команде бота (bot_staff), ответ — из бота или админки —
// приходит ученику уведомлением на сайте и в бот (если Telegram привязан и уведомления включены).
// Пока миграция не применена, всё отвечает «unavailable», а не падает.

const BUCKET = "support-files";
const TICKET = "id,user_id,kind,text,status,context,screenshot,user_name,tg_username,staff_messages,closed_by,created_at,updated_at";
const REPLY = "id,ticket_id,author,text,by_name,via,created_at";

type Db = NonNullable<ReturnType<typeof supabaseAdmin>>;
type Msg = { chat_id: number; message_id: number };
export type TicketRow = {
  id: string; user_id: string; kind: SupportKind; text: string; status: SupportStatus; context: SupportContext; screenshot: string | null;
  user_name: string | null; tg_username: string | null; staff_messages: Msg[]; closed_by: string | null; created_at: string; updated_at: string;
};
type ReplyRow = { id: string; ticket_id: string; author: "user" | "staff"; text: string; by_name: string | null; via: string; created_at: string };
export type AdminTicket = StaffTicket & { screenshot: boolean; closed_by: string | null; updated_at: string };

/** Работа после ответа (Next after()); вне запроса (скрипты, тесты) — сразу в фоне. */
function later(fn: () => Promise<void>) {
  const run = () => fn().catch((e) => console.error("[support] after", (e as Error).message));
  try {
    after(run);
  } catch {
    void run();
  }
}

/** Таблицы ещё нет (миграция 0051 не применена) — «недоступно», без падения. */
const missing = (e: { code?: string; message?: string } | null | undefined) => Boolean(e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message ?? "")));

const toReply = (r: ReplyRow): SupportReply => ({ id: r.id, author: r.author, text: r.text, by: r.by_name, created_at: r.created_at });
const staffView = (t: TicketRow, replies: ReplyRow[]): StaffTicket => ({
  id: t.id, kind: t.kind, text: t.text, status: t.status, context: t.context, has_screenshot: Boolean(t.screenshot), created_at: t.created_at,
  user_id: t.user_id, user_name: t.user_name, tg_username: t.tg_username, replies: replies.map(toReply),
});

async function repliesOf(db: Db, ids: string[]): Promise<Map<string, ReplyRow[]>> {
  const out = new Map<string, ReplyRow[]>();
  if (!ids.length) return out;
  const { data } = await db.from("support_replies").select(REPLY).in("ticket_id", ids).order("created_at");
  for (const r of (data ?? []) as ReplyRow[]) out.set(r.ticket_id, [...(out.get(r.ticket_id) ?? []), r]);
  return out;
}

async function ticketWithReplies(db: Db, id: string): Promise<{ t: TicketRow; replies: ReplyRow[] } | null> {
  const { data } = await db.from("support_tickets").select(TICKET).eq("id", id).maybeSingle();
  if (!data) return null;
  const replies = (await repliesOf(db, [id])).get(id) ?? [];
  return { t: data as TicketRow, replies };
}

// ── Ученик ─────────────────────────────────────────────────────────────────

export type CreateResult = { ok: true; ticket: SupportTicket } | { ok: false; error: "unavailable" | "limit" | "invalid" | "db" };

export async function createTicket(userId: string, input: { kind: SupportKind; text: string; context: SupportContext; shot?: { bytes: Uint8Array; type: ShotType } | null }): Promise<CreateResult> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "unavailable" };
  const text = checkText(input.text);
  if (!text.ok) return { ok: false, error: "invalid" };
  // Лимит — по базе за последние сутки (память инстанса на Vercel не общая).
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count, error: cErr } = await db.from("support_tickets").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
  if (missing(cErr)) return { ok: false, error: "unavailable" };
  if ((count ?? 0) >= DAILY_LIMIT) return { ok: false, error: "limit" };

  const { data: st } = await db.from("user_state").select("display_name,telegram_username,data").eq("user_id", userId).maybeSingle();
  const fullName = ((st?.data as { contact?: { fullName?: string } } | null)?.contact?.fullName || (st?.display_name as string | null) || "").trim().slice(0, 120) || null;
  const { data, error } = await db
    .from("support_tickets")
    .insert({ user_id: userId, kind: input.kind, text: text.value, context: input.context, user_name: fullName, tg_username: (st?.telegram_username as string | null) ?? null })
    .select(TICKET)
    .single();
  if (error || !data) {
    if (!missing(error)) console.error("[support] insert", error?.message);
    return { ok: false, error: missing(error) ? "unavailable" : "db" };
  }
  let row = data as TicketRow;
  if (input.shot) {
    const ext = input.shot.type === "image/jpeg" ? "jpg" : input.shot.type.split("/")[1];
    const path = `${userId}/${row.id}-${randomBytes(3).toString("hex")}.${ext}`;
    const up = await db.storage.from(BUCKET).upload(path, input.shot.bytes, { contentType: input.shot.type, upsert: false });
    if (up.error) console.error("[support] upload", up.error.message);
    else {
      await db.from("support_tickets").update({ screenshot: path }).eq("id", row.id);
      row = { ...row, screenshot: path };
    }
  }
  const saved = row;
  later(() => deliverToStaff(db, saved, [], input.shot ? { bytes: input.shot.bytes, type: input.shot.type } : null));
  return { ok: true, ticket: publicTicket(saved, []) };
}

const publicTicket = (t: TicketRow, replies: ReplyRow[]): SupportTicket => ({
  id: t.id, kind: t.kind, text: t.text, status: t.status, context: t.context, has_screenshot: Boolean(t.screenshot), created_at: t.created_at, updated_at: t.updated_at,
  // Ученику — без имён команды.
  replies: replies.map((r) => ({ id: r.id, author: r.author, text: r.text, created_at: r.created_at })),
});

/** Свои обращения с перепиской (последние 30). null — поддержка недоступна (нет базы или миграции). */
export async function myTickets(userId: string): Promise<SupportTicket[] | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  const { data, error } = await db.from("support_tickets").select(TICKET).eq("user_id", userId).order("created_at", { ascending: false }).limit(30);
  if (error) {
    if (!missing(error)) console.error("[support] list", error.message);
    return null;
  }
  const rows = (data ?? []) as TicketRow[];
  const replies = await repliesOf(db, rows.map((r) => r.id));
  return rows.map((t) => publicTicket(t, replies.get(t.id) ?? []));
}

/** Ученик дописывает в своё обращение: оно снова ждёт ответа, команда получает свежую карточку. */
export async function userFollowUp(userId: string, ticketId: string, raw: string, via: "site" | "app"): Promise<{ ok: true } | { ok: false; error: "unavailable" | "invalid" | "not_found" | "closed" | "limit" }> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "unavailable" };
  const text = checkText(raw, REPLY_MAX);
  if (!text.ok) return { ok: false, error: "invalid" };
  const cur = await ticketWithReplies(db, ticketId).catch(() => null);
  if (!cur || cur.t.user_id !== userId) return { ok: false, error: "not_found" };
  if (cur.t.status === "closed") return { ok: false, error: "closed" };
  const day = Date.now() - 86_400_000;
  if (cur.replies.filter((r) => r.author === "user" && Date.parse(r.created_at) > day).length >= FOLLOWUP_LIMIT) return { ok: false, error: "limit" };
  const { data: rep, error } = await db.from("support_replies").insert({ ticket_id: ticketId, author: "user", text: text.value, via }).select(REPLY).single();
  if (error || !rep) return { ok: false, error: missing(error) ? "unavailable" : "invalid" };
  const now = new Date().toISOString();
  await db.from("support_tickets").update({ status: "open", updated_at: now }).eq("id", ticketId);
  const t = { ...cur.t, status: "open" as const, updated_at: now };
  const replies = [...cur.replies, rep as ReplyRow];
  // Старые карточки — без кнопок («продолжение ниже»), новая — внизу чата у каждого из команды.
  later(async () => {
    const old = staffCard(staffView(t, replies)).text;
    for (const m of t.staff_messages ?? []) await tg("editMessageText", { chat_id: m.chat_id, message_id: m.message_id, text: `${old}\n\n<i>Ученик дописал — актуальная карточка ниже.</i>`, parse_mode: "HTML" });
    await deliverToStaff(db, t, replies, null);
  });
  return { ok: true };
}

// ── Команда ────────────────────────────────────────────────────────────────

/** Карточка всей команде бота; скриншот — отдельным сообщением ответом на карточку. */
async function deliverToStaff(db: Db, t: TicketRow, replies: ReplyRow[], shot: { bytes: Uint8Array; type: ShotType } | null) {
  const { data: staff } = await db.from("bot_staff").select("telegram_id").not("telegram_id", "is", null);
  const card = staffCard(staffView(t, replies));
  const sent: Msg[] = [];
  for (const s of staff ?? []) {
    const chat = s.telegram_id as number;
    const r = await send(chat, card.text, card.reply_markup);
    const msg = r.result as { message_id?: number } | undefined;
    if (!r.ok || !msg?.message_id) continue;
    sent.push({ chat_id: chat, message_id: msg.message_id });
    if (shot) {
      const fields = { chat_id: chat, caption: `Скриншот к обращению №${ticketNo(t.id)}`, reply_to_message_id: msg.message_id };
      const file = { bytes: Buffer.from(shot.bytes), name: `support-${ticketNo(t.id)}.${shot.type === "image/jpeg" ? "jpg" : shot.type.split("/")[1]}`, type: shot.type };
      // WEBP и очень большие картинки Telegram как фото не берёт — тогда файлом.
      const p = shot.type === "image/webp" ? { ok: false } : await tgUpload("sendPhoto", fields, { ...file, field: "photo" });
      if (!p.ok) await tgUpload("sendDocument", fields, { ...file, field: "document" });
    }
  }
  await db.from("support_tickets").update({ staff_messages: sent }).eq("id", t.id);
}

/** Обновить карточку у всех из команды (после ответа или смены статуса). */
async function refreshCards(db: Db, id: string) {
  const cur = await ticketWithReplies(db, id);
  if (!cur) return;
  const card = staffCard(staffView(cur.t, cur.replies));
  for (const m of cur.t.staff_messages ?? []) await tg("editMessageText", { chat_id: m.chat_id, message_id: m.message_id, text: card.text, parse_mode: "HTML", reply_markup: card.reply_markup });
}

async function notifyUser(db: Db, t: TicketRow, reply: string) {
  await addNotification(t.user_id, { kind: "support", title: NOTICE_TITLE, body: reply, link: `/support#${t.id}` });
  const { data: st } = await db.from("user_state").select("telegram_id,tg_notify").eq("user_id", t.user_id).maybeSingle();
  if (st?.telegram_id && st.tg_notify) {
    await send(st.telegram_id as number, userReplyMessage(t, reply), { inline_keyboard: [[{ text: "Открыть обращение", web_app: { url: appUrl(SITE_URL, "/support") } }]] });
  }
}

/** Ответ команды (из бота или админки): обращение — «есть ответ», ученику — уведомление на сайте и в бот. */
export async function staffReply(ticketId: string, raw: string, by: { name: string | null; via: "bot" | "admin" }): Promise<{ ok: true; ticket: TicketRow } | { ok: false; error: "unavailable" | "invalid" | "not_found" }> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, error: "unavailable" };
  const text = checkText(raw, REPLY_MAX);
  if (!text.ok) return { ok: false, error: "invalid" };
  const { data: t, error: tErr } = await db.from("support_tickets").select(TICKET).eq("id", ticketId).maybeSingle();
  if (missing(tErr)) return { ok: false, error: "unavailable" };
  if (!t) return { ok: false, error: "not_found" };
  const { error } = await db.from("support_replies").insert({ ticket_id: ticketId, author: "staff", text: text.value, by_name: by.name?.slice(0, 80) ?? null, via: by.via });
  if (error) return { ok: false, error: "invalid" };
  const now = new Date().toISOString();
  await db.from("support_tickets").update({ status: "answered", updated_at: now, closed_by: null }).eq("id", ticketId);
  const row = { ...(t as TicketRow), status: "answered" as const, updated_at: now };
  await notifyUser(db, row, text.value).catch((e) => console.error("[support] notify", (e as Error).message));
  await refreshCards(db, ticketId).catch(() => undefined);
  return { ok: true, ticket: row };
}

/** Закрыть или открыть снова. Ученику ничего не шлём — он видит статус на /support. */
export async function setTicketStatus(ticketId: string, status: SupportStatus, by: string | null): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const { data, error } = await db
    .from("support_tickets")
    .update({ status, closed_by: status === "closed" ? by?.slice(0, 80) ?? "команда" : null, updated_at: new Date().toISOString() })
    .eq("id", ticketId)
    .select("id");
  if (error || !data?.length) return false;
  await refreshCards(db, ticketId).catch(() => undefined);
  return true;
}

/** Открытые обращения для /support в боте (самые старые — первыми). */
export async function openTickets(limit = 10): Promise<StaffTicket[]> {
  const db = supabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("support_tickets").select(TICKET).eq("status", "open").order("created_at").limit(limit);
  const rows = (data ?? []) as TicketRow[];
  const replies = await repliesOf(db, rows.map((r) => r.id));
  return rows.map((t) => staffView(t, replies.get(t.id) ?? []));
}

/** Список для админки: фильтр по статусу, по 30 на страницу. null — поддержка недоступна. */
export async function adminTickets(status: SupportStatus | "all", page = 0): Promise<{ items: AdminTicket[]; total: number; open: number } | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  let q = db.from("support_tickets").select(TICKET, { count: "exact" });
  if (status !== "all") q = q.eq("status", status);
  const [list, open] = await Promise.all([
    q.order("updated_at", { ascending: false }).range(page * 30, page * 30 + 29),
    db.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  if (list.error) {
    if (!missing(list.error)) console.error("[support] admin", list.error.message);
    return null;
  }
  const rows = (list.data ?? []) as TicketRow[];
  const replies = await repliesOf(db, rows.map((r) => r.id));
  return {
    items: rows.map((t) => ({ ...staffView(t, replies.get(t.id) ?? []), screenshot: Boolean(t.screenshot), closed_by: t.closed_by, updated_at: t.updated_at })),
    total: list.count ?? 0,
    open: open.count ?? 0,
  };
}

/** Временная ссылка на скриншот (5 минут) — для админки. */
export async function screenshotUrl(ticketId: string): Promise<string | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  const { data } = await db.from("support_tickets").select("screenshot").eq("id", ticketId).maybeSingle();
  if (!data?.screenshot) return null;
  const { data: s } = await db.storage.from(BUCKET).createSignedUrl(data.screenshot as string, 300);
  return s?.signedUrl ?? null;
}
