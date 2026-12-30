import { NextResponse } from "next/server";
import verifyJson from "@/data/knowledge/verify-report.json";
import { dailyFacts, isDay, pickDaily, tashkentDay, type DailyFact, type DailyLang } from "@/lib/dailyCard";
import { allKnowledge } from "@/lib/knowledgeAll";
import type { VerifyReport } from "@/lib/knowledgeFreshness";

// Карточка дня для главной (сайт, мини-приложение, приложение): ?day=YYYY-MM-DD (дата Ташкента) & lang=ru|uz|en.
// Без входа и без данных ученика — одинакова для всех, поэтому кешируется CDN на сутки. Факты — из базы знаний Юни
// (сервер, чтобы не грузить её в браузер), актуальность — на начало этого дня.

const cache = new Map<string, DailyFact[]>();
function factsFor(day: string): DailyFact[] {
  let f = cache.get(day);
  if (!f) {
    f = dailyFacts(allKnowledge(), new Date(`${day}T00:00:00+05:00`), verifyJson as unknown as VerifyReport);
    if (cache.size > 20) cache.clear();
    cache.set(day, f);
  }
  return f;
}

export function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const today = tashkentDay(new Date());
  const raw = p.get("day") ?? today;
  // Дата — не дальше пары дней от сегодняшней (часовые пояса), иначе — сегодня.
  const day = isDay(raw) && Math.abs(Date.parse(`${raw}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) <= 2 * 86_400_000 ? raw : today;
  const l = p.get("lang");
  const lang: DailyLang = l === "uz" || l === "en" ? l : "ru";
  const item = pickDaily(day, lang, factsFor(day));
  return NextResponse.json({ item }, { headers: { "Cache-Control": "public, max-age=600, s-maxage=86400, stale-while-revalidate=3600" } });
}
