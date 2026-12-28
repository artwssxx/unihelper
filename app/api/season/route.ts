import { NextResponse } from "next/server";
import { getSeason } from "@/lib/server/season";

// Публично: включено ли зимнее оформление. Кешируется на CDN на минуту — переключение в админке доходит до всех за ~1 мин.
export const dynamic = "force-dynamic";

export async function GET() {
  const season = await getSeason();
  return NextResponse.json(season, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" } });
}
