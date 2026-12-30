import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanVars, interviewMetrics, interviewResult, questionText, type InterviewAnswer } from "@/lib/interview";
import { interviewQuestion, KIND_LANGS } from "@/lib/interviewBank";
import { aiEnabled } from "@/lib/server/ai";
import { getUser } from "@/lib/server/auth";
import { assessChecks, assessFeedback } from "@/lib/server/interviewAi";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";

export const maxDuration = 60;
const MIN_WORDS_FOR_AI = 30;

// Оценка симулятора интервью: ИИ отмечает признаки 5 критериев с дословными цитатами и пишет заметки к ответам
// (5 оценок в день, как Speaking); баллы 1–5, проверку цитат и итог считает код (lib/interview.ts). Без ИИ или
// сверх лимита — по правилам. Тексты основных вопросов собирает сервер по ID; ответы нигде не сохраняются.
// В ответе — id попытки: под ним клиент кладёт баллы в историю (store.interview).
const answer = z.object({
  qid: z.string().max(20),
  /** Только у уточняющего вопроса (~f): его текст придумал ИИ или взят из банка на прошлом шаге. */
  question: z.string().max(300).nullish(),
  transcript: z.string().max(5000),
  durationSec: z.number().min(0).max(200),
  typed: z.boolean(),
  confidence: z.number().min(0).max(1).nullish(),
  longPauses: z.number().int().min(0).max(100).nullish(),
});
const body = z.object({
  kind: z.enum(["uni", "gks", "scholarship", "local"]),
  lang: z.enum(["en", "ru", "uz"]),
  vars: z.record(z.string(), z.string().max(200)).nullish(),
  answers: z.array(answer).min(1).max(20),
});

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { kind, lang } = parsed.data;
  if (!KIND_LANGS[kind].includes(lang)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const vars = cleanVars(parsed.data.vars);

  const answers: InterviewAnswer[] = [];
  for (const a of parsed.data.answers) {
    const hit = interviewQuestion(a.qid);
    if (!hit || !hit.q.kinds.includes(kind)) continue;
    const question = hit.followUp ? (a.question ?? "").replace(/\s+/g, " ").trim().slice(0, 300) : questionText(a.qid, lang, vars, kind);
    if (!question) continue;
    answers.push({ qid: a.qid, question, transcript: a.transcript.trim(), durationSec: a.durationSec, typed: a.typed, confidence: a.confidence ?? null, longPauses: a.longPauses ?? null });
  }
  if (!answers.length) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const attemptId = `iv${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const metrics = interviewMetrics(answers, lang);
  // Почти ничего не сказано — ИИ нечего разбирать: правила, без траты дневного лимита.
  if (metrics.words < MIN_WORDS_FOR_AI) return NextResponse.json({ result: interviewResult(answers, lang, vars, null), attemptId });
  if (!aiEnabled() || !takeQuota(`interview:${user.id}`, 5).ok) {
    return NextResponse.json({ result: interviewResult(answers, lang, vars, null), attemptId, limited: aiEnabled() });
  }
  // Признаки и заметки — двумя запросами параллельно; не пришли признаки — баллы по правилам, заметки всё равно от ИИ.
  const input = { kind, lang, vars, answers, metrics, uiLang: langOf(req) };
  const [checks, feedback] = await Promise.allSettled([assessChecks(input), assessFeedback(input)]);
  for (const r of [checks, feedback]) if (r.status === "rejected") console.error("[interview]", (r.reason as Error)?.message?.slice(0, 200));
  const raw = checks.status === "fulfilled" || feedback.status === "fulfilled"
    ? { checks: checks.status === "fulfilled" ? checks.value : null, ...(feedback.status === "fulfilled" ? feedback.value : {}) }
    : null;
  return NextResponse.json({ result: interviewResult(answers, lang, vars, raw), attemptId });
}
