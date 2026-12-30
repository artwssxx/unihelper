import { NextResponse } from "next/server";
import { z } from "zod";
import { MAJORS } from "@/lib/profileConst";
import { aiEnabled } from "@/lib/server/ai";
import { explainCareer } from "@/lib/server/careerAi";
import { requestPlan } from "@/lib/server/plan";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";

export const maxDuration = 40;

// Объяснение результата профориентации: ИИ пересказывает итоги кода (5 в день); без ИИ или сверх лимита
// клиент показывает шаблон careerTemplate (lib/career.ts).
const str = (n: number) => z.string().trim().min(1).max(n);
const body = z.object({
  code: z.string().regex(/^[RIASEC]{3}$/),
  flat: z.boolean(),
  directions: z.array(z.object({ major: z.enum(MAJORS), level: z.enum(["strong", "possible", "weak"]), reasons: z.array(str(220)).max(5) })).min(1).max(3),
  strengths: z.array(z.object({ label: str(60), level: z.enum(["strong", "ok", "weak"]), evidence: z.array(str(80)).max(4) })).max(8),
  missing: z.array(z.enum(["grades", "tests", "activities"])).max(3),
});

export async function POST(req: Request) {
  const parsed = body.safeParse((await req.json().catch(() => null))?.summary);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const plan = await requestPlan(req);
  if (!plan.userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!aiEnabled() || !takeQuota(plan.key + ":career", 5).ok) return NextResponse.json({ source: "rules", limited: aiEnabled() });
  try {
    const text = await explainCareer(parsed.data, langOf(req));
    return text ? NextResponse.json({ source: "ai", text }) : NextResponse.json({ source: "rules" });
  } catch (err) {
    console.error("[career]", (err as Error).message);
    return NextResponse.json({ source: "rules" });
  }
}
