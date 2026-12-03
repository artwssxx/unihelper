import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/adminAuth";
import { supabaseAdmin } from "@/lib/server/supabase";

// Загрузка картинки из админки: фото команды (папка team/) и обложки ивентов (covers/) — публичное хранилище сайта.
// До 4 МБ: больше Vercel не пропускает в теле запроса.
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_storage" }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const f = form?.get("file");
  if (!(f instanceof File) || !TYPES[f.type] || f.size > 4_000_000) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const folder = form?.get("folder") === "covers" ? "covers" : "team";
  const name = `${folder}/${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}-${randomBytes(4).toString("hex")}.${TYPES[f.type]}`;
  const { error } = await db.storage.from("event-covers").upload(name, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
  if (error) {
    console.error("[admin-upload]", error.message);
    return NextResponse.json({ error: "upload_failed" }, { status: 500 });
  }
  return NextResponse.json({ url: db.storage.from("event-covers").getPublicUrl(name).data.publicUrl });
}
