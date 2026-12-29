import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Lesson } from "@/lib/content/lessons";
import { getContent } from "@/lib/server/contentStore";
import { limitsForRequest } from "@/lib/server/plan";
import { getUser } from "@/lib/server/auth";
import { getQuestion, isCorrect, toPublic } from "@/lib/mocks/engine";
import { gradeQuestion, publicQuestion } from "@/lib/quiz";
import { awardLesson } from "@/lib/server/coins";

// Мини-тест урока: вопросы из банка моков и вопросы разных типов из самого урока (lib/quiz.ts).
// Клиент получает их без ответов, проверка — на сервере.
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const l = ((await getContent("lessons")) as Lesson[]).find((x) => x.id === id);
  if (!l) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (l.isPro && !(await limitsForRequest(req, req.headers.get("authorization") ? (await getUser(req).catch(() => null))?.id : null)).proLessons) return NextResponse.json({ error: "pro_required" }, { status: 402 });
  const seed = randomInt(1, 2 ** 31 - 1);
  return NextResponse.json({
    questions: l.quiz.map((q) => getQuestion(q)).filter(Boolean).map((q) => toPublic(q!)),
    typed: (l.questions ?? []).map((q) => publicQuestion(q, seed)),
  });
}

const typedAnswer = z.object({
  optionIds: z.array(z.string().max(20)).max(12).optional(),
  text: z.string().max(300).optional(),
  number: z.union([z.number(), z.string().max(40)]).optional(),
  pairs: z.record(z.string().max(20), z.string().max(20)).optional(),
  cells: z.array(z.string().max(8)).max(80).optional(),
  texts: z.array(z.string().max(120)).max(10).optional(),
  seed: z.number().int().min(0).max(2 ** 31).optional(),
});
const body = z.object({
  id: z.string().max(40),
  answers: z.record(z.string(), z.string().max(200)).default({}),
  typed: z.record(z.string().max(40), typedAnswer).default({}),
});

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const l = ((await getContent("lessons")) as Lesson[]).find((x) => x.id === parsed.data.id);
  if (!l) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (l.isPro && !(await limitsForRequest(req, req.headers.get("authorization") ? (await getUser(req).catch(() => null))?.id : null)).proLessons) return NextResponse.json({ error: "pro_required" }, { status: 402 });
  const results = l.quiz.filter((qid) => getQuestion(qid)).map((qid) => {
    const q = getQuestion(qid)!;
    return { id: qid, correct: isCorrect(q, parsed.data.answers[qid]), answer: q.answer, explanation: q.explanation };
  });
  // После проверки ответы уже показаны, поэтому вопрос целиком уходит клиенту — для карточек повторения ошибок.
  const typed = (l.questions ?? []).map((q) => ({ ...gradeQuestion(q, parsed.data.typed[q.id]), question: q }));
  const total = results.length + typed.length;
  const right = results.filter((r) => r.correct).length + typed.filter((g) => g.correct).length;
  const score = total ? right / total : 1;
  if (score >= 0.6) await awardLesson(req, l.id).catch(() => {});
  return NextResponse.json({ results, typed, score });
}
