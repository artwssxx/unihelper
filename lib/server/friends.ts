import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { eventEndMs, whenText, type EventItem } from "@/lib/content/events";
import { eventJoinPath } from "@/lib/eventLinks";
import {
  directoryName, EVENT_INVITES_PER_DAY, FRIEND_REQUESTS_PER_DAY, friendsPath, invitesLeft, inviteTitle, isFriendCode, makeFriendCode, otherOf, pair, requestDecision, respondStatus,
  type EventPerson, type FriendRow, type FriendStatus,
} from "@/lib/friends";
import { SITE_URL } from "@/lib/site";
import { eventInviteMessage } from "@/lib/telegram/friends";
import { blockedSet } from "./community";
import { getContent } from "./contentStore";
import { addNotification } from "./notifications";
import { takeQuota } from "./rateLimit";
import { botEnabled, send } from "./tgBot";

// Друзья: заявки, дружба, личный код ссылки и приглашения друзей на ивенты (таблицы миграции 0052, только service role).
// Правила (кто что может, повтор после отказа, частота уведомлений) — чистые функции lib/friends.ts.
// Пока миграция не применена, запросы падают с «нет таблицы/колонки» — API отвечает 503 «скоро», ничего не ломается.

type Db = SupabaseClient;
type DbError = { code?: string; message?: string } | null;

/** Ошибка «нет таблицы или колонки» — миграция 0052 ещё не применена. */
export const missingSchema = (e: DbError) =>
  Boolean(e && (e.code === "42P01" || e.code === "42703" || e.code === "PGRST204" || e.code === "PGRST205" || /does not exist|could not find/i.test(e.message ?? "")));

export const notReady = () =>
  NextResponse.json({ error: "not_ready", message: "Друзья появятся совсем скоро: раздел ещё настраивается. Пока можно поделиться ссылкой." }, { status: 503 });

const ROW_COLS = "user_a,user_b,requested_by,status,updated_at,notified_at";

export async function rowOf(db: Db, me: string, other: string): Promise<{ row: FriendRow | null; error: DbError }> {
  const { data, error } = await db.from("community_friends").select(ROW_COLS).match(pair(me, other)).maybeSingle();
  return { row: (data as FriendRow | null) ?? null, error };
}

/** Мои строки дружбы с нужными статусами (без заблокированных в любую сторону). null — таблиц ещё нет. */
export async function myRows(db: Db, me: string, statuses: FriendStatus[]): Promise<FriendRow[] | null> {
  const [{ data, error }, blocked] = await Promise.all([
    db.from("community_friends").select(ROW_COLS).or(`user_a.eq.${me},user_b.eq.${me}`).in("status", statuses).limit(1000),
    blockedSet(db, me),
  ]);
  if (error) return null;
  return ((data ?? []) as FriendRow[]).filter((r) => !blocked.has(otherOf(r, me)));
}

/** ID моих друзей. null — таблиц ещё нет. */
export async function friendIds(db: Db, me: string): Promise<string[] | null> {
  const rows = await myRows(db, me, ["accepted"]);
  return rows ? rows.map((r) => otherOf(r, me)) : null;
}

/** Имя в карточке участника (скрытая модератором — «Участник»); нет карточки — null. */
export async function cardName(db: Db, userId: string): Promise<string | null> {
  const { data } = await db.from("community_profiles").select("display_name,hidden_by_admin").eq("user_id", userId).maybeSingle();
  if (!data) return null;
  return data.hidden_by_admin ? "Участник" : (data.display_name as string);
}

/** Моя карточка для действий с друзьями: нет карточки или она скрыта модератором — объяснение, иначе имя. */
async function myCard(db: Db, me: string): Promise<{ name: string } | Result> {
  const { data } = await db.from("community_profiles").select("display_name,hidden_by_admin").eq("user_id", me).maybeSingle();
  if (!data) {
    // Нет карточки — создаём сами из анкеты (имя «Имя Ф.», класс, город, направление), скрытую из поиска «Люди»:
    // заявки в друзья и приглашения на ивенты работают из списка всех участников без лишнего шага.
    const made = await autoCard(db, me);
    return made ?? fail(409, "no_profile", "Сначала создай карточку участника — по ней друзья поймут, кто ты.");
  }
  if (data.hidden_by_admin) return fail(403, "hidden", "Твоя карточка скрыта модератором — пока нельзя добавлять друзей и звать на ивенты.");
  return { name: data.display_name as string };
}

/** Карточка из анкеты (скрыта из поиска «Люди»): null — в анкете нет имени. */
async function autoCard(db: Db, me: string): Promise<{ name: string } | null> {
  const { data } = await db.from("user_state").select("data").eq("user_id", me).maybeSingle();
  const st = (data?.data ?? {}) as { contact?: { fullName?: string }; profile?: { grade?: unknown; city?: unknown; major?: unknown } };
  const name = directoryName(st.contact?.fullName);
  if (!name) return null;
  const p = st.profile ?? {};
  const grade = typeof p.grade === "number" && p.grade >= 7 && p.grade <= 16 ? p.grade : null;
  const city = typeof p.city === "string" && p.city.trim() ? p.city.trim().slice(0, 60) : null;
  const major = typeof p.major === "string" && p.major.trim() ? p.major.trim().slice(0, 40) : null;
  const { error } = await db.from("community_profiles").insert({ user_id: me, display_name: name, grade, city, major, visible: false });
  if (error && error.code !== "23505") return null;
  if (error) return cardName(db, me).then((n) => (n ? { name: n } : null));
  return { name };
}

/** Можно ли позвать в друзья человека без карточки: он в списке всех участников (анкета есть, не родитель, не скрылся). */
async function inDirectory(db: Db, userId: string): Promise<boolean> {
  const { data, error } = await db.from("user_state").select("data,directory_hidden").eq("user_id", userId).maybeSingle();
  if (error || !data) return false;
  const st = (data.data ?? {}) as { profile?: unknown; role?: string; contact?: { fullName?: string } };
  return !data.directory_hidden && Boolean(st.profile) && st.role !== "parent" && Boolean(directoryName(st.contact?.fullName));
}
const isResult = (x: unknown): x is Result => typeof x === "object" && x !== null && "status" in x && "body" in x;

/** Личный код ссылки: есть — отдаём, нет — создаём (уникальность проверяет база). null — нет карточки или колонки. */
export async function ensureFriendCode(db: Db, me: string, reset = false): Promise<string | null | "not_ready"> {
  const { data, error } = await db.from("community_profiles").select("user_id,friend_code").eq("user_id", me).maybeSingle();
  if (error) return missingSchema(error) ? "not_ready" : null;
  if (!data) return null;
  if (data.friend_code && !reset) return data.friend_code as string;
  for (let i = 0; i < 4; i++) {
    const code = makeFriendCode(randomBytes(8));
    const { error: upErr } = await db.from("community_profiles").update({ friend_code: code }).eq("user_id", me);
    if (!upErr) return code;
    if (missingSchema(upErr)) return "not_ready";
  }
  return null;
}

/** Владелец кода (карточка не скрыта модератором). */
export async function codeOwner(db: Db, code: string): Promise<{ userId: string } | null | "not_ready"> {
  if (!isFriendCode(code)) return null;
  const { data, error } = await db.from("community_profiles").select("user_id,hidden_by_admin").eq("friend_code", code).maybeSingle();
  if (error) return missingSchema(error) ? "not_ready" : null;
  return data && !data.hidden_by_admin ? { userId: data.user_id as string } : null;
}

type Result = { status: number; body: Record<string, unknown> };
const ok = (relation: string, extra: Record<string, unknown> = {}): Result => ({ status: 200, body: { ok: true, relation, ...extra } });
const fail = (status: number, error: string, message: string): Result => ({ status, body: { error, message } });

/** Заявка «я → он(а)»: проверки (карточка, блокировка, лимит), запись по правилам requestDecision, уведомление. */
export async function requestFriend(db: Db, me: string, other: string, via: "card" | "link"): Promise<Result> {
  if (me === other) return fail(400, "self", "Это ты сам(а).");
  const mine = await myCard(db, me);
  if (isResult(mine)) return mine;
  const myName = mine.name;
  const { data: prof } = await db.from("community_profiles").select("user_id,hidden_by_admin").eq("user_id", other).maybeSingle();
  if (prof?.hidden_by_admin || (!prof && !(await inDirectory(db, other)))) return fail(404, "not_found", "Участник не найден.");
  if ((await blockedSet(db, me)).has(other)) return fail(403, "blocked", "С этим участником нельзя дружить: один из вас заблокировал другого.");

  const { row, error } = await rowOf(db, me, other);
  if (error) return missingSchema(error) ? fail(503, "not_ready", "Друзья появятся совсем скоро.") : fail(500, "db", "Не получилось. Попробуй ещё раз.");
  const now = new Date().toISOString();
  const d = requestDecision(row, me);
  if (d.kind === "already") return ok(d.relation);
  if (d.kind === "cooldown") return fail(409, "cooldown", "Сейчас заявку этому участнику отправить нельзя. Попробуй позже.");
  if (d.kind === "accept") return respond(db, me, other, "accept");

  // Новые пары — не больше 30 в сутки (база), любые заявки — в памяти инстанса, от рассылки по кругу.
  if (!takeQuota(`id:${me}:friendreq`, FRIEND_REQUESTS_PER_DAY * 2).ok) return fail(429, "rate_limited", "Слишком много заявок за сутки. Продолжи завтра.");
  if (d.kind === "insert") {
    const { count } = await db.from("community_friends").select("user_a", { count: "exact", head: true }).eq("requested_by", me).gt("created_at", new Date(Date.now() - 86400_000).toISOString());
    if ((count ?? 0) >= FRIEND_REQUESTS_PER_DAY) return fail(429, "rate_limited", `Можно отправить до ${FRIEND_REQUESTS_PER_DAY} заявок в сутки. Продолжи завтра.`);
    const { error: insErr } = await db.from("community_friends").insert({ ...pair(me, other), requested_by: me, status: "pending", via, created_at: now, updated_at: now, notified_at: now });
    if (insErr) {
      // Встречная заявка пришла одновременно — повторяем по новой строке.
      if (insErr.code === "23505") return requestFriend(db, me, other, via);
      return fail(500, "db", "Не получилось отправить заявку.");
    }
  } else {
    const { error: upErr } = await db
      .from("community_friends")
      .update({ requested_by: me, status: "pending", via, updated_at: now, ...(d.notify ? { notified_at: now } : {}) })
      .match(pair(me, other));
    if (upErr) return fail(500, "db", "Не получилось отправить заявку.");
    if (!d.notify) return ok("outgoing");
  }
  await addNotification(other, { kind: "friend_request", title: "Новая заявка в друзья", body: `${myName} хочет добавить тебя в друзья.`, link: friendsPath() });
  return ok("outgoing");
}

/** Принять, отклонить, отменить заявку или удалить из друзей. */
export async function respond(db: Db, me: string, other: string, action: "accept" | "decline" | "cancel" | "remove"): Promise<Result> {
  const { row, error } = await rowOf(db, me, other);
  if (error) return missingSchema(error) ? fail(503, "not_ready", "Друзья появятся совсем скоро.") : fail(500, "db", "Не получилось. Попробуй ещё раз.");
  const next = respondStatus(row, me, action);
  if (!next) return fail(409, "stale", "Заявка уже изменилась — обнови страницу.");
  if (action === "accept") {
    const mine = await myCard(db, me);
    if (isResult(mine)) return mine;
    if ((await blockedSet(db, me)).has(other)) return fail(403, "blocked", "С этим участником нельзя дружить.");
  }
  const { data, error: upErr } = await db
    .from("community_friends")
    .update({ status: next, updated_at: new Date().toISOString() })
    .match({ ...pair(me, other), status: row!.status, requested_by: row!.requested_by })
    .select("user_a");
  if (upErr) return fail(500, "db", "Не получилось. Попробуй ещё раз.");
  if (!data?.length) return fail(409, "stale", "Заявка уже изменилась — обнови страницу.");
  if (action === "accept") {
    const name = (await cardName(db, me)) ?? "Участник";
    await addNotification(other, { kind: "friend_accept", title: "Заявка в друзья принята", body: `${name} теперь у тебя в друзьях: можно переписываться и звать друг друга на ивенты.`, link: friendsPath() });
    return ok("friends");
  }
  return ok("none");
}

// ── Ивенты и друзья ──

const isExample = (e: EventItem) => e.organizer.startsWith("[Пример]");
/** Ивент, на который можно звать: есть в ленте, не пример и ещё не закончился. */
export async function invitableEvent(eventId: string): Promise<EventItem | null> {
  const e = ((await getContent("events")) as EventItem[]).find((x) => x.id === eventId);
  if (!e || isExample(e)) return null;
  const end = eventEndMs(e);
  return end != null && end < Date.now() ? null : e;
}

/** Сколько приглашений я отправил за сутки. null — таблиц нет. */
export async function invitesToday(db: Db, me: string): Promise<number | null> {
  const { count, error } = await db.from("community_event_invites").select("id", { count: "exact", head: true }).eq("from_id", me).gt("created_at", new Date(Date.now() - 86400_000).toISOString());
  return error ? null : count ?? 0;
}

/** Друзья, записанные на ивенты (билет registered/attended): eventId → userId[]. */
export async function goingOf(db: Db, ids: string[], eventIds?: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!ids.length) return map;
  let q = db.from("event_tickets").select("user_id,event_id").in("user_id", ids).in("status", ["registered", "attended"]).limit(2000);
  if (eventIds?.length) q = q.in("event_id", eventIds);
  const { data } = await q;
  for (const r of (data ?? []) as { user_id: string; event_id: string }[]) map.set(r.event_id, [...(map.get(r.event_id) ?? []), r.user_id]);
  return map;
}

/**
 * Позвать друзей на ивент: только друзей, один раз на (я, друг, ивент), не больше 20 в сутки.
 * Каждому — уведомление на сайте и, если Telegram привязан и уведомления не выключены (tg_notify, /stop), сообщение в бот.
 */
export async function sendEventInvites(db: Db, me: string, e: EventItem, wanted: string[]): Promise<Result> {
  const mine = await myCard(db, me);
  if (isResult(mine)) return mine;
  const name = mine.name;
  const friends = await friendIds(db, me);
  if (!friends) return fail(503, "not_ready", "Друзья появятся совсем скоро.");
  const set = new Set(friends);
  const targets = [...new Set(wanted)].filter((id) => set.has(id));
  if (!targets.length) return fail(400, "no_friends", "Выбери друзей из списка.");
  const { data: prev, error } = await db.from("community_event_invites").select("to_id").eq("from_id", me).eq("event_id", e.id).in("to_id", targets);
  if (error) return missingSchema(error) ? fail(503, "not_ready", "Друзья появятся совсем скоро.") : fail(500, "db", "Не получилось. Попробуй ещё раз.");
  const already = new Set((prev ?? []).map((r) => r.to_id as string));
  const fresh = targets.filter((id) => !already.has(id));
  const left = invitesLeft((await invitesToday(db, me)) ?? 0);
  if (fresh.length && !left) return fail(429, "rate_limited", `Сегодня ты уже позвал(а) ${EVENT_INVITES_PER_DAY} друзей. Продолжи завтра.`);
  const send_ = fresh.slice(0, left);
  if (send_.length) {
    const { data: inserted, error: insErr } = await db
      .from("community_event_invites")
      .upsert(send_.map((to) => ({ from_id: me, to_id: to, event_id: e.id })), { onConflict: "from_id,to_id,event_id", ignoreDuplicates: true })
      .select("to_id");
    if (insErr) return fail(500, "db", "Не получилось позвать друзей.");
    const got = (inserted ?? []).map((r) => r.to_id as string);
    const when = whenText(e, "ru");
    await Promise.all(got.map((to) => addNotification(to, { kind: "event_invite", title: inviteTitle(name, e.title), body: when, link: eventJoinPath(e.id) })));
    await botInvites(db, got, name, e, when).catch((err) => console.error("[friends] bot invites", (err as Error).message));
    return { status: 200, body: { ok: true, sent: got.length, skipped: targets.length - got.length, left: Math.max(0, left - got.length) } };
  }
  return { status: 200, body: { ok: true, sent: 0, skipped: targets.length, left } };
}

/** Сообщения в бот тем, у кого Telegram привязан, уведомления включены (tg_notify) и рассылки не выключены (/stop). */
async function botInvites(db: Db, ids: string[], from: string, e: EventItem, when: string) {
  if (!ids.length || !botEnabled()) return;
  const { data: states } = await db.from("user_state").select("user_id,telegram_id").in("user_id", ids).not("telegram_id", "is", null).eq("tg_notify", true);
  const tgIds = (states ?? []).map((s) => Number(s.telegram_id)).filter(Number.isFinite);
  if (!tgIds.length) return;
  const { data: muted } = await db.from("tg_contacts").select("telegram_id").in("telegram_id", tgIds).eq("muted", true);
  const off = new Set((muted ?? []).map((m) => Number(m.telegram_id)));
  const msg = eventInviteMessage(from, e, when, SITE_URL);
  for (const id of tgIds.filter((x) => !off.has(x))) await send(id, msg.text, msg.keyboard);
}

/** Лёгкие карточки людей (имя и аватар) — для «кто позвал» и «кто из друзей идёт». */
export function toEventPeople(ids: string[], people: Map<string, { name: string; avatar?: string | null }>): EventPerson[] {
  return ids.flatMap((id) => {
    const p = people.get(id);
    return p ? [{ userId: id, name: p.name, avatar: p.avatar ?? null }] : [];
  });
}
