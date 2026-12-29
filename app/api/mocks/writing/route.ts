import { NextResponse } from "next/server";
import { langOf } from "@/lib/server/replyLang";
import { z } from "zod";
import cfg from "@/config/mocks.json";
import { isClosed, markInterrupted } from "@/lib/mocks/attemptStore";
import { writingTasks } from "@/lib/mocks/bank/ieltsWriting";
import { verify } from "@/lib/mocks/token";
import { aiEnabled, evaluateWriting } from "@/lib/server/ai";
import { takeQuota } from "@/lib/server/rateLimit";
import { requestPlan } from "@/lib/server/plan";
import { consumeUnlock } from "@/lib/server/coins";
import { band1Eval, capWritingEval, writingFacts, type WritingFacts } from "@/lib/writingRules";

export const maxDuration = 60;

const body = z.object({ token: z.string().max(200_000), task1: z.string().max(8000), task2: z.string().max(12000) });

export async function POST(req: Request) {
  const who = await requestPlan(req);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const st = verify(parsed.data.token);
  if (!st || st.section !== "writing") return NextResponse.json({ error: "bad_token" }, { status: 400 });
  const closed = await isClosed(st.id);
  if (closed) return NextResponse.json({ error: closed }, { status: 409 });
  if (st.deadlineAt && Date.now() > st.deadlineAt + cfg.hardModeGraceSec * 1000 + 60_000) {
    await markInterrupted(st.id, "unload");
    return NextResponse.json({ error: "time_over" }, { status: 409 });
  }
  // Часть мока: только выбранное задание.
  const only = st.scope?.kind === "task" ? st.scope.n : null;
  const task1 = only === 2 ? "" : parsed.data.task1;
  const task2 = only === 1 ? "" : parsed.data.task2;
  const { task1: TASK1, task2: TASK2 } = writingTasks(st.qids);
  // Официальные правила IELTS (lib/writingRules): переписанное из задания не засчитывается — ни в слова, ни в оценку;
  // 20 слов и меньше — Band 1 без ИИ; потолки поверх ответа ИИ ставит код.
  const f1 = writingFacts(1, TASK1.prompt, task1, TASK1.minWords);
  const f2 = writingFacts(2, TASK2.prompt, task2, TASK2.minWords);
  const base = {
    attemptId: st.id,
    counts: { task1: f1.words, task2: f2.words },
    copied: { task1: f1.copied, task2: f2.copied },
    minWords: { task1: TASK1.minWords, task2: TASK2.minWords },
  };
  const written = (raw: string) => raw.trim().length > 0;
  // Оба задания — 20 слов и меньше (или пусто): оценку ставят правила, ИИ не нужен.
  if (![[task1, f1], [task2, f2]].some(([raw, f]) => written(raw as string) && !(f as WritingFacts).band1)) {
    return NextResponse.json({ ...base, ai: true, task1: written(task1) ? band1Eval(1, f1) : null, task2: written(task2) ? band1Eval(2, f2) : null });
  }
  if (!aiEnabled()) return NextResponse.json({ ...base, ai: false });
  if (!who.limits.writingAi && !(await consumeUnlock(req, "writing_ai"))) return NextResponse.json({ ...base, ai: false, pro: true });
  // Free: до 5 проверок Writing в день на клиента (Pro — больше, когда появится оплата).
  if (!takeQuota(who.key + ":writing", 5).ok) return NextResponse.json({ ...base, ai: false, limit: true });
  const evaluate = async (task: 1 | 2, raw: string, f: WritingFacts, prompt: string) => {
    if (!written(raw)) return null;
    if (f.band1) return band1Eval(task, f);
    const { overview, overviewQuote, ...ev } = await evaluateWriting(task, prompt, f.text, langOf(req), { words: f.words, minWords: f.minWords, copied: f.copied });
    return capWritingEval(ev, f, { overview, overviewQuote });
  };
  try {
    const [e1, e2] = await Promise.all([evaluate(1, task1, f1, TASK1.prompt), evaluate(2, task2, f2, TASK2.prompt)]);
    return NextResponse.json({ ...base, ai: true, task1: e1, task2: e2 });
  } catch (err) {
    console.error("[writing]", err);
    return NextResponse.json({ ...base, ai: false, error: "ai_failed" });
  }
}
