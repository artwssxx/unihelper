import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/adminAuth";
import { supabaseAdmin } from "@/lib/server/supabase";
import { sniffType } from "@/lib/eventForms";

// Загрузка из админки в публичное хранилище сайта: фото команды (team/), обложки ивентов (covers/) и документы
// организатора к форме заявки — оферта, регламент (docs/, PDF или картинка). До 4 МБ: больше Vercel не пропускает.
// Тип файла — по первым байтам, не по имени.
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const FOLDERS = ["covers", "team", "docs", "muns"] as const;

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_storage" }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const f = form?.get("file");
  if (!(f instanceof File) || f.size > 4_000_000) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const folder = FOLDERS.find((x) => x === form?.get("folder")) ?? "team";
  const bytes = Buffer.from(await f.arrayBuffer());
  const type = sniffType(new Uint8Array(bytes));
  // PDF — только для документов; фото и обложки — только картинки.
  if (!type || (type === "application/pdf" && folder !== "docs")) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const name = `${folder}/${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}-${randomBytes(4).toString("hex")}.${TYPES[type]}`;
  const { error } = await db.storage.from("event-covers").upload(name, bytes, { contentType: type, upsert: false });
  if (error) {
    console.error("[admin-upload]", error.message);
    return NextResponse.json({ error: "upload_failed" }, { status: 500 });
  }
  return NextResponse.json({ url: db.storage.from("event-covers").getPublicUrl(name).data.publicUrl });
}
