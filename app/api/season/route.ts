import { NextResponse } from "next/server";
import { getSeason } from "@/lib/server/season";

// Публично: включено ли зимнее оформление. Кешируется на CDN на 30 с (+30 с старого ответа, пока обновляется) — переключение в админке доходит до всех не дольше чем за минуту.
export const dynamic = "force-dynamic";

export async function GET() {
  const season = await getSeason();
  return NextResponse.json(season, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=30" } });
}
