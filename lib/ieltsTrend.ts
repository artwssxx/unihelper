// Динамика IELTS на одной шкале: официальные результаты и «со слов» (Overall из store.scores) и моки UniHelper —
// Listening, Reading и Writing (band из store.mocks), Speaking (итог из store.speaking). Чистая логика графика — та же,
// что у сайта в components/IeltsTrend.tsx; её берёт и приложение. Всё, кроме официального, — примерная оценка.

import type { ScoreRecord } from "./scores";
import { cleanSpeaking } from "./speakingHistory";

export type TrendKind = "official" | "self" | "listening" | "reading" | "writing" | "speaking";
export type TrendSeries = "official" | "listening" | "reading" | "writing" | "speaking";
export interface TrendPoint { t: number; v: number; kind: TrendKind }
/** Строка истории моков — только нужные поля (store.mocks). */
export interface TrendMock { exam: string; section: string; status: string; finishedAt: string; band?: number | null }

export const TREND_SERIES: TrendSeries[] = ["official", "listening", "reading", "writing", "speaking"];
export const TREND_NAME: Record<TrendSeries, string> = {
  official: "Официальный / со слов (Overall)", listening: "Мок Listening", reading: "Мок Reading", writing: "Мок Writing", speaking: "Мок Speaking",
};
export const TREND_KIND_NAME: Record<TrendKind, string> = { official: "официальный", self: "со слов", listening: "мок Listening", reading: "мок Reading", writing: "мок Writing", speaking: "мок Speaking" };
/** Подпись под последним баллом — целыми фразами, чтобы словарь находил перевод. */
export const TREND_LAST_NOTE: Record<TrendKind, string> = {
  official: "Последний результат — официальный.",
  self: "Последний результат — со слов, без отчёта.",
  listening: "Последний результат — мок Listening: примерная оценка, не официальный балл.",
  reading: "Последний результат — мок Reading: примерная оценка, не официальный балл.",
  writing: "Последний результат — мок Writing: примерная оценка, не официальный балл.",
  speaking: "Последний результат — мок Speaking: примерная оценка, не официальный балл.",
};

const time = (s: string) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
};

/** Ряды графика: по 8 последних точек в каждом, по времени. */
export function ieltsSeries(mocks: TrendMock[] = [], scores: Pick<ScoreRecord, "exam" | "date" | "kind" | "ielts">[] = [], speaking: unknown = []): Record<TrendSeries, TrendPoint[]> {
  const pts = (xs: (TrendPoint | null)[]) => xs.filter((p): p is TrendPoint => p !== null).sort((a, b) => a.t - b.t).slice(-8);
  const mock = (section: "listening" | "reading" | "writing") =>
    pts(mocks.map((m) => {
      const t = time(m.finishedAt);
      return m.exam === "ielts" && m.section === section && m.status === "completed" && typeof m.band === "number" && t !== null ? { t, v: m.band, kind: section } : null;
    }));
  return {
    official: pts(scores.map((s) => {
      const t = time(s.date);
      return s.exam === "ielts" && typeof s.ielts?.overall === "number" && t !== null ? { t, v: s.ielts.overall, kind: s.kind === "official" ? "official" : "self" } : null;
    })),
    listening: mock("listening"),
    reading: mock("reading"),
    writing: mock("writing"),
    speaking: pts(cleanSpeaking(speaking).map((a) => ({ t: Date.parse(a.finishedAt), v: a.overall, kind: "speaking" as const }))),
  };
}

/** Главный балл над графиком: последний официальный, а если его нет — самый свежий мок. */
export function ieltsLast(s: Record<TrendSeries, TrendPoint[]>): TrendPoint | null {
  const official = s.official.at(-1);
  if (official) return official;
  return [...s.listening, ...s.reading, ...s.writing, ...s.speaking].sort((a, b) => a.t - b.t).at(-1) ?? null;
}

/** Шкала band: от 4 (или ниже, если есть точки ниже) до 9. */
export function ieltsScale(s: Record<TrendSeries, TrendPoint[]>): { lo: number; hi: number } {
  const all = TREND_SERIES.flatMap((k) => s[k]);
  return { lo: all.length ? Math.min(4, Math.floor(Math.min(...all.map((p) => p.v)))) : 4, hi: 9 };
}
