import { NextResponse } from "next/server";
import { AVATAR_UPLOAD, AVATAR_UPLOAD_MAX } from "@/lib/avatars";
import { getUser } from "@/lib/server/auth";
import { removeUploads, uploadAvatar } from "@/lib/server/avatarUpload";
import { supabaseAdmin } from "@/lib/server/supabase";

// Своё фото в аватаре: POST — загрузить (multipart, поле file), DELETE — удалить своё фото.
// Проверка ИИ и пересборка картинки — lib/server/avatarUpload.ts.
export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_database" }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "no_file", message: "Выбери фото." }, { status: 400 });
  if (file.size > AVATAR_UPLOAD_MAX) return NextResponse.json({ error: "too_big", message: "Фото больше 5 МБ — выбери поменьше." }, { status: 413 });
  const r = await uploadAvatar(db, user.id, new Uint8Array(await file.arrayBuffer()));
  if (!r.ok) return NextResponse.json({ error: r.error, message: r.message }, { status: r.status });
  return NextResponse.json({ ok: true, choice: AVATAR_UPLOAD, avatar: r.url, upload: r.url });
}

export async function DELETE(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_database" }, { status: 503 });
  const { data } = await db.from("user_state").select("avatar").eq("user_id", user.id).maybeSingle();
  const patch = { avatar_upload: null, ...((data as { avatar?: string | null } | null)?.avatar === AVATAR_UPLOAD ? { avatar: null } : {}) };
  const { error } = await db.from("user_state").update(patch).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "db", message: "Не получилось удалить фото." }, { status: 503 });
  await removeUploads(db, user.id);
  return NextResponse.json({ ok: true });
}
