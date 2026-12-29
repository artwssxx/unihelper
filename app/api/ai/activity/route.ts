import { NextResponse } from "next/server";
import { requestPlan } from "@/lib/server/plan";
import { z } from "zod";
import { DESC_MAX, ruleGrade, TITLE_MAX, type ActivityItem } from "@/lib/activities";
import { aiEnabled } from "@/lib/server/ai";
import { gradeItem } from "@/lib/server/activityAi";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";

export const maxDuration = 60;

// Оценка активности или награды A–E: ИИ по шкале IHT, без ИИ — по правилам. 25 оценок в день.
const item = z.object({
  id: z.string().max(40), kind: z.enum(["activity", "honor"]), category: z.string().max(40),
  title: z.string().min(2).max(TITLE_MAX), organization: z.string().max(120), description: z.string().max(DESC_MAX),
  grades: z.array(z.number().int().min(8).max(13)).max(6), hoursPerWeek: z.number().int().min(0).max(80).nullable(), weeksPerYear: z.number().int().min(0).max(52).nullable(),
  level: z.enum(["school", "city", "region", "national", "international"]).nullable(), updatedAt: z.string().max(40),
});

export async function POST(req: Request) {
  const parsed = item.safeParse((await req.json().catch(() => null))?.item);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const it = parsed.data as ActivityItem;
  if (!aiEnabled() || !takeQuota((await requestPlan(req)).key + ":activity", 25).ok) return NextResponse.json({ grade: ruleGrade(it), limited: aiEnabled() });
  try {
    return NextResponse.json({ grade: await gradeItem(it, langOf(req)) });
  } catch (err) {
    console.error("[activity]", err);
    return NextResponse.json({ grade: ruleGrade(it) });
  }
}
