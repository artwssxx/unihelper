import { NextResponse } from "next/server";
import { z } from "zod";
import { speakingQuestion } from "@/lib/mocks/bank/ieltsSpeaking";
import { speakingMetrics, speakingResult, type SpeakingAnswer } from "@/lib/speaking";
import { aiEnabled } from "@/lib/server/ai";
import { getUser } from "@/lib/server/auth";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";
import { assessSpeaking } from "@/lib/server/speakingAi";

export const maxDuration = 60;

// Оценка IELTS Speaking: ИИ — 4 критерия с цитатами (5 оценок в день), без ИИ или сверх лимита — по правилам.
// Итоговый band и потолки считает код.
const answer = z.object({
  qid: z.string().max(40), part: z.union([z.literal(1), z.literal(2), z.literal(3)]), transcript: z.string().max(4000),
  durationSec: z.number().min(0).max(200), typed: z.boolean(), confidence: z.number().min(0).max(1).nullish(), longPauses: z.number().int().min(0).max(100).nullish(),
});
const body = z.object({ answers: z.array(answer).min(1).max(16) });

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const answers = parsed.data.answers.filter((a) => speakingQuestion(a.qid)?.part === a.part) as SpeakingAnswer[];
  if (!answers.length) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!aiEnabled() || !takeQuota(`speaking:${user.id}`, 5).ok) return NextResponse.json({ result: speakingResult(answers, null), limited: aiEnabled() });
  try {
    const raw = await assessSpeaking(answers, speakingMetrics(answers), langOf(req));
    return NextResponse.json({ result: speakingResult(answers, raw) });
  } catch (err) {
    console.error("[speaking]", (err as Error).message.slice(0, 200));
    return NextResponse.json({ result: speakingResult(answers, null) });
  }
}
