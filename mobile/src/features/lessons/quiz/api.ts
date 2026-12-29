import type { PublicQuestion } from "@/lib/mocks/types";
import type { PublicQuizQuestion, QuizAnswer, QuizGrade, QuizQuestion } from "@/lib/quiz";
import { api } from "~/lib/data";

// Мини-тест урока — те же запросы, что у сайта (components/lessons/LessonQuiz.tsx → app/api/lessons/route.ts):
// GET отдаёт вопросы без ответов (банк моков — toPublic, вопросы урока — publicQuestion с сидом),
// POST проверяет на сервере и только тогда возвращает правильные ответы и разбор. Монеты за урок (от 60%) начисляет сервер.

export type BankQuestion = PublicQuestion;
export type BankResult = { id: string; correct: boolean; answer: string; explanation: string };
export type TypedResult = QuizGrade & { question: QuizQuestion };
export type Checked = { results: BankResult[]; typed: TypedResult[]; score: number };

export type Loaded =
  | { kind: "ok"; bank: BankQuestion[]; typed: PublicQuizQuestion[] }
  | { kind: "pro" }
  | { kind: "missing" }
  | { kind: "error" };

export async function loadQuiz(lessonId: string): Promise<Loaded> {
  const r = await api(`/api/lessons?id=${encodeURIComponent(lessonId)}`).catch(() => null);
  if (!r) return { kind: "error" };
  if (r.status === 402) return { kind: "pro" };
  if (r.status === 404) return { kind: "missing" };
  if (!r.ok) return { kind: "error" };
  const j = (await r.json().catch(() => null)) as { questions?: BankQuestion[]; typed?: PublicQuizQuestion[] } | null;
  if (!j) return { kind: "error" };
  return { kind: "ok", bank: Array.isArray(j.questions) ? j.questions : [], typed: Array.isArray(j.typed) ? j.typed : [] };
}

export async function checkQuiz(lessonId: string, answers: Record<string, string>, typed: Record<string, QuizAnswer>): Promise<Checked | "pro" | "error"> {
  const r = await api("/api/lessons", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: lessonId, answers, typed }) }).catch(() => null);
  if (r?.status === 402) return "pro";
  if (!r?.ok) return "error";
  const j = (await r.json().catch(() => null)) as Partial<Checked> | null;
  if (!j || typeof j.score !== "number") return "error";
  return { results: j.results ?? [], typed: j.typed ?? [], score: j.score };
}
