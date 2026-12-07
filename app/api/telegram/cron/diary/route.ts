import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendDiaryReminders } from "@/lib/server/tgSchool";
import { botTick } from "@/lib/server/tgTick";

export const maxDuration = 60;

// Напоминание об уроках на завтра (Vercel Cron, около 19:00 по Ташкенту). Authorization: Bearer <CRON_SECRET>.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const reminders = await sendDiaryReminders();
  // Заодно — итоги розыгрышей, капча и рассылки, если ботом давно никто не пользовался.
  await botTick(true).catch(() => undefined);
  return NextResponse.json(reminders);
}
