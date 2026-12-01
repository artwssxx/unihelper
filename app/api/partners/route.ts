import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";
import { notifyAdmins } from "@/lib/server/telegram";

// Заявка партнёра (школа, вуз, организатор): сохраняем и сообщаем команде в Telegram.
const KIND = { school: "Школа или лицей", university: "Вуз", organizer: "Организатор ивентов", other: "Другое" } as const;
const body = z.object({
  kind: z.enum(["school", "university", "organizer", "other"]),
  org: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(80),
  contact: z.string().trim().min(5).max(120),
  message: z.string().trim().max(1000).default(""),
  consent: z.literal(true),
});

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":partner", 5).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { kind, org, name, contact, message } = parsed.data;
  const db = supabaseAdmin();
  if (db) {
    const { error } = await db.from("partner_requests").insert({ kind, org, name, contact, message });
    if (error) {
      console.error("[partners]", error.message);
      return NextResponse.json({ error: "db_error" }, { status: 500 });
    }
  }
  await notifyAdmins([`Заявка партнёра: ${KIND[kind]}`, `Организация: ${org}`, `Имя: ${name}`, `Контакт: ${contact}`, message ? `Сообщение: ${message}` : null].filter(Boolean).join("\n"));
  return NextResponse.json({ ok: true });
}
