import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Удаление аккаунта самим учеником. Связанные таблицы удаляются каскадом (user_state, портфолио, монеты,
// родители, сессии eMaktab/EMIS, билеты, сертификаты, комьюнити); сообщения в чатах удаляем явно,
// оплаты и отзывы остаются без привязки к человеку.
const body = z.object({ confirm: z.literal("удалить") });

export async function DELETE(req: Request) {
  if (!takeQuota(clientKey(req) + ":account-delete", 5).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "confirm_required" }, { status: 400 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_db" }, { status: 503 });
  await db.from("community_messages").delete().eq("user_id", user.id);
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[account-delete]", error.message);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
