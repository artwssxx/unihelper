import { NextResponse } from "next/server";
import { langOf } from "@/lib/server/replyLang";
import { z } from "zod";
import { ruleCheck as legacyRuleCheck } from "@/lib/essayRules";
import { goalFamily, ruleCheck, rulePractice, ruleRead, ruleUni, wordCount, PRACTICE_MIN_WORDS } from "@/lib/essayKit";
import { aiEnabled, checkEssay } from "@/lib/server/ai";
import { runCheck, runDeepRead, runPractice, runUniReview } from "@/lib/server/essayAi";
import { takeQuota } from "@/lib/server/rateLimit";
import { requestPlan } from "@/lib/server/plan";
import { consumeUnlock } from "@/lib/server/coins";

export const maxDuration = 60;

// Эссе: проверка по 6 критериям, глубокое чтение, соответствие целям программ, практика дня.
// Без ИИ или сверх лимита — честная проверка по правилам (source: "rules").
const program = z.object({ id: z.string().max(120), name: z.string().max(200), university: z.string().max(200).optional(), country: z.string().max(8).optional() });
const body = z.object({
  mode: z.enum(["check", "read", "uni", "practice"]).optional(),
  prompt: z.string().max(2000).default(""),
  text: z.string().min(1).max(15000),
  wordLimit: z.number().int().positive().max(5000).nullish(),
  programs: z.array(program).max(3).optional(),
  theme: z.string().max(40).optional(),
});

export async function POST(req: Request) {
  const who = await requestPlan(req);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { mode, prompt, text, programs, theme } = parsed.data;
  const wordLimit = parsed.data.wordLimit ?? null;
  const lang = langOf(req);
  const essay = { prompt, text, wordLimit };

  // Практика дня: отдельный лимит — 3 оценки в день.
  if (mode === "practice") {
    if (wordCount(text) < PRACTICE_MIN_WORDS) return NextResponse.json({ error: "short" }, { status: 400 });
    if (!aiEnabled() || !takeQuota(who.key + ":practice", 3).ok) return NextResponse.json({ eval: rulePractice(text), limited: aiEnabled() });
    try {
      return NextResponse.json({ eval: await runPractice(theme ?? "", text, lang) });
    } catch (err) {
      console.error("[essay:practice]", err);
      return NextResponse.json({ eval: rulePractice(text) });
    }
  }

  if (text.trim().length < 50) return NextResponse.json({ error: "short" }, { status: 400 });
  // Лимит ИИ-разборов эссе по тарифу (в памяти сервера); сверх лимита — разовое открытие за UniCoins.
  const limit = who.limits.essayAiPerMonth;
  const allowed = aiEnabled() && (takeQuota(who.key + ":essay:" + limit, limit).ok || (await consumeUnlock(req, "essay_check")));
  const limited = aiEnabled() && !allowed;

  if (!mode) {
    // Старый формат (кеш старой страницы): прежняя проверка.
    if (!allowed) return NextResponse.json({ ...legacyRuleCheck(text), limited });
    try {
      return NextResponse.json(await checkEssay(prompt, text, lang));
    } catch (err) {
      console.error("[essay]", err);
      return NextResponse.json(legacyRuleCheck(text));
    }
  }
  if (mode === "check") {
    if (!allowed) return NextResponse.json({ check: ruleCheck(text, wordLimit, Boolean(prompt.trim())), limited });
    try {
      return NextResponse.json({ check: await runCheck(essay, lang) });
    } catch (err) {
      console.error("[essay:check]", err);
      return NextResponse.json({ check: ruleCheck(text, wordLimit, Boolean(prompt.trim())) });
    }
  }
  if (mode === "read") {
    if (!allowed) return NextResponse.json({ read: ruleRead(text), limited });
    try {
      return NextResponse.json({ read: await runDeepRead(essay, lang) });
    } catch (err) {
      console.error("[essay:read]", err);
      return NextResponse.json({ read: ruleRead(text) });
    }
  }
  // mode === "uni": до 3 программ за раз, по каждой — цели её семейства.
  const list = (programs ?? []).slice(0, 3);
  if (!list.length) return NextResponse.json({ error: "no_programs" }, { status: 400 });
  const reviews = await Promise.all(
    list.map(async (p) => {
      const family = goalFamily(p);
      if (!allowed) return ruleUni(p, family, text);
      try {
        return await runUniReview(essay, p, family, lang);
      } catch (err) {
        console.error("[essay:uni]", err);
        return ruleUni(p, family, text);
      }
    }),
  );
  return NextResponse.json({ reviews, limited });
}
