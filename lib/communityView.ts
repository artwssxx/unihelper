// Комьюнити на экране (приложение для телефона и сайт): чистые помощники чата, карточки участника и жалоб.
// Без пакетов — их берёт и приложение (mobile/, через Metro). Тесты — communityView.test.ts.

import { cleanList, gradeLabel, looksLikeContact, type ChatSummary, type Message, type Org, type Post, type PublicProfile } from "./community";
import { t } from "./i18n/ru";

/** Новые сообщения из опроса — к уже показанным: без повторов, по порядку id (id растут со временем). */
export function mergeMessages(prev: readonly Message[] | null, incoming: readonly Message[]): Message[] {
  const map = new Map<number, Message>();
  for (const m of prev ?? []) map.set(m.id, m);
  for (const m of incoming) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.id - b.id);
}

/** С какого id спрашивать новые сообщения (?after=…): самый большой из показанных, 0 — ещё ничего нет. */
export function lastMessageId(msgs: readonly Message[] | null): number {
  let max = 0;
  for (const m of msgs ?? []) if (m.id > max) max = m.id;
  return max;
}

const TASHKENT_MS = 5 * 3600_000; // UTC+5 круглый год

/** День по Ташкенту «ГГГГ-ММ-ДД» — разделители дней в чате. */
export function tashkentDay(iso: string | number | Date): string {
  const ms = iso instanceof Date ? iso.getTime() : typeof iso === "number" ? iso : Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + TASHKENT_MS).toISOString().slice(0, 10);
}

/** «Сегодня», «Вчера» или null (тогда дата словами). */
export function dayName(day: string, now: number = Date.now()): "Сегодня" | "Вчера" | null {
  const today = tashkentDay(now);
  if (day === today) return "Сегодня";
  if (day === tashkentDay(now - 86_400_000)) return "Вчера";
  return null;
}

export type ChatRow =
  | { kind: "day"; key: string; day: string }
  | { kind: "msg"; key: string; m: Message; head: boolean; tail: boolean };

/** Подряд идущие сообщения одного автора в пределах 5 минут — одна группа (имя над первым, время и «хвостик» у последнего). */
const GROUP_GAP = 5 * 60_000;

/** Строки чата по порядку: разделитель дня перед первым сообщением дня, у сообщений — начало и конец группы. */
export function chatRows(msgs: readonly Message[]): ChatRow[] {
  const rows: ChatRow[] = [];
  let prevDay = "";
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const day = tashkentDay(m.createdAt);
    if (day !== prevDay) {
      rows.push({ kind: "day", key: `d:${day}`, day });
      prevDay = day;
    }
    const before = msgs[i - 1];
    const after = msgs[i + 1];
    const same = (a: Message | undefined, b: Message | undefined) =>
      Boolean(a && b && a.userId === b.userId && a.mine === b.mine && tashkentDay(a.createdAt) === tashkentDay(b.createdAt) && Math.abs(Date.parse(b.createdAt) - Date.parse(a.createdAt)) <= GROUP_GAP);
    rows.push({ kind: "msg", key: `m:${m.id}`, m, head: !same(before, m), tail: !same(m, after) });
  }
  return rows;
}

/** Блокировка скрывает людей друг от друга: личные чаты с заблокированными не показываем (сервер их из списка не убирает). */
export function visibleChats(items: readonly ChatSummary[], blocked: readonly string[]): ChatSummary[] {
  const b = new Set(blocked);
  return items.filter((c) => !(c.kind === "direct" && c.peerId && b.has(c.peerId)));
}

export const unreadTotal = (items: readonly ChatSummary[]) => items.reduce((s, c) => s + (c.unread > 0 ? c.unread : 0), 0);

/** Сообщения, проекты и участники без заблокированных (сразу после блокировки — до ответа сервера). */
export const withoutBlockedMessages = (msgs: readonly Message[], blocked: readonly string[]) => msgs.filter((m) => !m.userId || !blocked.includes(m.userId));
export const withoutBlockedPosts = (posts: readonly Post[], blocked: readonly string[]) => posts.filter((p) => !p.author || !blocked.includes(p.author.userId));
export const withoutBlockedPeople = <P extends { userId: string }>(people: readonly P[], blocked: readonly string[]) => people.filter((p) => !blocked.includes(p.userId));

/** Буквы для аватара: первые буквы двух первых слов имени. */
export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.match(/[^.,;:!?«»"'()[\]{}\-_*#@/\\|]/)?.[0]?.toUpperCase() ?? "")
      .join("") || "U"
  );
}

/** Подпись направления из анкеты («cs» → «IT и Computer Science»); своё — как есть. */
export function majorLabel(m: string | null | undefined): string | null {
  if (!m) return null;
  return (t.majors as Record<string, string>)[m] ?? m;
}

/** Части подписи участника по порядку: класс/курс, город (текст человека), направление. Пустые — не показываем. */
export function personMetaParts(p: Pick<PublicProfile, "grade" | "city" | "major">): { text: string; user: boolean }[] {
  const out: { text: string; user: boolean }[] = [];
  const g = gradeLabel(p.grade);
  if (g) out.push({ text: g, user: false });
  if (p.city?.trim()) out.push({ text: p.city.trim(), user: true });
  const m = majorLabel(p.major);
  if (m) out.push({ text: m, user: false });
  return out;
}

/** Готовые причины жалобы (на сайте — свободный текст с такими примерами); «Другое» — только своими словами. */
export const REPORT_REASONS = [
  "Спам или реклама",
  "Оскорбления или травля",
  "Просит телефон, адрес или фото",
  "Зовёт встретиться или в другой мессенджер",
  "Обман или просит деньги",
  "Неприемлемый контент",
  "Другое",
] as const;

/** Текст жалобы для /api/community/report: причина и подробности; null — пока не хватает (нужно от 3 символов). */
export function reportText(reason: string | null, details: string): string | null {
  const d = details.replace(/\s+/g, " ").trim();
  const r = reason && reason !== "Другое" ? reason : "";
  const text = [r, d].filter(Boolean).join(". ").slice(0, 500);
  return text.length >= 3 ? text : null;
}

/** Черновик карточки участника: имя и первая буква фамилии, класс, город и направление — из анкеты (как на сайте). */
export type CardDraft = { name: string; grade: number | null; city: string; major: string; bio: string; skills: string; lookingFor: string; visible: boolean };

export function cardDraft(
  p: (PublicProfile & { visible?: boolean }) | null | undefined,
  quiz: { grade?: number | null; city?: string | null; major?: string | null } | null | undefined,
  fullName: string | null | undefined,
): CardDraft {
  const first = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    name: p?.name ?? (first[0] ? `${first[0]}${first[1] ? ` ${first[1][0]}.` : ""}` : ""),
    grade: p?.grade ?? quiz?.grade ?? null,
    city: p?.city ?? quiz?.city ?? "",
    major: p?.major ?? quiz?.major ?? "",
    bio: p?.bio ?? "",
    skills: (p?.skills ?? []).join(", "),
    lookingFor: p?.lookingFor ?? "",
    visible: p ? p.visible !== false : true,
  };
}

/** Навыки и роли из строки «через запятую» — так, как их сохранит сервер (cleanList). */
export const splitList = (text: string) => cleanList(text.split(/[,\n]/));

/** Тело PUT /api/community/me. */
export function cardPayload(f: CardDraft) {
  return {
    name: f.name.trim(),
    grade: f.grade,
    city: f.city.trim() || null,
    major: f.major || null,
    bio: f.bio.trim(),
    skills: splitList(f.skills),
    lookingFor: f.lookingFor.trim(),
    visible: f.visible,
  };
}

/** Есть ли в тексте карточки или публикации что-то похожее на телефон, адрес, почту или мессенджер — предупреждаем до отправки. */
export const hasContact = (...texts: (string | null | undefined)[]) => texts.some((x) => Boolean(x && looksLikeContact(x)));

/** Сколько уже занято в лимите тарифа: открытые свои проекты и свои организации. */
export const myOpenPosts = (posts: readonly Post[]) => posts.filter((p) => p.mine && p.status === "open").length;
export const myOrgs = (orgs: readonly Org[]) => orgs.filter((o) => o.isOwner).length;
