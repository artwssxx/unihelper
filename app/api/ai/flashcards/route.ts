import { NextResponse } from "next/server";
import { requestPlan } from "@/lib/server/plan";
import { z } from "zod";
import { parseCards } from "@/lib/flashcards";
import { aiEnabled } from "@/lib/server/ai";
import { generateDeck } from "@/lib/server/flashAi";
import { takeQuota } from "@/lib/server/rateLimit";
import { langOf } from "@/lib/server/replyLang";

export const maxDuration = 60;

// Колода по теме или тексту. Если в тексте уже есть пары «термин — значение», ИИ не нужен.
// Без ИИ или сверх лимита (5 колод в день) — только разбор таких пар.
const body = z.object({ topic: z.string().max(200).optional(), text: z.string().max(8000).optional(), count: z.number().int().min(5).max(30).default(15) });

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.topic?.trim() && !parsed.data.text?.trim())) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { topic, text, count } = parsed.data;
  const pairs = text ? parseCards(text, 200) : [];
  if (pairs.length >= 3) return NextResponse.json({ title: topic?.trim() || "Колода из текста", cards: pairs, source: "parsed" });
  if (!aiEnabled()) return NextResponse.json({ error: "no_ai", cards: [] }, { status: 503 });
  if (!takeQuota((await requestPlan(req)).key + ":flashdeck", 5).ok) return NextResponse.json({ error: "limit", cards: [] }, { status: 429 });
  try {
    const deck = await generateDeck({ topic: topic?.trim(), text: text?.trim(), count, lang: langOf(req) });
    if (deck.cards.length < 3) return NextResponse.json({ error: "empty", cards: [] }, { status: 502 });
    return NextResponse.json({ ...deck, title: deck.title || topic?.trim() || "Колода", source: "ai" });
  } catch (err) {
    console.error("[flashcards]", err);
    return NextResponse.json({ error: "ai_failed", cards: [] }, { status: 502 });
  }
}
