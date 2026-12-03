// История IELTS Speaking: только баллы (без аудио, расшифровок и ответов). Чистые функции, с тестами:
// запись попытки из результата, очистка старых и чужих записей, последний и лучший результат, ряды для графика
// (итог и 4 критерия) и общая лента с другими моками. Это примерная оценка: в силу профиля и требования вузов не идёт.

import type { MockHistoryItem } from "./clientStore";
import type { CriterionKey, SpeakingResult } from "./speaking";

/** Итог попытки IELTS Speaking (примерная оценка). */
export interface SpeakingAttempt {
  id: string;
  finishedAt: string;
  overall: number;
  low: number;
  high: number;
  criteria: { key: CriterionKey; band: number | null }[];
  source: "ai" | "rules";
  typed: boolean;
  topic: string;
  words: number;
}

/** Сколько попыток храним (в браузере и в аккаунте). */
export const SPEAKING_KEEP = 50;
export const SPEAKING_KEYS: CriterionKey[] = ["fc", "lr", "gra", "p"];
/** Полные названия критериев IELTS и короткие — для переключателя графика. */
export const SPEAKING_NAME: Record<CriterionKey, string> = { fc: "Fluency and Coherence", lr: "Lexical Resource", gra: "Grammatical Range and Accuracy", p: "Pronunciation" };
export const SPEAKING_SHORT: Record<CriterionKey, string> = { fc: "Fluency", lr: "Lexical", gra: "Grammar", p: "Pronunciation" };

const band = (x: unknown): number | null => {
  const v = typeof x === "string" && x.trim() ? Number(x.replace(",", ".")) : x;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 9 ? Math.round(v * 2) / 2 : null;
};

/** Запись в историю из результата оценки: только баллы и тема карточки Part 2 — без текста ответов. */
export function speakingAttemptFrom(r: Pick<SpeakingResult, "overall" | "low" | "high" | "criteria" | "source" | "metrics">, topic: string, id: string, at: Date = new Date()): SpeakingAttempt {
  return cleanSpeaking([{
    id, finishedAt: at.toISOString(), overall: r.overall, low: r.low, high: r.high,
    criteria: r.criteria.map((c) => ({ key: c.key, band: c.band })), source: r.source, typed: r.metrics.spoken === 0, topic, words: r.metrics.words,
  }])[0];
}

/**
 * Очистка истории: старые записи и данные с другого устройства. Оставляем только известные поля (лишнее, например
 * расшифровки, отбрасываем), числа — в шкале IELTS 0–9 с шагом 0,5, критерии — все 4 по порядку (нет данных — null),
 * без дублей по id, по времени, не больше SPEAKING_KEEP последних. Неразборчивые записи пропускаем.
 */
export function cleanSpeaking(raw: unknown): SpeakingAttempt[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, SpeakingAttempt>();
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const overall = band(o.overall);
    const t = typeof o.finishedAt === "string" ? Date.parse(o.finishedAt) : NaN;
    if (overall == null || !Number.isFinite(t)) continue;
    const finishedAt = o.finishedAt as string;
    const id = typeof o.id === "string" && o.id.trim() ? o.id.slice(0, 60) : `sp${t.toString(36)}`;
    const crit = Array.isArray(o.criteria) ? (o.criteria as { key?: unknown; band?: unknown }[]).filter((c) => c && typeof c === "object") : [];
    const low = band(o.low), high = band(o.high);
    byId.set(id, {
      id,
      finishedAt,
      overall,
      low: low != null && low <= overall ? low : Math.max(0, overall - 0.5),
      high: high != null && high >= overall ? high : Math.min(9, overall + 0.5),
      criteria: SPEAKING_KEYS.map((key) => ({ key, band: band(crit.find((c) => c.key === key)?.band) })),
      source: o.source === "ai" ? "ai" : "rules",
      typed: o.typed === true,
      topic: typeof o.topic === "string" ? o.topic.slice(0, 80) : "",
      words: typeof o.words === "number" && Number.isFinite(o.words) ? Math.max(0, Math.round(o.words)) : 0,
    });
  }
  return [...byId.values()].sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt)).slice(-SPEAKING_KEEP);
}

export type SpeakingMetric = "overall" | CriterionKey;
const valueOf = (a: SpeakingAttempt, m: SpeakingMetric): number | null => (m === "overall" ? a.overall : a.criteria.find((c) => c.key === m)?.band ?? null);
const maxOf = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.max(...v) : null;
};

export interface SpeakingStats {
  count: number;
  last: SpeakingAttempt | null;
  prev: SpeakingAttempt | null;
  /** Лучший итог (при равных — когда он был достигнут впервые). */
  best: SpeakingAttempt | null;
  /** Изменение итога к прошлой попытке. */
  delta: number | null;
  /** По критериям: последняя оценка, лучшая и изменение к прошлой попытке (null — не оценивалось). */
  criteria: { key: CriterionKey; name: string; last: number | null; best: number | null; delta: number | null }[];
}

export function speakingStats(raw: unknown): SpeakingStats {
  const list = cleanSpeaking(raw);
  const last = list.at(-1) ?? null;
  const prev = list.at(-2) ?? null;
  const best = list.reduce<SpeakingAttempt | null>((b, a) => (!b || a.overall > b.overall ? a : b), null);
  const diff = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null ? a - b : null);
  return {
    count: list.length,
    last,
    prev,
    best,
    delta: diff(last?.overall, prev?.overall),
    criteria: SPEAKING_KEYS.map((key) => ({
      key,
      name: SPEAKING_NAME[key],
      last: last ? valueOf(last, key) : null,
      best: maxOf(list.map((a) => valueOf(a, key))),
      delta: last && prev ? diff(valueOf(last, key), valueOf(prev, key)) : null,
    })),
  };
}

/** Точки графика по одному показателю: последние n попыток, где он оценён (произношение у ответов текстом — нет). */
export function speakingSeries(raw: unknown, metric: SpeakingMetric = "overall", n = 12): { id: string; at: string; v: number }[] {
  return cleanSpeaking(raw)
    .map((a) => ({ id: a.id, at: a.finishedAt, v: valueOf(a, metric) }))
    .filter((p): p is { id: string; at: string; v: number } => p.v != null)
    .slice(-n);
}

/** Новый результат против истории до него: прошлая попытка, прежний лучший и новый ли это рекорд. */
export function compareSpeaking(before: unknown, overall: number): { prev: number | null; best: number | null; record: boolean } {
  const list = cleanSpeaking(before);
  const best = maxOf(list.map((a) => a.overall));
  return { prev: list.at(-1)?.overall ?? null, best, record: best != null && overall > best };
}

/** Общая лента «Истории попыток»: моки и Speaking, свежие сверху. */
export type HistoryRow = { kind: "mock"; at: string; item: MockHistoryItem } | { kind: "speaking"; at: string; item: SpeakingAttempt };
export function mockTimeline(mocks: MockHistoryItem[] = [], speaking: unknown = []): HistoryRow[] {
  const rows: HistoryRow[] = [
    ...mocks.map((m): HistoryRow => ({ kind: "mock", at: m.finishedAt, item: m })),
    ...cleanSpeaking(speaking).map((s): HistoryRow => ({ kind: "speaking", at: s.finishedAt, item: s })),
  ];
  return rows.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}

/** Критерии одной строкой: «FC 6 · LR 6,5 · GRA 6 · P —». */
export function criteriaLine(a: SpeakingAttempt, fmt: (x: number) => string = (x) => String(x).replace(".", ","), sep = " · "): string {
  return a.criteria.map((c) => `${c.key.toUpperCase()} ${c.band == null ? "—" : fmt(c.band)}`).join(sep);
}
