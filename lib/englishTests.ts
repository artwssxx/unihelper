// Английский кроме IELTS: TOEFL iBT (с 21.01.2026 — шкала 1–6, раньше 0–120) и Duolingo English Test (10–160).
// Перевод в «IELTS-эквивалент» — только по официальным таблицам владельцев тестов (ets.org, englishtest.duolingo.com;
// факты toefl-old-new-conversion, toefl-ielts-comparison, det-ielts-toefl-concordance в data/knowledge/tests.json).
// IELTS сам предупреждает, что такие таблицы — ориентир (ielts-concordance-caution), поэтому эквивалент всегда
// подписан источником, а принимает ли вуз TOEFL/DET — отдельный вопрос «уточнить».

/** TOEFL по старой шкале 0–120 → новая 1–6 (ETS: 114+ → 6, 107+ → 5,5, 95+ → 5, 86+ → 4,5, 72+ → 4, 58+ → 3,5, 44+ → 3). */
export function toeflNewScale(score: number | null | undefined): number | null {
  if (score == null || !Number.isFinite(score)) return null;
  if (score >= 1 && score <= 6) return Math.round(score * 2) / 2;
  if (score < 30 || score > 120) return null;
  const T: [number, number][] = [[114, 6], [107, 5.5], [95, 5], [86, 4.5], [72, 4], [58, 3.5], [44, 3]];
  return T.find(([min]) => score >= min)?.[1] ?? null; // ниже 44 таблица ETS ничего не даёт
}

/** TOEFL 1–6 → IELTS по таблице ETS (общий балл). 3,0 в таблице нет — берём нижнюю соседнюю точку (2,5 → 5). */
export function ieltsFromToefl(newScale: number | null): number | null {
  if (newScale == null) return null;
  const T: [number, number][] = [[6, 8], [5.5, 7.5], [5, 7], [4.5, 6.5], [4, 6], [3.5, 5.5], [2.5, 5], [2, 4.5], [1.5, 4]];
  return T.find(([min]) => newScale >= min)?.[1] ?? null;
}

/** DET 10–160 → IELTS по таблице Duolingo (2026). Ниже 60 — 0–4, эквивалент не даём. */
export function ieltsFromDet(det: number | null | undefined): number | null {
  if (det == null || !Number.isFinite(det) || det < 60 || det > 160) return null;
  const T: [number, number][] = [[160, 8.5], [150, 8], [140, 7.5], [130, 7], [120, 6.5], [105, 6], [95, 5.5], [80, 5], [65, 4.5], [60, 4]];
  return T.find(([min]) => det >= min)?.[1] ?? null;
}

/** CEFR по официальным шкалам владельцев тестов (ielts.org, ets.org, Duolingo). */
export function cefrOf(test: "ielts" | "toefl" | "det", score: number): string | null {
  if (test === "ielts") return score >= 8.5 ? "C2" : score >= 7 ? "C1" : score >= 5.5 ? "B2" : score >= 4 ? "B1" : null;
  if (test === "toefl") {
    const s = toeflNewScale(score);
    return s == null ? null : s >= 6 ? "C2" : s >= 5 ? "C1" : s >= 4 ? "B2" : s >= 3 ? "B1" : s >= 2 ? "A2" : "A1";
  }
  return score >= 155 ? "C2" : score >= 130 ? "C1" : score >= 100 ? "B2" : score >= 60 ? "B1" : "A1–A2";
}

export interface EnglishLevel {
  /** IELTS или его эквивалент по официальной таблице. */
  ielts: number;
  via: "ielts" | "toefl" | "det";
  /** Подпись: «TOEFL 4,5 ≈ IELTS 6,5 по таблице ETS». */
  label: string;
}

const num = (x: number) => String(x).replace(".", ",");

/** Английский ученика: официальный IELTS, иначе лучший из эквивалентов TOEFL/DET. */
export function englishLevel(p: { ielts?: number | null; toefl?: number | null; det?: number | null }): EnglishLevel | null {
  if (p.ielts != null) return { ielts: p.ielts, via: "ielts", label: `IELTS ${num(p.ielts)}` };
  const t = toeflNewScale(p.toefl);
  const fromT = ieltsFromToefl(t);
  const fromD = ieltsFromDet(p.det);
  if (fromT == null && fromD == null) return null;
  if (fromT != null && (fromD == null || fromT >= fromD)) return { ielts: fromT, via: "toefl", label: `TOEFL ${num(t!)} ≈ IELTS ${num(fromT)} по таблице ETS` };
  return { ielts: fromD!, via: "det", label: `Duolingo ${p.det} ≈ IELTS ${num(fromD!)} по таблице Duolingo` };
}
