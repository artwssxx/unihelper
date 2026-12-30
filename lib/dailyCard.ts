// «Каждый день новое»: карточка на главной — слово дня из готовых колод (IELTS, SAT, связки), формула SAT Math
// и короткий факт о поступлении из базы знаний Юни (только актуальные, с источником). Выбор — по дате Ташкента,
// одинаковый у всех и на всех устройствах; на uz/en — только то, что переведено (слова и формулы), без русских фактов.
// «В карточки» кладёт слово или формулу в свою колоду «Карточки дня» (store.flashDecks). Чистые функции, с тестами.

import { BUILTIN_DECKS } from "./flashDecks";
import { MAX_CARDS_PER_DECK, MAX_DECKS, type Deck, type Flashcard } from "./flashcards";
import type { KnowledgeFact } from "./knowledge";
import { isResearchFact, outdatedReason, type VerifyReport } from "./knowledgeFreshness";

export type DailyLang = "ru" | "uz" | "en";
export type DailyKind = "word" | "formula" | "fact";

export interface DailyFact { id: string; title: string; text: string; url: string; host: string }
export type DailyItem =
  | { kind: "word"; day: string; deckId: string; topic: string; card: Flashcard }
  | { kind: "formula"; day: string; deckId: string; topic: string; card: Flashcard }
  | { kind: "fact"; day: string; fact: DailyFact };

export const WORD_DECKS = ["b-ielts-awl", "b-sat-words", "b-linking"] as const;
export const FORMULA_DECK = "b-sat-math";
/** Своя колода, куда «В карточки» складывает слова и формулы дня. */
export const DAILY_DECK = "d-daily";
/** Факт дня — короткий: не длиннее этого. */
export const FACT_MAX = 240;

const DAY = 86_400_000;
const decks = new Map(BUILTIN_DECKS.map((d) => [d.id, d]));
const pool = (ids: readonly string[]) => ids.flatMap((id) => (decks.get(id)?.cards ?? []).map((card) => ({ deckId: id, topic: decks.get(id)!.topic ?? "", card })));
const WORDS = pool(WORD_DECKS);
const FORMULAS = pool([FORMULA_DECK]);

/** Номер дня от 1970-01-01 по дате «2026-12-29» (дата — уже по Ташкенту). */
export const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY);
/** День по Ташкенту. */
export const tashkentDay = (now: Date) => new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
export const isDay = (s: unknown): s is string => typeof s === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** k-й элемент перестановки 0..len-1 (шаг, взаимно простой с длиной): все по разу, соседние дни — не подряд из одной колоды. */
function nth(k: number, len: number, salt: number): number {
  let step = 7;
  while (gcd(step, len) !== 1) step++;
  return (((k * step + salt) % len) + len) % len;
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/**
 * Факты для «факта дня»: только исследование (не справочные записи каталога), короткие, актуальные на этот день
 * (не прошлый цикл и не прошедшие сроки), с https-источником, без новостей с датой в заголовке
 * и без цитат, не найденных при последней сверке.
 */
export function dailyFacts(facts: readonly KnowledgeFact[], now: Date, verify: Pick<VerifyReport, "results"> | null = null): DailyFact[] {
  const bad = new Set((verify?.results ?? []).filter((r) => r.status === "missing" || r.status === "no-excerpt").map((r) => r.id));
  return facts
    .filter((f) => isResearchFact(f) && !bad.has(f.id) && f.text.length <= FACT_MAX && f.title.length <= 120 && /^https:\/\//.test(f.source_url))
    .filter((f) => !/\d{1,2}\.\d{2}\.\d{4}/.test(f.title) && !outdatedReason(f, now))
    .map((f) => ({ id: f.id, title: f.title, text: f.text, url: f.source_url, host: host(f.source_url) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Что сегодня: на русском — слово, формула, факт по кругу; на uz/en (и без фактов) — слово и формула. */
export function kindFor(day: string, lang: DailyLang, hasFacts: boolean): DailyKind {
  const n = dayNumber(day);
  if (lang === "ru" && hasFacts) return (["word", "formula", "fact"] as const)[((n % 3) + 3) % 3];
  return n % 2 === 0 ? "word" : "formula";
}

/** Карточка дня для даты Ташкента и языка интерфейса. */
export function pickDaily(day: string, lang: DailyLang, facts: readonly DailyFact[]): DailyItem {
  const n = dayNumber(day);
  const kind = kindFor(day, lang, facts.length > 0);
  // Номер «круга» этого вида: каждый вид идёт по своей перестановке и не повторяется, пока не покажет все.
  const cycle = lang === "ru" && facts.length ? 3 : 2;
  const k = Math.floor(n / cycle);
  if (kind === "fact") return { kind, day, fact: facts[nth(k, facts.length, 3)] };
  const list = kind === "word" ? WORDS : FORMULAS;
  const x = list[nth(k, list.length, kind === "word" ? 11 : 5)];
  return { kind, day, deckId: x.deckId, topic: x.topic, card: x.card };
}

/** Перевод слова или названия формулы на язык интерфейса (на английском — без перевода). */
export const translation = (card: Flashcard, lang: DailyLang) => (lang === "en" ? null : card.tr?.[lang] ?? null);

const dailyCardId = (item: Extract<DailyItem, { card: Flashcard }>) => `${item.deckId}-${item.card.id}`;

/** Уже лежит в «Карточках дня». */
export function inDailyDeck(decksList: readonly Deck[] | undefined, item: DailyItem): boolean {
  if (item.kind === "fact") return false;
  const d = decksList?.find((x) => x.id === DAILY_DECK);
  return Boolean(d?.cards.some((c) => c.id === dailyCardId(item)));
}

/**
 * Положить слово или формулу дня в свою колоду «Карточки дня» (создаётся при первом добавлении, как новая колода на странице
 * карточек). Повтор — без изменений; колод уже 30 — "full"; в колоде больше 200 — уходят самые старые.
 */
export function addDailyCard(decksList: readonly Deck[] | undefined, item: DailyItem, now: Date): { decks: Deck[]; result: "added" | "exists" | "full" | "fact" } {
  const list = [...(decksList ?? [])];
  if (item.kind === "fact") return { decks: list, result: "fact" };
  if (inDailyDeck(list, item)) return { decks: list, result: "exists" };
  const card: Flashcard = { ...item.card, id: dailyCardId(item) };
  const at = now.toISOString();
  const cur = list.find((d) => d.id === DAILY_DECK);
  if (!cur) {
    if (list.length >= MAX_DECKS) return { decks: list, result: "full" };
    const deck: Deck = {
      id: DAILY_DECK, title: "Карточки дня", description: "Слова и формулы дня с главной", topic: "Каждый день", source: "manual",
      cards: [card], newPerDay: 10, reviewsPerDay: 150, createdAt: at, updatedAt: at,
    };
    return { decks: [deck, ...list], result: "added" };
  }
  const next: Deck = { ...cur, cards: [...cur.cards, card].slice(-MAX_CARDS_PER_DECK), updatedAt: at };
  return { decks: list.map((d) => (d.id === DAILY_DECK ? next : d)), result: "added" };
}
