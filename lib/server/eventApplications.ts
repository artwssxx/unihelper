import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { after } from "next/server";
import type { EventItem } from "@/lib/content/events";
import {
  applicationCard, applicationsOpen, canEdit, canWithdraw, cleanAnswers, FILE_TYPES, MAX_FILE, parseOwner, reviewKeyboard, sniffType, STATUS_LABEL,
  validateApplication, visibleFieldIds, type AppStatus, type Answers, type ApplicationCfg, type FileMeta, type HistoryItem,
} from "@/lib/eventForms";
import { SITE_URL } from "@/lib/site";
import { appUrl, escapeHtml } from "@/lib/telegram/bot";
import { getContent } from "./contentStore";
import { saveTicket, userTickets } from "./eventTickets";
import { addNotification } from "./notifications";
import { supabaseAdmin } from "./supabase";
import { send, tgUpload } from "./tgBot";

// Заявки на ивенты UniHelper: подача с формой, согласиями, файлами и чеком; доставка владельцу ивента в бот;
// решение (статус) и ответ — от владельца в боте или от админа на сайте; уведомления ученику — на сайт и в бот.
// Файлы — закрытое хранилище event-receipts; ученику и владельцу — только через сервер.

const BUCKET = "event-receipts";

/** Работа после ответа (Next after()); вне запроса (скрипты, тесты) — сразу в фоне. */
function later(fn: () => Promise<void>) {
  const run = () => fn().catch((e) => console.error("[applications] after", (e as Error).message));
  try {
    after(run);
  } catch {
    void run();
  }
}
export type AppRow = {
  id: string; event_id: string; user_id: string; status: AppStatus; answers: Answers; consents: Record<string, { text: string; at: string }>;
  files: FileMeta[]; payment: { amount: number | null; currency: string } | null; reply: string | null; history: HistoryItem[];
  owner_tg: number | null; delivered_at: string | null; created_at: string; updated_at: string;
};

function db() {
  const c = supabaseAdmin();
  if (!c) throw new Error("no_db");
  return c;
}

export async function applicationEvent(eventId: string): Promise<(EventItem & { application: ApplicationCfg }) | null> {
  const ev = ((await getContent("events")) as EventItem[]).find((e) => e.id === eventId);
  return ev && ev.registrationMode === "application" && ev.application ? (ev as EventItem & { application: ApplicationCfg }) : null;
}

/** Telegram ID владельца: числовой ID как есть; @username — по тем, кто писал боту, команде бота или привязанным аккаунтам. */
export async function resolveOwner(owner: string | undefined | null): Promise<number | null> {
  const o = parseOwner(owner);
  if (!o) return null;
  if ("id" in o) return o.id;
  const c = db();
  const [a, b, s] = await Promise.all([
    c.from("tg_contacts").select("telegram_id").ilike("username", o.username).limit(1).maybeSingle(),
    c.from("bot_staff").select("telegram_id").eq("username", o.username).not("telegram_id", "is", null).limit(1).maybeSingle(),
    c.from("user_state").select("telegram_id").ilike("telegram_username", o.username).not("telegram_id", "is", null).limit(1).maybeSingle(),
  ]);
  return (a.data?.telegram_id ?? b.data?.telegram_id ?? s.data?.telegram_id ?? null) as number | null;
}

// ── Подача ──────────────────────────────────────────────────────────────────

export type SubmitResult = { ok: true; app: AppRow } | { ok: false; error: "not_found" | "closed" | "decided" | "invalid" | "file" | "db"; fields?: Record<string, string> };
const folder = (eventId: string, userId: string) => `${eventId}/${userId}`;

/** Загрузить один файл заявки (поле формы или чек). Проверка типа — по первым байтам; до 4 МБ. */
export async function uploadApplicationFile(userId: string, eventId: string, field: string, name: string, bytes: Uint8Array): Promise<{ ok: true; file: FileMeta } | { ok: false; error: string }> {
  const ev = await applicationEvent(eventId);
  if (!ev) return { ok: false, error: "not_found" };
  const cfg = ev.application;
  const allowed = new Set([...cfg.fields.filter((f) => f.type === "file").map((f) => f.id), ...(cfg.payment.enabled ? ["receipt"] : [])]);
  if (!allowed.has(field)) return { ok: false, error: "field" };
  const type = sniffType(bytes);
  if (!type || !bytes.length || bytes.length > MAX_FILE) return { ok: false, error: "type" };
  const ext = type === "application/pdf" ? "pdf" : type.split("/")[1].replace("jpeg", "jpg");
  const path = `${folder(eventId, userId)}/${field}-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}.${ext}`;
  const { error } = await db().storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false });
  if (error) {
    console.error("[applications] upload", error.message);
    return { ok: false, error: "db" };
  }
  const clean = name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) || `${field}.${ext}`;
  return { ok: true, file: { field, path, name: clean, type, size: bytes.length } };
}

export async function submitApplication(userId: string, eventId: string, input: { answers: Answers; consents: Record<string, boolean>; files: { field: string; path: string; name: string }[] }): Promise<SubmitResult> {
  const ev = await applicationEvent(eventId);
  if (!ev) return { ok: false, error: "not_found" };
  const cfg = ev.application;
  if (!applicationsOpen(cfg, ev.startsAt)) return { ok: false, error: "closed" };
  const c = db();
  const { data: prev } = await c.from("event_applications").select("*").eq("event_id", eventId).eq("user_id", userId).maybeSingle();
  const old = prev as AppRow | null;
  if (old && old.status !== "cancelled" && !canEdit(old.status)) return { ok: false, error: "decided" };

  // Файлы — только из папки этого ученика и ивента; тип и размер — из хранилища, не из запроса.
  const dir = folder(eventId, userId);
  const { data: stored } = await c.storage.from(BUCKET).list(dir, { limit: 100 });
  const meta = new Map((stored ?? []).map((o) => [`${dir}/${o.name}`, o.metadata as { size?: number; mimetype?: string } | null]));
  const allowed = new Set([...cfg.fields.filter((f) => f.type === "file").map((f) => f.id), ...(cfg.payment.enabled ? ["receipt"] : [])]);
  const files: FileMeta[] = [];
  for (const f of input.files) {
    // Файл прошлой версии заявки: клиент путей не знает и присылает «keep:<поле>».
    if (f.path === `keep:${f.field}`) {
      const was = old && old.status !== "cancelled" ? old.files.find((x) => x.field === f.field) : null;
      if (was && meta.has(was.path) && !files.some((x) => x.field === f.field)) files.push(was);
      continue;
    }
    const m = meta.get(f.path);
    if (!allowed.has(f.field) || !f.path.startsWith(`${dir}/${f.field}-`) || !m || !FILE_TYPES.includes(m.mimetype as (typeof FILE_TYPES)[number])) return { ok: false, error: "file", fields: { [f.field]: "Файл не найден — прикрепи его ещё раз" } };
    if (files.some((x) => x.field === f.field)) continue;
    files.push({ field: f.field, path: f.path, name: f.name.slice(0, 120), type: m.mimetype!, size: m.size ?? 0 });
  }
  const answers = cleanAnswers(cfg, input.answers);
  // Файлы скрытой ветки формы (ученик передумал) не храним — удалятся вместе с лишними.
  const vis = visibleFieldIds(cfg, answers);
  for (let i = files.length - 1; i >= 0; i--) if (files[i].field !== "receipt" && !vis.has(files[i].field)) files.splice(i, 1);
  const errors = validateApplication(cfg, answers, input.consents, files);
  if (Object.keys(errors).length) return { ok: false, error: "invalid", fields: errors };

  const now = new Date().toISOString();
  const consents = Object.fromEntries(cfg.consents.filter((x) => input.consents[x.id]).map((x) => [x.id, { text: x.text, at: now }]));
  const entry: HistoryItem = { at: now, status: "submitted", by: "student" };
  const history: HistoryItem[] = [...(old?.history ?? []), entry].slice(-50);
  const row = {
    event_id: eventId, user_id: userId, status: "submitted" as AppStatus, answers, consents, files,
    payment: cfg.payment.enabled ? { amount: cfg.payment.amount, currency: cfg.payment.currency } : null,
    reply: old?.status === "needs_info" ? old.reply : null, history, delivered_at: null, updated_at: now,
  };
  const res = old ? await c.from("event_applications").update(row).eq("id", old.id).select("*").single() : await c.from("event_applications").insert(row).select("*").single();
  if (res.error || !res.data) {
    console.error("[applications] save", res.error?.message);
    return { ok: false, error: "db" };
  }
  // Лишние файлы этой папки (замены, брошенные загрузки) удаляем.
  const keep = new Set(files.map((f) => f.path));
  const extra = [...meta.keys()].filter((p) => !keep.has(p));
  if (extra.length) await c.storage.from(BUCKET).remove(extra);
  const app = res.data as AppRow;
  // Доставка владельцу (Telegram, файлы) и уведомление — после ответа ученику: заявка уже сохранена.
  const updated = Boolean(old && old.status !== "cancelled");
  later(async () => {
    await deliverToOwner(app, ev, updated);
    await addNotification(userId, { kind: "event_application", title: `Заявка на «${ev.title}» ${updated ? "обновлена" : "отправлена"}`, body: "Ответ организатора придёт сюда и в Telegram-бот, если он подключён.", link: `/events#${ev.id}` });
  });
  return { ok: true, app };
}

/** Заявки ученика — без путей к файлам. */
export async function myApplications(userId: string) {
  const { data } = await db().from("event_applications").select("id,event_id,status,answers,files,reply,history,created_at,updated_at").eq("user_id", userId).order("updated_at", { ascending: false }).limit(200);
  return ((data ?? []) as AppRow[]).map((a) => ({ ...a, files: a.files.map((f) => ({ field: f.field, name: f.name, size: f.size })) }));
}

export async function withdrawApplication(userId: string, appId: string): Promise<boolean> {
  const c = db();
  const { data } = await c.from("event_applications").select("*").eq("id", appId).eq("user_id", userId).maybeSingle();
  const app = data as AppRow | null;
  if (!app || !canWithdraw(app.status)) return false;
  const now = new Date().toISOString();
  const entry: HistoryItem = { at: now, status: "cancelled", by: "student" };
  const { error } = await c.from("event_applications").update({ status: "cancelled", history: [...app.history, entry].slice(-50), updated_at: now }).eq("id", appId);
  if (error) return false;
  const ev = await applicationEvent(app.event_id);
  const owner = app.owner_tg ?? (ev ? await resolveOwner(ev.application.owner) : null);
  if (owner) await send(owner, `Заявка №${app.id.slice(0, 8)} на «${escapeHtml(ev?.title ?? app.event_id)}» отозвана учеником.`);
  return true;
}

// ── Владелец ивента в боте ──────────────────────────────────────────────────

/** Отправить заявку владельцу: карточка с кнопками решения, затем файлы и чек. Владелец неизвестен — дошлём, когда он напишет боту. */
export async function deliverToOwner(app: AppRow, ev: EventItem & { application: ApplicationCfg }, updated = false): Promise<boolean> {
  const owner = await resolveOwner(ev.application.owner);
  if (!owner) return false;
  const card = applicationCard({
    eventTitle: ev.title, status: app.status, cfg: ev.application, answers: app.answers, consents: Object.fromEntries(Object.keys(app.consents ?? {}).map((k) => [k, true])),
    files: app.files, createdAt: app.created_at, shortId: app.id.slice(0, 8), reply: app.reply, updated, byTeam: app.history[0]?.by === "admin",
  });
  const r = await send(owner, card, reviewKeyboard(app.id));
  if (!r.ok) return false;
  const c = db();
  for (const f of app.files) {
    const { data } = await c.storage.from(BUCKET).download(f.path);
    if (!data) continue;
    const label = f.field === "receipt" ? "Чек об оплате" : ev.application.fields.find((x) => x.id === f.field)?.label ?? "Файл";
    await tgUpload("sendDocument", { chat_id: owner, caption: `${label} · заявка №${app.id.slice(0, 8)}`.slice(0, 1000) }, { field: "document", bytes: Buffer.from(await data.arrayBuffer()), name: f.name, type: f.type });
  }
  await c.from("event_applications").update({ owner_tg: owner, delivered_at: new Date().toISOString() }).eq("id", app.id);
  return true;
}

const lastTry = new Map<string, number>();
/**
 * Досылка заявок, которые не дошли до владельца: сбой Telegram при подаче или заявку внесла команда (из базы).
 * Из фоновой проверки бота (botTick): заявки за 14 дней, каждую — не чаще раза в 10 минут на экземпляр;
 * только что поданные не трогаем — их доставляет сама подача.
 */
export async function deliverUndelivered(limit = 10): Promise<number> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data } = await db().from("event_applications").select("*").is("delivered_at", null).neq("status", "cancelled").gte("created_at", since).order("created_at").limit(30);
  let n = 0;
  for (const app of (data ?? []) as AppRow[]) {
    if (n >= limit) break;
    if (Date.now() - Date.parse(app.updated_at) < 60_000 || Date.now() - (lastTry.get(app.id) ?? 0) < 600_000) continue;
    lastTry.set(app.id, Date.now());
    const ev = await applicationEvent(app.event_id);
    if (ev && (await deliverToOwner(app, ev, app.history.filter((h) => h.status === "submitted").length > 1))) n++;
  }
  return n;
}

/** Владелец впервые написал боту: дошлём заявки, которые ждали его. */
export async function deliverPendingFor(telegramId: number, username: string | null): Promise<number> {
  const events = ((await getContent("events")) as EventItem[]).filter((e) => {
    if (e.registrationMode !== "application" || !e.application) return false;
    const o = parseOwner(e.application.owner);
    return Boolean(o && ("id" in o ? o.id === telegramId : username && o.username === username.toLowerCase()));
  });
  if (!events.length) return 0;
  const { data } = await db().from("event_applications").select("*").in("event_id", events.map((e) => e.id)).is("delivered_at", null).neq("status", "cancelled").order("created_at").limit(30);
  let n = 0;
  for (const app of (data ?? []) as AppRow[]) {
    const ev = events.find((e) => e.id === app.event_id)!;
    if (await deliverToOwner(app, ev as EventItem & { application: ApplicationCfg })) n++;
  }
  return n;
}

/** Может ли этот Telegram-пользователь решать по заявкам ивента: владелец или админ бота. */
export async function canReview(telegramId: number, ev: EventItem & { application: ApplicationCfg }): Promise<boolean> {
  if ((await resolveOwner(ev.application.owner)) === telegramId) return true;
  const { data } = await db().from("bot_staff").select("role").eq("telegram_id", telegramId).maybeSingle();
  return data?.role === "admin";
}

export async function getApplication(appId: string): Promise<AppRow | null> {
  const { data } = await db().from("event_applications").select("*").eq("id", appId).maybeSingle();
  return (data as AppRow | null) ?? null;
}

/** Решение и/или ответ по заявке. by: владелец (бот) или админ (сайт). Ученику — уведомление на сайт и в бот. */
export async function reviewApplication(appId: string, change: { status?: AppStatus; reply?: string | null }, by: "owner" | "admin"): Promise<AppRow | null> {
  const c = db();
  const app = await getApplication(appId);
  if (!app || app.status === "cancelled") return null;
  const ev = await applicationEvent(app.event_id);
  const now = new Date().toISOString();
  const status = change.status ?? app.status;
  const reply = change.reply !== undefined ? (change.reply?.trim().slice(0, 2000) || null) : app.reply;
  const history: HistoryItem[] = [...app.history, { at: now, status, by, ...(change.reply !== undefined ? { reply } : {}) }].slice(-50);
  const { data, error } = await c.from("event_applications").update({ status, reply, history, updated_at: now }).eq("id", appId).select("*").single();
  if (error || !data) return null;
  // Принят — билет с QR для отметки присутствия (если ещё нет).
  if (status === "accepted" && app.status !== "accepted") {
    const has = (await userTickets(app.user_id)).some((t) => t.event_id === app.event_id && t.status !== "cancelled");
    if (!has) await saveTicket(app.user_id, app.event_id, randomUUID(), "registered");
  }
  await notifyApplicant(data as AppRow, ev?.title ?? app.event_id, change.status !== undefined && change.status !== app.status, change.reply !== undefined);
  return data as AppRow;
}

const HINT: Partial<Record<AppStatus, string>> = {
  accepted: "Билет с QR-кодом — в разделе «Ивенты».",
  needs_info: "Организатор просит уточнить заявку: открой её в разделе «Ивенты» и исправь.",
  waitlist: "Если освободится место, статус изменится.",
};

async function notifyApplicant(app: AppRow, title: string, statusChanged: boolean, replied: boolean) {
  const head = statusChanged ? `Заявка на «${title}»: ${STATUS_LABEL[app.status].toLowerCase()}` : `Ответ по заявке на «${title}»`;
  const body = [replied && app.reply ? `Ответ организатора: ${app.reply}` : null, statusChanged ? HINT[app.status] : null].filter(Boolean).join("\n") || null;
  await addNotification(app.user_id, { kind: "event_application", title: head, body, link: `/events#${app.event_id}` });
  const { data: st } = await db().from("user_state").select("telegram_id,tg_notify").eq("user_id", app.user_id).maybeSingle();
  if (st?.telegram_id && st.tg_notify) {
    await send(st.telegram_id as number, [`<b>${escapeHtml(head)}</b>`, body ? escapeHtml(body) : null].filter(Boolean).join("\n"), {
      inline_keyboard: [[{ text: "Открыть заявку", web_app: { url: appUrl(SITE_URL, `/events#${app.event_id}`) } }]],
    });
  }
}

// ── Админка ─────────────────────────────────────────────────────────────────

export async function adminApplications(opts: { eventId?: string; status?: AppStatus | "all"; page?: number }) {
  let q = db().from("event_applications").select("*", { count: "exact" });
  if (opts.eventId) q = q.eq("event_id", opts.eventId);
  if (opts.status && opts.status !== "all") q = q.eq("status", opts.status);
  const page = opts.page ?? 0;
  const { data, count } = await q.order("updated_at", { ascending: false }).range(page * 30, page * 30 + 29);
  return { rows: (data ?? []) as AppRow[], total: count ?? 0 };
}

/** Временная ссылка на файл заявки (5 минут) — для админа. */
export async function fileUrl(path: string): Promise<string | null> {
  const { data } = await db().storage.from(BUCKET).createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}

// ── Билеты ивентов «по заявке» ──────────────────────────────────────────────

/** Ивент билета, если этот Telegram-пользователь — его владелец (или админ бота) и ивент «по заявке»; иначе null. */
export async function ownerEventForTicket(telegramId: number, ticket: string): Promise<string | null> {
  const { data: t } = await db().from("event_tickets").select("event_id").eq("ticket", ticket).maybeSingle();
  if (!t) return null;
  const ev = await applicationEvent(t.event_id as string);
  return ev && (await canReview(telegramId, ev)) ? ev.id : null;
}

/** Имя участника из заявки (поле «из профиля: имя», id name или подпись «Имя…») — чтобы на входе сверить человека. */
export async function ticketHolderName(ticket: string): Promise<string | null> {
  const c = db();
  const { data: t } = await c.from("event_tickets").select("event_id,user_id").eq("ticket", ticket).maybeSingle();
  if (!t) return null;
  const ev = await applicationEvent(t.event_id as string);
  if (!ev) return null;
  const { data: app } = await c.from("event_applications").select("answers").eq("event_id", t.event_id).eq("user_id", t.user_id).maybeSingle();
  const f = ev.application.fields.find((x) => x.prefill === "name") ?? ev.application.fields.find((x) => x.id === "name") ?? ev.application.fields.find((x) => /имя|ism|name/i.test(x.label));
  const v = f ? (app?.answers as Answers | undefined)?.[f.id] : null;
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null;
}
