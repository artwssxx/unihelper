import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/adminAuth";
import { aiEnabled } from "@/lib/server/ai";
import { EVAL, evalQuestion, runEvalQuestion } from "@/lib/server/yuniEval";

export const maxDuration = 60;

// Админка: контрольные вопросы Юни. GET — список, POST { ids } — прогон до 2 вопросов за запрос
// (оба параллельно, чтобы уложиться во время функции); всю пачку админка гоняет частями.
const PER_CALL = 2;

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({
    updated: EVAL.updated,
    ai: aiEnabled(),
    questions: EVAL.questions.map((q) => ({ id: q.id, lang: q.lang, kind: q.kind, q: q.q, followUp: Boolean(q.history?.length) })),
  });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: "ai_disabled" }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, PER_CALL) : [];
  const qs = ids.map(evalQuestion).filter((q) => q !== null);
  if (!qs.length) return NextResponse.json({ error: "no_questions" }, { status: 400 });
  // Запас 8 с до конца функции: ответ должен успеть уйти.
  const deadline = Date.now() + (maxDuration - 8) * 1000;
  const results = await Promise.all(qs.map((q) => runEvalQuestion(q, deadline)));
  return NextResponse.json({ results });
}
