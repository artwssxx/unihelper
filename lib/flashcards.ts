// Флеш-карточки: колоды (встроенные, из уроков, свои и собранные ИИ), расписание FSRS с четырьмя оценками,
// дневные лимиты и порядок «сначала изучаемые, потом повторения, потом новые» — как в IHT LMS
// (ihsp-backend: flashcards/domain/study.py, с разрешения автора). Чистые функции, без сети и хранилища.
//
// Типы вопросов по карточке: «перевернуть», «обратная сторона», «выбор из четырёх», «впиши слово».

import { AGAIN, EASY, GOOD, HARD, review, type FsrsState, type Rating } from "./fsrs";

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  /** Пример употребления (для слов). */
  example?: string;
  /** Перевод для подсказки на языке интерфейса. */
  tr?: { ru?: string; uz?: string };
}
export interface Deck {
  id: string;
  title: string;
  description?: string;
  source: "builtin" | "lesson" | "manual" | "ai";
  /** Подпись темы: IELTS, SAT, эссе… */
  topic?: string;
  cards: Flashcard[];
  newPerDay: number;
  reviewsPerDay: number;
  createdAt: string;
  updatedAt: string;
}
export type CardState = "learning" | "review";
export interface CardProgress extends FsrsState { state: CardState }
/** Учёт дня по Ташкенту: сколько карточек показано, сколько новых и повторений по колодам. */
export interface FlashDay { n: number; newBy: Record<string, number>; revBy: Record<string, number> }
export type StudyMode = "flip" | "reverse" | "choice" | "type" | "mix";

export const MAX_DECKS = 30;
export const MAX_CARDS_PER_DECK = 200;
export const FRONT_MAX = 200;
export const BACK_MAX = 600;
const DAY = 86_400_000;
const TASH = 5 * 3_600_000;

export const pkey = (deckId: string, cardId: string) => `${deckId}:${cardId}`;
/** День по Ташкенту, «2026-11-30». */
export const studyDay = (now: Date) => new Date(now.getTime() + TASH).toISOString().slice(0, 10);
/** Конец учебного дня (полночь по Ташкенту). */
export const dayEnd = (now: Date) => new Date(Date.parse(`${studyDay(now)}T00:00:00Z`) - TASH + DAY);

export interface StudyCounts { learning: number; review: number; new: number }
export interface StudyPlan { card: Flashcard | null; isNew: boolean; counts: StudyCounts; /** Ближайшая изучаемая карточка позже (через 10 минут после ошибки). */ nextAt: string | null }

/** Следующая карточка колоды: изучаемые, срок которых настал → повторения до конца дня (в пределах лимита) → новые (в пределах лимита). */
export function planStudy(deck: Deck, progress: Record<string, CardProgress>, day: FlashDay | undefined, now: Date): StudyPlan {
  const end = dayEnd(now).getTime();
  const t = now.getTime();
  const p = (c: Flashcard) => progress[pkey(deck.id, c.id)];
  const learning = deck.cards.filter((c) => p(c)?.state === "learning").sort((a, b) => p(a)!.dueAt.localeCompare(p(b)!.dueAt));
  const learningNow = learning.filter((c) => Date.parse(p(c)!.dueAt) <= t);
  const reviews = deck.cards.filter((c) => p(c)?.state === "review" && Date.parse(p(c)!.dueAt) < end).sort((a, b) => p(a)!.dueAt.localeCompare(p(b)!.dueAt));
  const reviewQueue = reviews.slice(0, Math.max(0, deck.reviewsPerDay - (day?.revBy[deck.id] ?? 0)));
  const newQueue = deck.cards.filter((c) => !p(c)).slice(0, Math.max(0, deck.newPerDay - (day?.newBy[deck.id] ?? 0)));
  const card = learningNow[0] ?? reviewQueue[0] ?? newQueue[0] ?? null;
  const later = learning.filter((c) => Date.parse(p(c)!.dueAt) > t && Date.parse(p(c)!.dueAt) < end)[0];
  return {
    card,
    isNew: Boolean(card && !p(card)),
    counts: { learning: learning.filter((c) => Date.parse(p(c)!.dueAt) < end).length, review: reviewQueue.length, new: newQueue.length },
    nextAt: later ? p(later)!.dueAt : null,
  };
}

/** Ответ на карточку: новое состояние и учёт дня. */
export function rateCard(deck: Deck, card: Flashcard, progress: Record<string, CardProgress>, days: Record<string, FlashDay>, rating: Rating, now: Date) {
  const key = pkey(deck.id, card.id);
  const cur = progress[key];
  const base: FsrsState = cur ?? { stability: 0.1, difficulty: 5, dueAt: now.toISOString(), lastReviewAt: null, reps: 0, lapses: 0 };
  const next = review(base, rating, now);
  const round = (x: number) => Math.round(x * 1000) / 1000;
  const state: CardProgress = { ...next, stability: round(next.stability), difficulty: round(next.difficulty), state: rating === AGAIN ? "learning" : "review" };
  const d = studyDay(now);
  const today = days[d] ?? { n: 0, newBy: {}, revBy: {} };
  const wasReview = cur?.state === "review";
  const day: FlashDay = {
    n: today.n + 1,
    newBy: cur ? today.newBy : { ...today.newBy, [deck.id]: (today.newBy[deck.id] ?? 0) + 1 },
    revBy: wasReview ? { ...today.revBy, [deck.id]: (today.revBy[deck.id] ?? 0) + 1 } : today.revBy,
  };
  return { progress: { ...progress, [key]: state }, days: trimDays({ ...days, [d]: day }) };
}

/** Храним учёт за последние 120 дней. */
export function trimDays(days: Record<string, FlashDay>): Record<string, FlashDay> {
  const keys = Object.keys(days).sort().slice(-120);
  return Object.fromEntries(keys.map((k) => [k, days[k]]));
}

const span = (ms: number) => {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${Math.max(1, m)} мин`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} д`;
  const mo = Math.round(d / 30);
  return mo < 12 ? `${mo} мес` : `${Math.round(d / 365)} г`;
};
/** Через сколько вернётся карточка при каждой оценке — подписи под кнопками. */
export function intervals(cur: CardProgress | undefined, now: Date): Record<"again" | "hard" | "good" | "easy", string> {
  const base: FsrsState = cur ?? { stability: 0.1, difficulty: 5, dueAt: now.toISOString(), lastReviewAt: null, reps: 0, lapses: 0 };
  const after = (r: Rating) => span(Date.parse(review(base, r, now).dueAt) - now.getTime());
  return { again: after(AGAIN), hard: after(HARD), good: after(GOOD), easy: after(EASY) };
}

/** Тип вопроса для карточки в смешанном режиме: стабильно для карточки и дня. */
export function modeFor(mode: StudyMode, deck: Deck, card: Flashcard, now: Date): Exclude<StudyMode, "mix"> {
  if (mode !== "mix") return mode === "choice" && deck.cards.length < 4 ? "flip" : mode;
  const kinds: Exclude<StudyMode, "mix">[] = deck.cards.length >= 4 ? ["flip", "choice", "type", "reverse"] : ["flip", "reverse"];
  let h = 0;
  for (const ch of `${studyDay(now)}:${card.id}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const k = kinds[h % kinds.length];
  return k === "type" && card.front.length > 40 ? "flip" : k;
}

/** Четыре варианта обратной стороны: верный и три других из колоды, порядок стабилен для карточки. */
export function choicesFor(deck: Deck, card: Flashcard): string[] {
  const others = deck.cards.filter((c) => c.id !== card.id && c.back !== card.back);
  let h = 7;
  for (const ch of card.id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  const picked: string[] = [];
  for (let i = 0; i < others.length && picked.length < 3; i++) {
    const c = others[(h + i * 7) % others.length];
    if (!picked.includes(c.back)) picked.push(c.back);
  }
  const all = [...picked, card.back];
  const shift = h % all.length;
  return [...all.slice(shift), ...all.slice(0, shift)];
}

const clean = (s: string) => s.trim().toLowerCase().replace(/ё/g, "е").replace(/[’‘`]/g, "'").replace(/[.,!?;:«»"()]/g, "").replace(/\s+/g, " ").replace(/^(to|the|a|an) /, "");
function lev(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}
/** Проверка вписанного ответа: без регистра и артикля; одна опечатка в длинном слове — «почти» (оценка «трудно»). */
export function checkTyped(expected: string, given: string): "right" | "close" | "wrong" {
  const variants = expected.split(/\s*[/;]\s*|\s+or\s+/i).map(clean).filter(Boolean);
  const g = clean(given);
  if (!g) return "wrong";
  if (variants.includes(g)) return "right";
  return variants.some((v) => v.length >= 5 && lev(v, g) <= 1) ? "close" : "wrong";
}

/** Карточки из текста «термин — значение» (по строке; разделитель — тире, двоеточие, табуляция или « = »). */
export function parseCards(text: string, limit = MAX_CARDS_PER_DECK): Flashcard[] {
  const out: Flashcard[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().replace(/^[-•*\d.)\s]+(?=\S)/, "").match(/^(.{1,200}?)\s*(?:\t|\s[—–-]\s|:\s|\s=\s)\s*(.{1,600})$/);
    if (!m) continue;
    const front = m[1].trim(), back = m[2].trim();
    if (front && back && !out.some((c) => c.front.toLowerCase() === front.toLowerCase())) out.push({ id: `c${out.length + 1}`, front, back });
    if (out.length >= limit) break;
  }
  return out;
}

export function newDeck(title: string, cards: Flashcard[], source: Deck["source"], now = new Date()): Deck {
  return {
    id: `d${now.getTime().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, title: title.trim().slice(0, 80) || "Моя колода", source,
    cards: cards.slice(0, MAX_CARDS_PER_DECK).map((c, i) => ({ ...c, id: c.id || `c${i + 1}`, front: c.front.slice(0, FRONT_MAX), back: c.back.slice(0, BACK_MAX) })),
    newPerDay: 15, reviewsPerDay: 150, createdAt: now.toISOString(), updatedAt: now.toISOString(),
  };
}

/** Сводка колоды для списка: новых на сегодня, к повторению, изучено (карточки, которые хоть раз ответили). */
export function deckSummary(deck: Deck, progress: Record<string, CardProgress>, day: FlashDay | undefined, now: Date) {
  const plan = planStudy(deck, progress, day, now);
  const seen = deck.cards.filter((c) => progress[pkey(deck.id, c.id)]).length;
  const mature = deck.cards.filter((c) => (progress[pkey(deck.id, c.id)]?.stability ?? 0) >= 21).length;
  return { total: deck.cards.length, seen, mature, due: plan.counts.learning + plan.counts.review, new: plan.counts.new };
}

/** Серия дней подряд с занятиями (сегодня ещё можно успеть — серия не обрывается). */
export function flashStreak(days: Record<string, FlashDay>, now: Date): number {
  let n = 0;
  let t = now.getTime();
  if (!days[studyDay(now)]?.n) t -= DAY;
  while (days[studyDay(new Date(t))]?.n) {
    n++;
    t -= DAY;
  }
  return n;
}
