import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";
import { telegramLoginTokenHash } from "@/lib/server/telegramAccount";
import { verifyLoginWidget, verifyWebAppInitData, type TgUser } from "@/lib/server/telegramAuth";

// Вход через Telegram: сайт (Login Widget) и мини-приложение (initData).
// После проверки подписи создаём/находим пользователя Supabase и выдаём одноразовый токен входа.
const body = z.union([
  z.object({ mode: z.literal("widget"), data: z.record(z.string(), z.union([z.string(), z.number()])) }),
  z.object({ mode: z.literal("webapp"), initData: z.string().max(4096) }),
]);

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":tglogin", 30).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const db = supabaseAdmin();
  if (!token || !db) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const tg: TgUser | null = parsed.data.mode === "widget" ? verifyLoginWidget(parsed.data.data, token) : verifyWebAppInitData(parsed.data.initData, token);
  if (!tg?.id) return NextResponse.json({ error: "bad_signature" }, { status: 401 });

  const tokenHash = await telegramLoginTokenHash(db, tg);
  if (!tokenHash) return NextResponse.json({ error: "auth_failed" }, { status: 500 });
  return NextResponse.json({ tokenHash });
}
