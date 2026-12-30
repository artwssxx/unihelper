import type { MockScope } from "@/lib/mocks/scope";

// IELTS Writing в приложении — те же данные, что у сайта (lib/mocks/client.ts: AttemptPayload.writing, WritingResult).

export type TaskKey = "task1" | "task2";

export interface WritingChart { unit: string; series: string[]; categories: { label: string; values: number[] }[] }
export interface WritingTask { title: string; minutes: number; minWords: number; prompt: string; chart?: WritingChart }

/** Ответ /api/mocks/start для section=writing: токен попытки, задания и ID заданий (в «уже видел»). */
export interface WritingAttempt {
  token: string;
  attemptId: string;
  durationSec: number;
  writing: { task1: WritingTask; task2: WritingTask };
  taskIds: string[];
}

/** Идущая попытка: тексты сохраняются на телефоне после каждого изменения — можно выйти и продолжить. */
export interface WritingActive {
  v: 1;
  scope: MockScope;
  att: WritingAttempt;
  essays: Record<TaskKey, string>;
  /** Мягкий таймер: сколько секунд осталось. */
  remaining: number;
  tab: TaskKey;
  /** Секция полного IELTS (lib/mocks/fullMock.ts): ID полного мока. */
  full?: string;
}

export interface WritingCriterion { name: string; band: number; quotes: string[]; comment: string }
/** rules — официальные правила IELTS, которые применил код (потолки и пометки), lib/writingRules. */
export interface TaskEval { criteria: WritingCriterion[]; overallLow: number; overallHigh: number; tips: string[]; rules?: string[] }

/** Ответ /api/mocks/writing — как WritingResult у сайта. */
export interface WritingResult {
  attemptId: string;
  /** Свои слова — без фрагментов, переписанных из задания (они не засчитываются). */
  counts: Record<TaskKey, number>;
  /** Сколько слов переписано из задания. */
  copied?: Record<TaskKey, number>;
  minWords: Record<TaskKey, number>;
  ai: boolean;
  /** Оценка ИИ закрыта тарифом (Free без открытия за UniCoins). */
  pro?: boolean;
  /** Дневной лимит ИИ-проверок исчерпан. */
  limit?: boolean;
  error?: string;
  task1?: TaskEval | null;
  task2?: TaskEval | null;
}

/** Результат с текстами — только на этом телефоне (у сайта — в браузере). Токен — чтобы проверить ИИ позже. */
export interface StoredWriting {
  v: 1;
  result: WritingResult;
  texts: Record<TaskKey, string>;
  tasks: { task1: WritingTask; task2: WritingTask };
  scope: MockScope;
  token: string;
  taskIds: string[];
  finishedAt: string;
  /** Секция полного IELTS: ID полного мока (история попытки сохраняет его и после повторной проверки). */
  full?: string;
}
