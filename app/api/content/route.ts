import { NextResponse } from "next/server";
import { getContent } from "@/lib/server/contentStore";
import type { EventItem } from "@/lib/content/events";
import type { Lesson } from "@/lib/content/lessons";
import { publicQuestion } from "@/lib/quiz";

// Итоговый контент для сайта: значения из кода + правки из админки.
// Кеш на CDN Vercel на минуту (и до 10 минут отдаём прежнюю версию, пока обновляется): правки появятся максимум через минуту.
export async function GET() {
  const [programs, events, lessons] = await Promise.all([getContent("programs"), getContent("events"), getContent("lessons")]);
  // Владелец заявок (Telegram) — служебное поле: на сайт не отдаём.
  const pub = (events as EventItem[]).map((e) => (e.application ? { ...e, application: { ...e.application, owner: undefined } } : e));
  // Вопросы уроков проверяет сервер (/api/lessons) — ответы наружу не отдаём, только условия (нужны для счётчиков).
  const lessonsPub = (lessons as Lesson[]).map((l) => (l.questions?.length ? { ...l, questions: l.questions.map((q) => publicQuestion(q)) } : l));
  return NextResponse.json({ programs, events: pub, lessons: lessonsPub }, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=600" } });
}
