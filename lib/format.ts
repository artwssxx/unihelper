// Числа в интерфейсе: русская запятая и «X из Y» — одинаково на всех страницах.

/** 6.5 → «6,5», 6 → «6»; digits — знаков после запятой (по умолчанию до одного). */
export function fmtNum(x: number | null | undefined, digits = 1): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const r = Math.round(x * 10 ** digits) / 10 ** digits;
  return String(r).replace(".", ",");
}

/** «3 из 10». */
export const fmtOf = (x: number, total: number) => `${x} из ${total}`;

/** Доля 0–1 → тон оценки: зелёный — хорошо, синий — нормально, оранжевый — подтянуть. Один порог для всех экранов. */
export type Tone = "green" | "primary" | "orange";
export function toneFor(share: number | null | undefined): Tone {
  if (share == null || !Number.isFinite(share)) return "primary";
  return share >= 0.7 ? "green" : share >= 0.45 ? "primary" : "orange";
}
/** Классы для тона: фон полоски, мягкая плашка, текст. */
export const TONE_CLASS: Record<Tone, { bar: string; soft: string; text: string }> = {
  green: { bar: "bg-green", soft: "bg-green-soft text-green", text: "text-green" },
  primary: { bar: "bg-primary", soft: "bg-primary-soft text-primary-ink", text: "text-primary-ink" },
  orange: { bar: "bg-orange", soft: "bg-orange-soft text-orange-ink-2", text: "text-orange-ink-2" },
};
