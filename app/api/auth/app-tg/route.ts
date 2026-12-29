import { NextResponse } from "next/server";
import { z } from "zod";
import { appLoginLink } from "@/lib/appLogin";
import { createAppLogin, pollAppLogin } from "@/lib/server/appLogin";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Вход в приложение для телефона через Telegram-бота: create — новый запрос и ссылка на бота; poll — подтвердил ли ученик.
const body = z.union([
  z.object({ action: z.literal("create") }),
  z.object({ action: z.literal("poll"), id: z.string().max(40), secret: z.string().min(20).max(80) }),
]);

export async function POST(req: Request) {
  const db = supabaseAdmin();
  const bot = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, "");
  if (!db || !bot || !process.env.TELEGRAM_BOT_TOKEN) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const noStore = { headers: { "cache-control": "no-store" } };

  if (parsed.data.action === "create") {
    if (!takeQuota(clientKey(req) + ":app-tg", 20).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const r = await createAppLogin(db);
    if (!r) return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ id: r.id, secret: r.secret, expiresAt: r.expiresAt, link: appLoginLink(bot, r.id) }, noStore);
  }
  if (!takeQuota(`app-tg-poll:${parsed.data.id}`, 400).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const r = await pollAppLogin(db, parsed.data.id, parsed.data.secret);
  return NextResponse.json(r, { status: r.status === "error" ? 500 : 200, ...noStore });
}
