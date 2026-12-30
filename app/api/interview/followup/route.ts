import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanVars, fallbackFollowUp, MAX_FOLLOWUPS, questionText, wordsOf } from "@/lib/interview";
import { interviewQuestion, KIND_LANGS } from "@/lib/interviewBank";
import { aiEnabled } from "@/lib/server/ai";
import { getUser } from "@/lib/server/auth";
import { aiFollowUp } from "@/lib/server/interviewAi";
import { takeQuota } from "@/lib/server/rateLimit";

export const maxDuration = 30;

// Симулятор интервью: после ответа интервьюер может задать один короткий уточняющий вопрос. ИИ решает, нужен ли он,
// и пишет его по сказанному; без ИИ, сверх лимита или при ошибке — вопрос из банка, если ответ короткий или без
// примера. Текст основного вопроса собирает сервер по ID (клиентскому тексту не верим). Ответ нигде не хранится.
const body = z.object({
  kind: z.enum(["uni", "gks", "scholarship", "local"]),
  lang: z.enum(["en", "ru", "uz"]),
  qid: z.string().max(20),
  answer: z.string().max(5000),
  asked: z.number().int().min(0).max(20),
  vars: z.record(z.string(), z.string().max(200)).nullish(),
});

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { kind, lang, qid, answer, asked } = parsed.data;
  if (!KIND_LANGS[kind].includes(lang)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const vars = cleanVars(parsed.data.vars);
  const hit = interviewQuestion(qid);
  const question = hit && !hit.followUp ? questionText(qid, lang, vars, kind) : null;
  if (!question) return NextResponse.json({ error: "invalid" }, { status: 400 });
  // Уточнение к уточнению не задаём; лимит за интервью; пустой ответ — интервьюер идёт дальше.
  if (asked >= MAX_FOLLOWUPS || wordsOf(answer).length < 3) return NextResponse.json({ question: null });

  if (aiEnabled() && takeQuota(`interview-fu:${user.id}`, 60).ok) {
    try {
      const r = await aiFollowUp({ kind, lang, question, answer, vars });
      if (!r.ask || r.question) return NextResponse.json({ question: r.question, source: "ai" });
    } catch (e) {
      console.error("[interview-fu]", (e as Error).message.slice(0, 160));
    }
  }
  return NextResponse.json({ question: fallbackFollowUp(qid, lang, answer, asked), source: "bank" });
}
