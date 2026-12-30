import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Удаление аккаунта самим учеником. Связанные таблицы удаляются каскадом (user_state, портфолио, монеты,
// родители, сессии eMaktab/EMIS, билеты, сертификаты, комьюнити, заявки на ивенты, уведомления); сообщения в чатах и файлы заявок
// удаляем явно,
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
  // Файлы заявок на ивенты (чеки, документы) — в закрытом хранилище по папкам <ивент>/<ученик>; строки заявок уйдут каскадом.
  const { data: apps } = await db.from("event_applications").select("files").eq("user_id", user.id);
  const paths = (apps ?? []).flatMap((a) => ((a.files ?? []) as { path: string }[]).map((f) => f.path));
  if (paths.length) await db.storage.from("event-receipts").remove(paths);
  // Скриншоты обращений в поддержку — папка <ученик> в support-files (обращения уйдут каскадом).
  const { data: shots } = await db.storage.from("support-files").list(user.id, { limit: 100 });
  if (shots?.length) await db.storage.from("support-files").remove(shots.map((f) => `${user.id}/${f.name}`));
  // Своё фото в аватаре — папка <ученик> в avatars.
  const { data: pics } = await db.storage.from("avatars").list(user.id, { limit: 100 });
  if (pics?.length) await db.storage.from("avatars").remove(pics.map((f) => `${user.id}/${f.name}`));
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[account-delete]", error.message);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
