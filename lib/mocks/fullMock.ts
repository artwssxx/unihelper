// Итоги нескольких секций: Overall IELTS по официальному правилу округления и сумма SAT.

/**
 * Overall IELTS — среднее band секций, округлённое до половины балла: .25 → вверх до .5, .75 → вверх до целого
 * (ielts.org, «IELTS scoring in detail»: 6.25 → 6.5, 3.875 → 4.0, 6.125 → 6.0). Пустой список — null.
 */
export function ieltsOverall(bands: (number | null | undefined)[]): number | null {
  const xs = bands.filter((b): b is number => typeof b === "number" && Number.isFinite(b));
  if (!xs.length) return null;
  const avg = xs.reduce((s, b) => s + b, 0) / xs.length;
  return Math.floor(avg * 2 + 0.5 + 1e-9) / 2;
}
