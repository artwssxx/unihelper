// Логика экрана прохождения мока без React: счётчики для проверки модуля, пороги таймера, клавиши,
// зачёркивание вариантов (как «Answer Eliminator» на компьютерном SAT). Чистые функции — с тестами.

export const LETTERS = "ABCDEFGH";

export interface QState {
  index: number;
  id: string;
  answered: boolean;
  flagged: boolean;
}

/** Состояние вопросов модуля для сетки и страницы проверки. */
export function moduleStats(qids: string[], answers: Record<string, string>, flags: string[]) {
  const list: QState[] = qids.map((id, index) => ({ index, id, answered: (answers[id] ?? "").trim() !== "", flagged: flags.includes(id) }));
  const answered = list.filter((q) => q.answered).length;
  return {
    list,
    total: list.length,
    answered,
    unanswered: list.length - answered,
    flagged: list.filter((q) => q.flagged).length,
    /** Первый вопрос без ответа (или с флажком, если все отвечены) — куда вести «К пропущенным». */
    firstOpen: list.find((q) => !q.answered)?.index ?? list.find((q) => q.flagged)?.index ?? null,
  };
}

export type TimerTone = "calm" | "warn" | "critical";
/** 5 минут — предупреждение, последняя минута — срочно. */
export function timerTone(remainingSec: number): TimerTone {
  if (remainingSec <= 60) return "critical";
  if (remainingSec <= 300) return "warn";
  return "calm";
}

/** Моменты, когда стоит показать одно всплывающее напоминание о времени (секунды до конца). */
export const TIME_ALERTS = [300, 60] as const;
/** Какое напоминание пора показать: пересекли порог с прошлого тика. */
export function crossedAlert(prevSec: number, nowSec: number): (typeof TIME_ALERTS)[number] | null {
  for (const t of TIME_ALERTS) if (prevSec > t && nowSec <= t) return t;
  return null;
}

export type KeyAction =
  | { type: "answer"; letter: string }
  | { type: "next" }
  | { type: "prev" }
  | { type: "flag" }
  | { type: "strike" };

/** Клавиши на компьютере: A–D (или 1–4) — ответ, ← → — вопросы, F — флажок, X — режим зачёркивания.
 *  В поле ввода и с Ctrl/Alt/Cmd ничего не перехватываем. */
export function keyAction(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; inField?: boolean }, choices: number): KeyAction | null {
  if (e.inField || e.ctrlKey || e.metaKey || e.altKey) return null;
  const k = e.key;
  if (k === "ArrowRight") return { type: "next" };
  if (k === "ArrowLeft") return { type: "prev" };
  const up = k.length === 1 ? k.toUpperCase() : "";
  if (up === "F" || up === "А" /* русская раскладка: F → А */) return { type: "flag" };
  if (up === "X" || up === "Ч") return { type: "strike" };
  if (!choices) return null;
  const byDigit = /^[1-8]$/.test(k) ? Number(k) - 1 : -1;
  const ru = "ФИСВУАПР"; // A B C D … на русской раскладке
  const byLetter = up ? Math.max(LETTERS.indexOf(up), ru.indexOf(up)) : -1;
  const i = byDigit >= 0 ? byDigit : byLetter;
  return i >= 0 && i < choices ? { type: "answer", letter: LETTERS[i] } : null;
}

/** Зачеркнуть/вернуть вариант. Зачёркнутый выбранный ответ снимается (как на SAT). */
export function toggleStrike(struck: string[], letter: string, given: string): { struck: string[]; given: string } {
  if (struck.includes(letter)) return { struck: struck.filter((l) => l !== letter), given };
  return { struck: [...struck, letter].sort(), given: given === letter ? "" : given };
}

/** Выбор варианта снимает с него зачёркивание. */
export function pickAnswer(struck: string[], letter: string): string[] {
  return struck.filter((l) => l !== letter);
}

/** Writing: что напомнить перед сдачей (задания ниже минимума слов). */
export function writingShortfall(counts: Record<string, number>, mins: Record<string, number>, only?: string): { task: string; words: number; min: number }[] {
  return Object.keys(mins)
    .filter((t) => !only || t === only)
    .filter((t) => (counts[t] ?? 0) < mins[t])
    .map((t) => ({ task: t, words: counts[t] ?? 0, min: mins[t] }));
}

export const wordCount = (s: string) => (s.trim().match(/\S+/g) ?? []).length;
