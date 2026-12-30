// История симулятора интервью: только баллы (без записей, расшифровок и текста ответов). Чистые функции с тестами:
// запись попытки из результата, очистка старых и чужих записей (слияние устройств), последний и лучший результат,
// ряд для графика. Это тренировка: в силу профиля и требования вузов не идёт.

import { CRITERIA, type CriterionKey, type InterviewResult } from "./interview";
import { INTERVIEW_KINDS, INTERVIEW_LANGS, type InterviewKind, type InterviewLang } from "./interviewBank";

export interface InterviewAttempt {
  id: string;
  finishedAt: string;
  kind: InterviewKind;
  lang: InterviewLang;
  /** Средний балл критериев 1–5 (до десятых). */
  overall: number;
  criteria: { key: CriterionKey; score: number | null }[];
  source: "ai" | "rules";
  typed: boolean;
  /** Вопросов (с уточняющими) и слов в ответах. */
  questions: number;
  words: number;
}

/** Сколько попыток храним (в браузере и в аккаунте). */
export const INTERVIEW_KEEP = 50;
export const INTERVIEW_KEYS = CRITERIA.map((c) => c.key);
export const INTERVIEW_SHORT: Record<CriterionKey, string> = { clarity: "Структура", evidence: "Примеры", motivation: "Мотивация", knowledge: "Знание", language: "Английский" };

const score = (x: unknown, lo = 1): number | null => {
  const v = typeof x === "string" && x.trim() ? Number(x.replace(",", ".")) : x;
  return typeof v === "number" && Number.isFinite(v) && v >= lo && v <= 5 ? Math.round(v * 10) / 10 : null;
};
const int = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0);

/** Запись в историю из результата: только баллы, тип и язык — без вопросов и ответов. */
export function interviewAttemptFrom(r: Pick<InterviewResult, "overall" | "criteria" | "source" | "metrics">, kind: InterviewKind, lang: InterviewLang, id: string, at: Date = new Date()): InterviewAttempt {
  return cleanInterview([{
    id, finishedAt: at.toISOString(), kind, lang, overall: r.overall, criteria: r.criteria.map((c) => ({ key: c.key, score: c.score })),
    source: r.source, typed: r.metrics.spoken === 0, questions: r.metrics.answers, words: r.metrics.words,
  }])[0];
}

/**
 * Очистка истории: известные поля (лишнее — например, расшифровки — отбрасываем), баллы 1–5, критерии — все по
 * порядку (нет данных — null), без дублей по id, по времени, не больше INTERVIEW_KEEP последних.
 */
export function cleanInterview(raw: unknown): InterviewAttempt[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, InterviewAttempt>();
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const overall = score(o.overall);
    const t = typeof o.finishedAt === "string" ? Date.parse(o.finishedAt) : NaN;
    if (overall == null || !Number.isFinite(t)) continue;
    const id = typeof o.id === "string" && o.id.trim() ? o.id.slice(0, 60) : `iv${t.toString(36)}`;
    const crit = Array.isArray(o.criteria) ? (o.criteria as { key?: unknown; score?: unknown }[]).filter((c) => c && typeof c === "object") : [];
    byId.set(id, {
      id,
      finishedAt: o.finishedAt as string,
      kind: INTERVIEW_KINDS.includes(o.kind as InterviewKind) ? (o.kind as InterviewKind) : "uni",
      lang: INTERVIEW_LANGS.includes(o.lang as InterviewLang) ? (o.lang as InterviewLang) : "en",
      overall,
      criteria: INTERVIEW_KEYS.map((key) => ({ key, score: score(crit.find((c) => c.key === key)?.score) })),
      source: o.source === "ai" ? "ai" : "rules",
      typed: o.typed === true,
      questions: int(o.questions),
      words: int(o.words),
    });
  }
  return [...byId.values()].sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt)).slice(-INTERVIEW_KEEP);
}

export interface InterviewStats {
  count: number;
  last: InterviewAttempt | null;
  prev: InterviewAttempt | null;
  best: InterviewAttempt | null;
  delta: number | null;
  criteria: { key: CriterionKey; name: string; last: number | null; best: number | null; delta: number | null }[];
}

const valueOf = (a: InterviewAttempt, k: CriterionKey) => a.criteria.find((c) => c.key === k)?.score ?? null;
const round = (x: number) => Math.round(x * 10) / 10;

export function interviewStats(raw: unknown): InterviewStats {
  const list = cleanInterview(raw);
  const last = list.at(-1) ?? null;
  const prev = list.at(-2) ?? null;
  const best = list.reduce<InterviewAttempt | null>((b, a) => (!b || a.overall > b.overall ? a : b), null);
  const diff = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null ? round(a - b) : null);
  return {
    count: list.length, last, prev, best, delta: diff(last?.overall, prev?.overall),
    criteria: CRITERIA.map((c) => {
      const vs = list.map((a) => valueOf(a, c.key)).filter((v): v is number => v != null);
      return { key: c.key, name: c.name, last: last ? valueOf(last, c.key) : null, best: vs.length ? Math.max(...vs) : null, delta: last && prev ? diff(valueOf(last, c.key), valueOf(prev, c.key)) : null };
    }),
  };
}

/** Точки графика итога: последние n попыток. */
export function interviewSeries(raw: unknown, n = 12): { id: string; at: string; v: number }[] {
  return cleanInterview(raw).map((a) => ({ id: a.id, at: a.finishedAt, v: a.overall })).slice(-n);
}

/** Новый результат против истории до него: прошлая попытка, прежний лучший и рекорд ли это. */
export function compareInterview(before: unknown, overall: number): { prev: number | null; best: number | null; record: boolean } {
  const list = cleanInterview(before);
  const best = list.length ? Math.max(...list.map((a) => a.overall)) : null;
  return { prev: list.at(-1)?.overall ?? null, best, record: best != null && overall > best };
}
