// Контекст примерного балла SAT: процентиль по официальной таблице College Board и пороги готовности.
// Только опорные точки из таблицы (между ними число не придумываем — показываем «между»). Чистые функции, общие
// для сайта и приложения, без зависимостей.
//
// Процентили User Group (реальные сдававшие, выпуски последних трёх лет) — факт sat-percentiles-total,
// research.collegeboard.org/reports/sat-suite/understanding-scores/sat. Процентиль — доля сдававших с баллом
// не выше. Это не шанс поступления.
// Пороги College and Career Readiness: 480 Reading and Writing, 530 Math — факт sat-benchmarks.

export type SatScale = "total" | "rw" | "math";

export const SAT_PERCENTILES: Record<SatScale, readonly (readonly [number, number])[]> = {
  total: [[1000, 47], [1100, 62], [1200, 75], [1300, 85], [1400, 93], [1500, 97]],
  rw: [[500, 43], [600, 72], [700, 92]],
  math: [[500, 50], [600, 75], [700, 91]],
};

export const SAT_BENCHMARKS = { rw: 480, math: 530 } as const;

export const PERCENTILE_NOTE = "процентиль среди сдававших SAT, не шанс поступления";
export const PERCENTILE_SOURCE = "Таблица College Board (User Group — сдававшие SAT за последние три выпуска)";

export type Percentile =
  | { kind: "exact"; score: number; pct: number }
  | { kind: "between"; low: { score: number; pct: number }; high: { score: number; pct: number } }
  | { kind: "below"; score: number; pct: number }
  | { kind: "above"; score: number; pct: number };

/** Процентиль балла по опорным точкам официальной таблицы. */
export function satPercentile(score: number, scale: SatScale): Percentile {
  const pts = SAT_PERCENTILES[scale];
  const hit = pts.find(([s]) => s === score);
  if (hit) return { kind: "exact", score: hit[0], pct: hit[1] };
  if (score < pts[0][0]) return { kind: "below", score: pts[0][0], pct: pts[0][1] };
  const last = pts[pts.length - 1];
  if (score > last[0]) return { kind: "above", score: last[0], pct: last[1] };
  const i = pts.findIndex(([s]) => s > score);
  return { kind: "between", low: { score: pts[i - 1][0], pct: pts[i - 1][1] }, high: { score: pts[i][0], pct: pts[i][1] } };
}

/** Середина диапазона балла, с шагом 10 — как сам балл SAT. */
export const rangeMid = (low: number, high: number) => Math.round((low + high) / 20) * 10;

/** Короткое значение процентиля: «72», «43–72», «ниже 43», «выше 92». */
export function percentileValue(p: Percentile): string {
  if (p.kind === "exact") return String(p.pct);
  if (p.kind === "between") return `${p.low.pct}–${p.high.pct}`;
  return p.kind === "below" ? `ниже ${p.pct}` : `выше ${p.pct}`;
}

/** Для крупной цифры на экране: «≈ 72», «≈ 43–72», «ниже 43», «выше 92». */
export const percentileLabel = (p: Percentile) => (p.kind === "exact" || p.kind === "between" ? `≈ ${percentileValue(p)}` : percentileValue(p));

/** Пояснение: с какими точками таблицы сравнили середину диапазона. */
export function percentileDetail(p: Percentile, mid: number): string {
  if (p.kind === "exact") return `Середина диапазона — ${mid}: по таблице это ${p.pct}-й процентиль.`;
  if (p.kind === "between") return `Середина диапазона — ${mid}: между ${p.low.score} (${p.low.pct}-й процентиль) и ${p.high.score} (${p.high.pct}-й) по таблице.`;
  return p.kind === "below"
    ? `Середина диапазона — ${mid}: ниже первой точки таблицы (${p.score} — ${p.pct}-й процентиль).`
    : `Середина диапазона — ${mid}: выше последней точки таблицы (${p.score} — ${p.pct}-й процентиль).`;
}

/** Все точки таблицы одной строкой: «500 — 43 · 600 — 72 · 700 — 92». */
export const percentileTable = (scale: SatScale) => SAT_PERCENTILES[scale].map(([s, p]) => `${s} — ${p}`).join(" · ");

export type BenchmarkStatus = "above" | "near" | "below";

/** Где диапазон балла секции относительно порога готовности: весь выше, весь ниже или порог внутри диапазона. */
export function benchmarkStatus(low: number, high: number, section: "rw" | "math"): { benchmark: number; status: BenchmarkStatus; text: string } {
  const benchmark = SAT_BENCHMARKS[section];
  const name = section === "rw" ? "Reading and Writing" : "Math";
  if (low >= benchmark) return { benchmark, status: "above", text: `Выше порога готовности College Board (${benchmark} по ${name}).` };
  if (high < benchmark) return { benchmark, status: "below", text: `Ниже порога готовности College Board (${benchmark} по ${name}).` };
  return { benchmark, status: "near", text: `Около порога готовности College Board (${benchmark} по ${name}): он внутри твоего диапазона.` };
}

/** Всё для экрана результата секции SAT: процентиль середины диапазона и порог. */
export function satScoreContext(low: number, high: number, section: "rw" | "math") {
  const mid = rangeMid(low, high);
  const p = satPercentile(mid, section);
  return {
    mid,
    percentile: p,
    value: percentileValue(p),
    label: percentileLabel(p),
    detail: percentileDetail(p, mid),
    table: percentileTable(section),
    benchmark: benchmarkStatus(low, high, section),
  };
}
