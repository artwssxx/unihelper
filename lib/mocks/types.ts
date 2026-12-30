// Типы движка моков (SAT и IELTS).

export type Exam = "sat" | "ielts";
export type Section = "math" | "rw" | "reading" | "writing" | "listening";
export type Mode = "light" | "hard";
export type Difficulty = 1 | 2 | 3;
export type AnswerType = "mcq" | "spr" | "text";

/** Правила вписанного ответа IELTS из инструкции группы (ставит код — lib/mocks/ieltsAnswer). */
export interface AnswerRules {
  /** Лимит слов («NO MORE THAN TWO WORDS» → 2); через дефис — одно слово. */
  maxWords?: number;
  /** «… AND/OR A NUMBER»: сверх лимита слов можно одно число. */
  number?: boolean;
  /** Short-answer questions: число можно писать цифрами или словами. */
  numbersAsWords?: boolean;
}

export interface Question {
  id: string;
  exam: Exam;
  section: Section;
  domain: string;
  skill: string;
  difficulty: Difficulty;
  stem: string;
  /** Короткий текст к вопросу (SAT RW). */
  passage?: string;
  /** Длинный текст, общий для нескольких вопросов (IELTS Reading), или часть записи (IELTS Listening). */
  passageId?: string;
  /** Подзаголовок группы вопросов (IELTS: инструкция к блоку). */
  group?: string;
  choices?: string[];
  answerType: AnswerType;
  /** mcq: буква A–D; spr: число; text: слово/фраза. */
  answer: string;
  /** Другие допустимые варианты ответа (text). */
  accept?: string[];
  /** IELTS: правила ответа из инструкции группы (у всех вопросов блока, не только у первого). */
  rules?: AnswerRules;
  explanation: string;
  hint?: string;
  source: "code" | "human" | "ai";
  verified: boolean;
}

/** То, что уходит на клиент до завершения модуля: без ответа и разбора. */
export type PublicQuestion = Omit<Question, "answer" | "accept" | "explanation" | "hint" | "verified" | "source">;

export interface Passage {
  id: string;
  title: string;
  text: string;
}

export interface ReviewItem {
  id: string;
  domain: string;
  skill: string;
  difficulty: Difficulty;
  stem: string;
  passage?: string;
  choices?: string[];
  answer: string;
  given: string | null;
  correct: boolean;
  explanation: string;
  /** Как решать такие задания (для неверных ответов) — стратегия по типу, lib/mocks/hints. */
  strategy?: string;
  /** IELTS: почему вписанный ответ не засчитан по правилам (лимит слов, два ответа вместо одного). */
  note?: string;
  timeSec: number;
  module: number;
}

export interface DomainStat {
  domain: string;
  correct: number;
  total: number;
}

export interface MockResult {
  attemptId: string;
  exam: Exam;
  section: Section;
  mode: Mode;
  raw: { correct: number; total: number };
  /** SAT: секция 200–800 диапазоном. */
  scoreLow?: number;
  scoreHigh?: number;
  module2Path?: "easy" | "hard";
  /** IELTS Reading и Listening: примерный band. */
  band?: number;
  /** IELTS Listening: текст записи по частям — только после сдачи (до неё на клиент не уходит). */
  transcripts?: import("./listening").ListeningTranscript[];
  domains: DomainStat[];
  weakDomains: string[];
  avgTimeSec: number;
  review: ReviewItem[];
  tips: string[];
  /** Часть мока: результат — только «верно X из Y» по темам, без балла секции и band. */
  scope?: import("./scope").MockScope;
  /** Часть мока: уровень 1–9 по этой части (ориентир, не балл экзамена). */
  level?: number;
}
