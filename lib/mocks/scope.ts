// Часть мока вместо полного: один модуль SAT, тема (домен SAT или тип вопросов IELTS), один пассаж IELTS Reading,
// одна часть записи IELTS Listening или одно задание Writing. Только лёгкий режим. Результат — «верно X из Y» по темам, без пересчёта в балл секции
// или band: часть экзамена не говорит о полном балле, поэтому в силу профиля и графики она не идёт.

import type { Exam, Section } from "./types";

export type MockScope =
  | { kind: "full" }
  | { kind: "module" }
  | { kind: "topic"; topic: string }
  | { kind: "passage"; n: 1 | 2 | 3 }
  | { kind: "task"; n: 1 | 2 }
  /** IELTS Listening: одна часть записи (Part 1–4) и её 10 вопросов. */
  | { kind: "lpart"; n: 1 | 2 | 3 | 4 };

export const TOPICS: Partial<Record<Section, string[]>> = {
  math: ["Algebra", "Advanced Math", "Problem-Solving and Data Analysis", "Geometry and Trigonometry"],
  rw: ["Craft and Structure", "Information and Ideas", "Standard English Conventions", "Expression of Ideas"],
  reading: ["True/False/Not Given", "Multiple choice", "Sentence completion", "Matching headings", "Yes/No/Not Given"],
};

/** Сколько вопросов в практике по теме. */
export const TOPIC_QUESTIONS = 10;

export const isPartial = (s: MockScope | undefined | null) => Boolean(s && s.kind !== "full");

/** Часть мока из параметров адреса (?part=module | topic&topic=… | passage&n=2 | task&n=1); неверное → полный мок. */
export function parseScope(exam: Exam, section: Section, p: { part?: string | null; topic?: string | null; n?: string | number | null }): MockScope {
  const n = Number(p.n);
  if (exam === "sat" && (section === "math" || section === "rw")) {
    if (p.part === "module") return { kind: "module" };
    if (p.part === "topic" && p.topic && TOPICS[section]!.includes(p.topic)) return { kind: "topic", topic: p.topic };
  }
  if (exam === "ielts" && section === "reading") {
    if (p.part === "passage" && (n === 1 || n === 2 || n === 3)) return { kind: "passage", n };
    if (p.part === "topic" && p.topic && TOPICS.reading!.includes(p.topic)) return { kind: "topic", topic: p.topic };
  }
  if (exam === "ielts" && section === "writing" && p.part === "task" && (n === 1 || n === 2)) return { kind: "task", n };
  if (exam === "ielts" && section === "listening" && p.part === "lpart" && (n === 1 || n === 2 || n === 3 || n === 4)) return { kind: "lpart", n };
  return { kind: "full" };
}

/** Параметры адреса для части мока. */
export function scopeQuery(s: MockScope): string {
  if (s.kind === "module") return "&part=module";
  if (s.kind === "topic") return `&part=topic&topic=${encodeURIComponent(s.topic)}`;
  if (s.kind === "passage") return `&part=passage&n=${s.n}`;
  if (s.kind === "task") return `&part=task&n=${s.n}`;
  if (s.kind === "lpart") return `&part=lpart&n=${s.n}`;
  return "";
}

export function scopeLabel(s: MockScope | undefined | null): string {
  if (!s || s.kind === "full") return "Полный мок";
  if (s.kind === "module") return "Один модуль";
  if (s.kind === "topic") return `Тема: ${s.topic}`;
  if (s.kind === "passage") return `Пассаж ${s.n}`;
  if (s.kind === "lpart") return `Part ${s.n}`;
  return `Task ${s.n}`;
}

/**
 * Уровень по части, шкала 1–9 (шаг 0.5) — ориентир, не балл экзамена. IELTS Reading — по таблице band после
 * пересчёта на 40 вопросов; SAT — по точности с учётом сложности вопросов: 0 → 1, всё верно → 9.
 */
export function partLevel(exam: Exam, section: Section, raw: { correct: number; total: number }, weightedFraction: number, readingBand: (correct40: number) => number): number {
  // IELTS Reading и Listening: band своей таблицы после пересчёта на 40 вопросов (readingBand — таблица секции).
  if (exam === "ielts" && (section === "reading" || section === "listening")) return readingBand(raw.total ? Math.round((raw.correct * 40) / raw.total) : 0);
  const f = Math.max(0, Math.min(1, weightedFraction));
  return Math.min(9, Math.max(1, 1 + Math.round(f * 16) / 2));
}

/** Время на часть: пропорционально времени полного модуля или теста. */
export function scopeMinutes(section: Section, s: MockScope, questions: number, full: { minutes: number; questions: number }): number {
  if (s.kind === "full" || s.kind === "module") return full.minutes;
  if (s.kind === "passage") return 20;
  if (s.kind === "task") return s.n === 1 ? 20 : 40;
  if (s.kind === "lpart") return Math.max(5, Math.round(full.minutes / 4));
  return Math.max(5, Math.round((full.minutes / full.questions) * questions));
}
