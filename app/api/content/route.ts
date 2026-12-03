import { NextResponse } from "next/server";
import { getContent } from "@/lib/server/contentStore";
import type { EventItem } from "@/lib/content/events";

// Итоговый контент для сайта: значения из кода + правки из админки.
// Кеш на CDN Vercel на минуту (и до 10 минут отдаём прежнюю версию, пока обновляется): правки появятся максимум через минуту.
export async function GET() {
  const [programs, events, lessons] = await Promise.all([getContent("programs"), getContent("events"), getContent("lessons")]);
  // Владелец заявок (Telegram) — служебное поле: на сайт не отдаём.
  const pub = (events as EventItem[]).map((e) => (e.application ? { ...e, application: { ...e.application, owner: undefined } } : e));
  return NextResponse.json({ programs, events: pub, lessons }, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=600" } });
}
