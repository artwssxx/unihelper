import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";
import { studentLifeAi, studentLifeOfficial } from "@/lib/server/studentLife";

export const maxDuration = 60;

const q = z.object({ name: z.string().trim().min(2).max(200), country: z.string().regex(/^[A-Za-z]{2}$/), web: z.string().max(300).nullish(), part: z.enum(["official", "ai"]) });

// «Студенческая жизнь» вуза. part=official — факты источников (всем, быстро); part=ai — часть, собранная ИИ:
// из кеша — всем, новую собирает ИИ только для вошедших (до 30 вузов в день).
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const p = q.safeParse({ name: sp.get("name"), country: sp.get("country"), web: sp.get("web"), part: sp.get("part") });
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const ref = { name: p.data.name, country: p.data.country.toUpperCase(), web: p.data.web ?? null };
  const lang = langOf(req);
  if (p.data.part === "official") {
    if (!takeQuota(clientKey(req) + ":unilife", 600).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    return NextResponse.json(await studentLifeOfficial(ref, lang), { headers: { "cache-control": "private, max-age=600" } });
  }
  const user = await getUser(req);
  const canGenerate = Boolean(user) && takeQuota(clientKey(req, user!.id) + ":unilife-ai", 30).ok;
  const r = await studentLifeAi(ref, lang, canGenerate);
  // Вошёл, но дневной лимит новых карточек исчерпан — не «войди», а «завтра».
  if ("error" in r && r.error === "login_required" && user) return NextResponse.json({ error: "limit" }, { status: 429 });
  if ("error" in r) return NextResponse.json(r, { status: r.error === "login_required" ? 401 : r.error === "unknown" ? 404 : 503 });
  return NextResponse.json(r, { headers: r.cached ? { "cache-control": "private, max-age=3600" } : {} });
}
