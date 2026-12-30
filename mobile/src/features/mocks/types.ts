import type { MockScope } from "@/lib/mocks/scope";
import type { DomainStat, Exam, MockResult, Passage, PublicQuestion, ReviewItem, Section } from "@/lib/mocks/types";

export type { DomainStat, Exam, MockResult, MockScope, Passage, PublicQuestion, ReviewItem, Section };

/** Секции, которые приложение проходит само (Writing и Speaking пока открываются сайтом). */
export type NativeSection = "math" | "rw" | "reading";

/** Ответ /api/mocks/start и следующий модуль из /api/mocks/submit — как у сайта (lib/mocks/client.ts). */
export interface AttemptPayload {
  token: string;
  attemptId: string;
  module: number;
  totalModules: number;
  durationSec: number;
  deadlineAt: number | null;
  serverNow: number;
  questions: PublicQuestion[];
  passages?: Passage[];
}

/** Ответ /api/mocks/check (лёгкий режим): верно ли и разбор — только после того, как ученик сам нажал «Проверить». */
export interface Check {
  correct: boolean;
  answer: string;
  accept?: string[];
  explanation: string;
  /** Как решать такие задания — для неверного ответа. */
  strategy?: string | null;
}

/** Идущая попытка: хранится на телефоне после каждого ответа — можно выйти и продолжить. */
export interface Active {
  v: 1;
  exam: Exam;
  section: NativeSection;
  scope: MockScope;
  att: AttemptPayload;
  receivedAt: number;
  answers: Record<string, string>;
  times: Record<string, number>;
  flags: string[];
  /** Зачёркнутые варианты (подсказка самому себе, как в Bluebook). На сервер не уходят. */
  crossed: Record<string, string[]>;
  checks: Record<string, Check>;
  hints: Record<string, string>;
  cur: number;
  /** Мягкий таймер лёгкого режима: сколько секунд осталось. */
  remaining: number;
  /** Хард-режим (нет — лёгкий): таймер по сроку сервера, без паузы и подсказок, выход из приложения прерывает. */
  mode?: "light" | "hard";
}

/** Строка истории в аккаунте (store.mocks у сайта, lib/clientStore.ts → MockHistoryItem). */
export interface MockHistoryItem {
  attemptId: string;
  exam: "sat" | "ielts";
  section: "math" | "rw" | "reading" | "writing" | "listening";
  mode: "light" | "hard";
  status: "completed" | "interrupted";
  finishedAt: string;
  scoreLow?: number;
  scoreHigh?: number;
  band?: number;
  weakDomains?: string[];
  part?: string;
  raw?: { correct: number; total: number };
  level?: number;
  /** Секция полного мока (сайт, lib/mocks/fullMock.ts). */
  fullId?: string;
}

/** Результат с разбором — хранится на телефоне (у сайта — в браузере). */
export interface StoredResult {
  kind: "test";
  result: MockResult;
  finishedAt: string;
}

/** Попытка Speaking в аккаунте — только баллы (lib/speakingHistory.ts). */
export interface SpeakingRow {
  id: string;
  finishedAt: string;
  overall: number;
  low: number;
  high: number;
  typed: boolean;
  topic: string;
}
