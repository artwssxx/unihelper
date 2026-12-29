import { NextResponse } from "next/server";
import { requestPlan } from "@/lib/server/plan";
import { z } from "zod";
import { ruleReview, SECTIONS } from "@/lib/appReview";
import { aiEnabled } from "@/lib/server/ai";
import { runAppReview } from "@/lib/server/appReviewAi";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";

export const maxDuration = 60;

// Разбор всей заявки: данные и оценки разделов собирает клиент (код), сервер просит ИИ написать сводку.
// 3 разбора в день; без ИИ — сводка по оценкам разделов.
const body = z.object({
  text: z.string().min(20).max(20000),
  refs: z.array(z.string().max(80)).max(60),
  sections: z.array(z.object({ section: z.enum(SECTIONS), score: z.number().min(0).max(10).nullable(), note: z.string().max(300) })).length(SECTIONS.length),
});

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { text, refs, sections } = parsed.data;
  if (!aiEnabled() || !takeQuota((await requestPlan(req)).key + ":appreview", 3).ok) return NextResponse.json({ review: ruleReview(sections), limited: aiEnabled() });
  try {
    return NextResponse.json({ review: await runAppReview(text, refs, sections, langOf(req)) });
  } catch (err) {
    console.error("[app-review]", err);
    return NextResponse.json({ review: ruleReview(sections) });
  }
}
