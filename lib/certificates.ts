// Сертификаты курсов (по образцу IHT LMS: бланк A4 с именем и QR-кодом проверки). Выдаются только
// для курсов с флагом certificate: true и только после всех уроков курса. Пока флаг не стоит ни у одного курса.
// Чистые функции: прогресс курса, код сертификата, имя на бланке.

import type { Course, Lesson } from "./content/lessons";

export interface CertificateView { code: string; name: string; courseId: string; courseTitle: string; lessons: number; issuedAt: string }
type LessonProgress = Record<string, { watched: boolean; quizScore?: number }>;

/** Урок засчитан: конспект прочитан и тест (если есть) сдан от 60%. */
export function lessonPassed(l: Pick<Lesson, "id" | "quiz" | "questions">, progress: LessonProgress | undefined): boolean {
  const p = progress?.[l.id];
  const hasQuiz = l.quiz.length + (l.questions?.length ?? 0) > 0;
  return Boolean(p?.watched) && (p?.quizScore ?? (hasQuiz ? 0 : 1)) >= 0.6;
}

export function courseProgress(courseId: string, lessons: Lesson[], progress: LessonProgress | undefined) {
  const list = lessons.filter((l) => l.courseId === courseId);
  const done = list.filter((l) => lessonPassed(l, progress)).length;
  return { done, total: list.length, complete: list.length > 0 && done === list.length };
}

export const certificateEnabled = (c: Pick<Course, "certificate"> | undefined) => c?.certificate === true;

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // без 0/O и 1/I
export const CODE_RE = /^UH-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
/** Код вида UH-7KQM-2XRD: rand — источник случайности (на сервере — crypto). */
export function makeCode(rand: () => number): string {
  const part = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(rand() * ALPHA.length)]).join("");
  return `UH-${part()}-${part()}`;
}

/** Имя на бланке: как ввёл ученик, без лишних пробелов; 2–80 символов, только буквы, пробел, дефис, апостроф и точка. */
export function certName(input: string): string | null {
  const s = input.normalize("NFC").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 80) return null;
  return /^[\p{L}][\p{L}\p{M} .'’ʻ‘-]*$/u.test(s) ? s : null;
}
