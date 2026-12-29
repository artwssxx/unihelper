// Практика в приложении: ответы на флеш-карточки и карточки ошибок копятся на телефоне («ожидают отправки»)
// и уходят в аккаунт пачками. Чистые функции: экран показывает аккаунт + ожидающее (mergePractice — те же правила,
// что у сайта при слиянии браузера и аккаунта), при отправке ожидающее сливается со свежими данными аккаунта,
// после — из ожидающего убирается всё, что аккаунт уже знает (так же новое или новее).

import type { FlashDay } from "./flashcards";
import { addCards, MAX_CARDS, type ReviewCard } from "./reviewCards";
import { mergePractice, type PracticeFields } from "./stateMerge";

export type { PracticeFields } from "./stateMerge";

/** Ничего не ждёт отправки. */
export function isEmptyPractice(p: PracticeFields): boolean {
  return !Object.keys(p.flash ?? {}).length && !Object.keys(p.flashDays ?? {}).length && !(p.flashDecks ?? []).length
    && !(p.cards ?? []).length && !Object.keys(p.cardTexts ?? {}).length && !(p.removed ?? []).length;
}

/** Данные ученика из аккаунта → только поля практики (чужие поля не трогаем и не читаем). */
export function practiceOf(data: Record<string, unknown> | null | undefined): PracticeFields {
  const d = data ?? {};
  const obj = <T>(v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : undefined);
  const arr = <T>(v: unknown) => (Array.isArray(v) ? (v as T) : undefined);
  return {
    removed: arr(d.removed), cards: arr(d.cards), cardTexts: obj(d.cardTexts),
    flashDecks: arr(d.flashDecks), flash: obj(d.flash), flashDays: obj(d.flashDays),
  };
}

/** Карточка ошибки, только что добавленная (ещё без ответов): известную аккаунту не заменяет — как addCards («известные не трогаем»). */
const freshAdd = (c: ReviewCard) => !c.lastReviewAt && c.addedAt === c.updatedAt;

const dayCovered = (server: FlashDay | undefined, mine: FlashDay) =>
  Boolean(server) && server!.n >= mine.n
  && Object.entries(mine.newBy ?? {}).every(([k, v]) => (server!.newBy?.[k] ?? 0) >= v)
  && Object.entries(mine.revBy ?? {}).every(([k, v]) => (server!.revBy?.[k] ?? 0) >= v);

/** Убрать из ожидающего то, что в аккаунте уже есть в том же или более свежем виде. */
export function prunePractice(server: PracticeFields, pending: PracticeFields): PracticeFields {
  const sFlash = server.flash ?? {};
  const sDays = server.flashDays ?? {};
  const sDecks = new Map((server.flashDecks ?? []).map((d) => [d.id, d]));
  const sCards = new Map((server.cards ?? []).map((c) => [c.id, c]));
  const sRemoved = new Set(server.removed ?? []);
  const flash = Object.fromEntries(Object.entries(pending.flash ?? {}).filter(([k, v]) => !sFlash[k] || (sFlash[k].lastReviewAt ?? "") < (v.lastReviewAt ?? "")));
  const flashDays = Object.fromEntries(Object.entries(pending.flashDays ?? {}).filter(([d, v]) => !dayCovered(sDays[d], v)));
  const flashDecks = (pending.flashDecks ?? []).filter((d) => !sRemoved.has(d.id) && !(sDecks.has(d.id) && sDecks.get(d.id)!.updatedAt >= d.updatedAt));
  const removed = (pending.removed ?? []).filter((id) => !sRemoved.has(id) || sDecks.has(id));
  const cards = (pending.cards ?? []).filter((c) => !(sCards.has(c.id) && (freshAdd(c) || sCards.get(c.id)!.updatedAt >= c.updatedAt)));
  const cardTexts = Object.fromEntries(Object.entries(pending.cardTexts ?? {}).filter(([k]) => !(server.cardTexts && k in server.cardTexts)));
  return { flash, flashDays, flashDecks, removed, cards, cardTexts };
}

/**
 * Что отправить в аккаунт: свежие данные целиком, а поля практики — слияние с ожидающим.
 * Удалённые колоды уносят свой прогресс (как на сайте при удалении); карточек ошибок не больше MAX_CARDS —
 * сверх лимита убираются самые выученные (как addCards).
 */
export function applyPractice(fresh: Record<string, unknown>, pending: PracticeFields): Record<string, unknown> {
  const server = practiceOf(fresh);
  const known = new Set((server.cards ?? []).map((c) => c.id));
  const mine = pending.cards?.some((c) => freshAdd(c) && known.has(c.id)) ? { ...pending, cards: pending.cards.filter((c) => !(freshAdd(c) && known.has(c.id))) } : pending;
  const merged = mergePractice(server, mine);
  const gone = new Set(pending.removed ?? []);
  if (merged.flash && gone.size) merged.flash = Object.fromEntries(Object.entries(merged.flash).filter(([k]) => !gone.has(k.slice(0, k.indexOf(":")))));
  if (merged.cards && merged.cards.length > MAX_CARDS) {
    const r = addCards(merged.cards, merged.cardTexts ?? {}, [], { source: "mock", exam: "other" });
    merged.cards = r.cards;
    merged.cardTexts = r.texts;
  }
  const out: Record<string, unknown> = { ...fresh };
  for (const [k, v] of Object.entries(merged)) if (v !== undefined) out[k] = v;
  return out;
}

/** После успешной отправки: убрать отправленное (те же объекты) и то, что вошло в отправленные данные. */
export function afterSent(sent: PracticeFields, snapshot: PracticeFields, current: PracticeFields): PracticeFields {
  const sameMap = <T>(cur: Record<string, T> | undefined, snap: Record<string, T> | undefined) =>
    Object.fromEntries(Object.entries(cur ?? {}).filter(([k, v]) => snap?.[k] !== v));
  const sameList = <T>(cur: T[] | undefined, snap: T[] | undefined) => (cur ?? []).filter((x) => !(snap ?? []).includes(x));
  return prunePractice(sent, {
    flash: sameMap(current.flash, snapshot.flash),
    flashDays: sameMap(current.flashDays, snapshot.flashDays),
    flashDecks: sameList(current.flashDecks, snapshot.flashDecks),
    removed: sameList(current.removed, snapshot.removed),
    cards: sameList(current.cards, snapshot.cards),
    cardTexts: sameMap(current.cardTexts, snapshot.cardTexts),
  });
}
