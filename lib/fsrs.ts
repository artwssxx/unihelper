// FSRS-4.5: расписание повторения ошибок. Перенесено из IHT LMS (ihsp-backend: lms/domain/engagement/fsrs.py),
// с разрешения автора. Оценки: 1 «снова», 2 «трудно», 3 «хорошо», 4 «легко». Верный ответ при повторении — «хорошо»,
// ошибка — «снова». Интервалы рассчитаны на 90% вероятности вспомнить; ошибка возвращается через 10 минут.

const W = [0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0234, 1.616, 0.1544, 1.0824, 1.9813, 0.0953, 0.2975, 2.2042, 0.2407, 2.9466];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const RETENTION = 0.9;
const MAX_INTERVAL_DAYS = 365;
const RELEARN_MS = 10 * 60_000;
const DAY = 86_400_000;
export const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;
export type Rating = 1 | 2 | 3 | 4;

export interface FsrsState { stability: number; difficulty: number; dueAt: string; lastReviewAt: string | null; reps: number; lapses: number }

const clampD = (d: number) => Math.min(Math.max(d, 1), 10);
const initialStability = (r: Rating) => Math.max(W[r - 1], 0.1);
const initialDifficulty = (r: Rating) => clampD(W[4] - W[5] * (r - 3));

/** Вероятность вспомнить через elapsedDays. */
export const retrievability = (elapsedDays: number, stability: number) => (1 + (FACTOR * elapsedDays) / stability) ** DECAY;

/** Интервал в целых днях до целевой вероятности 90%. */
export function intervalDays(stability: number): number {
  const days = (stability / FACTOR) * (RETENTION ** (1 / DECAY) - 1);
  return Math.min(Math.max(Math.round(days), 1), MAX_INTERVAL_DAYS);
}

/** Вопрос, только что решённый с ошибкой в тесте: повторить сейчас. */
export const newItem = (now: Date): FsrsState => ({ stability: initialStability(AGAIN), difficulty: initialDifficulty(AGAIN), dueAt: now.toISOString(), lastReviewAt: null, reps: 0, lapses: 0 });

const nextDifficulty = (d: number, r: Rating) => clampD(W[7] * initialDifficulty(EASY) + (1 - W[7]) * (d - W[6] * (r - 3)));
const recallStability = (d: number, s: number, r: number, rating: Rating) =>
  s * (1 + Math.exp(W[8]) * (11 - d) * s ** -W[9] * (Math.exp((1 - r) * W[10]) - 1) * (rating === HARD ? W[15] : 1) * (rating === EASY ? W[16] : 1));
const forgetStability = (d: number, s: number, r: number) => Math.min(W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp((1 - r) * W[14]), s);

/** Применить оценку и вернуть новое состояние с датой следующего повторения. */
export function review(state: FsrsState, rating: Rating, now: Date): FsrsState {
  let stability: number, difficulty: number;
  if (!state.lastReviewAt) {
    stability = initialStability(rating);
    difficulty = initialDifficulty(rating);
  } else {
    const elapsed = Math.max((now.getTime() - Date.parse(state.lastReviewAt)) / DAY, 0);
    const r = retrievability(elapsed, state.stability);
    difficulty = nextDifficulty(state.difficulty, rating);
    stability = rating === AGAIN ? forgetStability(state.difficulty, state.stability, r) : recallStability(state.difficulty, state.stability, r, rating);
  }
  stability = Math.max(stability, 0.1);
  const due = rating === AGAIN ? now.getTime() + RELEARN_MS : now.getTime() + intervalDays(stability) * DAY;
  return { stability, difficulty, dueAt: new Date(due).toISOString(), lastReviewAt: now.toISOString(), reps: state.reps + 1, lapses: state.lapses + (rating === AGAIN && state.reps > 0 ? 1 : 0) };
}

/** Вероятность вспомнить через aheadDays от now (0–1); ни разу не повторённое — 0. */
export function recallNow(s: FsrsState, now: Date, aheadDays = 0): number {
  if (!s.lastReviewAt) return 0;
  return retrievability(Math.max((now.getTime() - Date.parse(s.lastReviewAt)) / DAY, 0) + aheadDays, s.stability);
}
