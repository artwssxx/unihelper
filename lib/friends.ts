// Друзья в комьюнити: заявки, личная ссылка-код «добавь меня в друзья», приглашения друзей на ивенты.
// Чистые функции и правила (общие для сайта, сервера и приложения), с тестами. Запись — lib/server/friends.ts.

import type { PublicProfile } from "./community";

/** Код ссылки: 8 знаков без похожих (нет I, O, 0, 1) — его можно продиктовать. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const FRIEND_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
export const isFriendCode = (s: unknown): s is string => typeof s === "string" && FRIEND_CODE_RE.test(s);

/** Новый код из случайных байтов (crypto.getRandomValues / randomBytes): 32 знака — по 5 бит на знак без перекоса. */
export function makeFriendCode(bytes: Uint8Array): string {
  if (bytes.length < 8) throw new Error("need 8 bytes");
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHABET[bytes[i] % 32];
  return s;
}

/** Код из того, что ввёл или вставил ученик: сам код, ссылка /f/<код>, ссылка бота ?start=fr_<код> или «fr_<код>». */
export function parseFriendCode(input: string | null | undefined): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;
  const m = s.match(/(?:\/f\/|[?&]start(?:app)?=fr_|^fr_)([A-Za-z0-9]{8})(?![A-Za-z0-9])/i) ?? s.replace(/[\s-]/g, "").match(/^([A-Za-z0-9]{8})$/);
  const code = m?.[1]?.toUpperCase() ?? null;
  return isFriendCode(code) ? code : null;
}

/** Код из параметра /start бота или startapp мини-приложения: «fr_<код>». */
export function friendCodeFromStart(arg: string | null | undefined): string | null {
  const m = arg?.trim().match(/^fr_([A-Za-z0-9]{8})$/);
  const code = m?.[1].toUpperCase() ?? null;
  return isFriendCode(code) ? code : null;
}

/** Страница друзей; с кодом — открывается карточка «добавить в друзья». */
export const friendsPath = (code?: string | null) => (code && isFriendCode(code) ? `/community/friends?add=${code}` : "/community/friends");
/** Короткая ссылка для одноклассников: /f/<код> → вход, анкета → страница друзей с этим кодом. */
export const friendLink = (site: string, code: string) => `${site.replace(/\/$/, "")}/f/${code}`;
/** Ссылка в бота: /start fr_<код> — карточка с кнопкой «Открыть и добавить». */
export const friendBotLink = (bot: string, code: string) => `https://t.me/${bot.replace(/^@/, "")}?start=fr_${code}`;

/** Код из адреса «куда вернуться» (/community/friends?add=…) — чтобы экран входа сказал, зачем входить. */
export function friendCodeFromPath(path: string | null | undefined): string | null {
  if (!path?.startsWith("/community/friends")) return null;
  const q = path.indexOf("?");
  if (q < 0) return null;
  const code = new URLSearchParams(path.slice(q + 1).split("#")[0]).get("add");
  return isFriendCode(code) ? code : null;
}

// ── Заявки и дружба ──
// Одна строка на пару (user_a < user_b): кто отправил (requested_by) и статус. Отклонённая заявка остаётся строкой,
// чтобы тот же человек не присылал её снова каждый день; отменённая и удалённая дружба — статус cancelled.

export type FriendStatus = "pending" | "accepted" | "declined" | "cancelled";
export type FriendRow = { user_a: string; user_b: string; requested_by: string; status: FriendStatus; updated_at: string; notified_at?: string | null };
export type Relation = "self" | "none" | "friends" | "outgoing" | "incoming";

/** Лимиты: заявок в друзья в сутки, приглашений на ивенты в сутки. */
export const FRIEND_REQUESTS_PER_DAY = 30;
export const EVENT_INVITES_PER_DAY = 20;
/** После отказа тот же человек может прислать заявку снова не раньше чем через 30 дней. */
export const DECLINE_COOLDOWN_DAYS = 30;
/** Уведомление о заявке от того же человека — не чаще раза в сутки (отправил, отменил, отправил снова). */
export const NOTIFY_AGAIN_MS = 86400_000;

/** Пара в порядке хранения. */
export function pair(a: string, b: string): { user_a: string; user_b: string } {
  return a < b ? { user_a: a, user_b: b } : { user_a: b, user_b: a };
}
export const otherOf = (row: Pick<FriendRow, "user_a" | "user_b">, me: string) => (row.user_a === me ? row.user_b : row.user_a);

/** Кто мы друг другу: друзья, заявка от меня, заявка мне или никто (отклонённая и отменённая — «никто»). */
export function relationOf(row: Pick<FriendRow, "requested_by" | "status"> | null | undefined, me: string, other: string): Relation {
  if (me === other) return "self";
  if (!row) return "none";
  if (row.status === "accepted") return "friends";
  if (row.status === "pending") return row.requested_by === me ? "outgoing" : "incoming";
  return "none";
}

export type RequestDecision =
  | { kind: "insert" }
  /** Строка есть (отменена, отклонена давно, или я когда-то отклонил его заявку) — снова заявка от меня. */
  | { kind: "reopen"; notify: boolean }
  /** Встречная заявка уже ждёт меня — сразу дружба. */
  | { kind: "accept" }
  | { kind: "already"; relation: "friends" | "outgoing" }
  /** Он(а) отклонил(а) мою заявку недавно. */
  | { kind: "cooldown" };

/** Что сделать с заявкой «я → он(а)» при текущей строке пары. */
export function requestDecision(row: FriendRow | null | undefined, me: string, now = Date.now()): RequestDecision {
  if (!row) return { kind: "insert" };
  if (row.status === "accepted") return { kind: "already", relation: "friends" };
  if (row.status === "pending") return row.requested_by === me ? { kind: "already", relation: "outgoing" } : { kind: "accept" };
  if (row.status === "declined" && row.requested_by === me && now - Date.parse(row.updated_at) < DECLINE_COOLDOWN_DAYS * 86400_000) return { kind: "cooldown" };
  const last = row.notified_at ? Date.parse(row.notified_at) : NaN;
  return { kind: "reopen", notify: !(now - last < NOTIFY_AGAIN_MS) };
}

/** Ответ на заявку и конец дружбы: новый статус или null, если действие к строке не подходит. */
export function respondStatus(row: Pick<FriendRow, "requested_by" | "status"> | null | undefined, me: string, action: "accept" | "decline" | "cancel" | "remove"): FriendStatus | null {
  if (!row) return null;
  if (action === "accept" || action === "decline") return row.status === "pending" && row.requested_by !== me ? (action === "accept" ? "accepted" : "declined") : null;
  if (action === "cancel") return row.status === "pending" && row.requested_by === me ? "cancelled" : null;
  return row.status === "accepted" ? "cancelled" : null;
}

/** Сколько ещё приглашений можно отправить сегодня. */
export const invitesLeft = (sentLastDay: number, limit = EVENT_INVITES_PER_DAY) => Math.max(0, limit - Math.max(0, sentLastDay));

/** Поиск в списке друзей: все слова запроса — в имени, городе или навыках, без учёта регистра и «ё». */
export function matchPerson(p: { name: string; city?: string | null; skills?: string[] }, q: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е");
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm([p.name, p.city ?? "", ...(p.skills ?? [])].join(" "));
  return words.every((w) => hay.includes(w));
}

/** «Азиз К., Мадина и ещё 2» — подпись к аватарам друзей на карточке ивента. */
export function namesLine(names: string[], max = 2): string {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} и ещё ${rest}` : shown.join(" и ").replace(/ и (?=.* и )/g, ", ");
}

/** Текст уведомления о приглашении на ивент. */
export const inviteTitle = (name: string, event: string) => `${name} зовёт тебя на ивент «${event}»`;

// ── Ответы API (общие для сайта и приложения) ──

export type FriendPerson = PublicProfile & { since: string };
export type FriendsState = {
  /** Карточка участника есть — без неё друзей нет (имя для друзей берём из неё). */
  hasCard: boolean;
  /** Код личной ссылки; null — пока нет карточки. */
  code: string | null;
  friends: FriendPerson[];
  incoming: FriendPerson[];
  outgoing: FriendPerson[];
};
/** Друг в окне «Позвать друзей»: уже позван мной на этот ивент, уже записан. */
export type InviteCandidate = PublicProfile & { invited: boolean; going: boolean };
/** Лёгкая карточка человека на ивенте: кто позвал, кто из друзей идёт. */
export type EventPerson = { userId: string; name: string; avatar: string | null };
export type FriendsOnEvents = { invitedBy: Record<string, EventPerson[]>; going: Record<string, EventPerson[]> };

/** Имя для списка всех участников из анкеты: «Имя Ф.» (фамилия — только первая буква); пусто или 1 буква — null. */
export function directoryName(full: string | null | undefined): string | null {
  const parts = (full ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!parts.length) return null;
  const first = parts[0]!.slice(0, 40);
  const last = parts[1] ? ` ${parts[1][0]!.toLocaleUpperCase("ru-RU")}.` : "";
  const name = `${first}${last}`;
  return name.length >= 2 ? name : null;
}
