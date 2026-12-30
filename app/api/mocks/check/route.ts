import { NextResponse } from "next/server";
import { z } from "zod";
import { getQuestion, isCorrect } from "@/lib/mocks/engine";
import { verify } from "@/lib/mocks/token";
import { ensurePoolQuestions } from "@/lib/server/readingPool";
import { ensureListening } from "@/lib/server/listeningPool";
import { hintFor, strategyFor } from "@/lib/mocks/hints";

const body = z.object({ token: z.string().max(200_000), qid: z.string().max(40), answer: z.string().max(200).optional(), hint: z.boolean().optional() });

// Лёгкий режим: подсказка и разбор сразу после ответа. В хард-режиме недоступно.
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const st = verify(parsed.data.token);
  if (!st || st.mode !== "light" || !st.qids.includes(parsed.data.qid)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await ensurePoolQuestions([parsed.data.qid]);
  await ensureListening([parsed.data.qid]);
  const q = getQuestion(parsed.data.qid);
  if (!q) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // Подсказка: своя подсказка вопроса или стратегия по типу задания (ответ не раскрывает).
  if (parsed.data.hint) return NextResponse.json(hintFor(q));
  const correct = isCorrect(q, parsed.data.answer);
  return NextResponse.json({ correct, answer: q.answer, accept: q.accept ?? [], explanation: q.explanation, strategy: correct ? null : strategyFor(q) });
}
