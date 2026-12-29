import { NextResponse } from "next/server";
import { z } from "zod";
import { REPORT_LIMITS, scrubReport, scrubScreen } from "@/lib/appReport";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Ошибки приложения для телефона: без пользователя, без устройства, текст чистится от личных данных ещё раз здесь.
const body = z.object({
  version: z.string().max(40).default(""),
  platform: z.string().max(40).default(""),
  screen: z.string().max(400).default(""),
  fatal: z.boolean().default(false),
  message: z.string().min(1).max(4000),
  stack: z.string().max(20000).default(""),
});

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":app-report", 30).ok) return NextResponse.json({ ok: false }, { status: 429 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ ok: false }, { status: 503 });
  const d = p.data;
  const row = {
    app_version: d.version.replace(/[^0-9a-z.+-]/gi, "").slice(0, REPORT_LIMITS.version),
    platform: d.platform.replace(/[^a-z]/gi, "").slice(0, 20),
    screen: scrubScreen(d.screen),
    fatal: d.fatal,
    message: scrubReport(d.message, REPORT_LIMITS.message),
    stack: scrubReport(d.stack, REPORT_LIMITS.stack),
  };
  const { error } = await db.from("app_errors").insert(row);
  if (error) console.error("[app report]", error.message);
  return NextResponse.json({ ok: !error });
}
