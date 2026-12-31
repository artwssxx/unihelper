import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/adminAuth";
import { supabaseAdmin } from "@/lib/server/supabase";

// Заявки «Добавить свой MUN» для админки: список и смена статуса (new → added / rejected).
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ items: [] });
  const { data } = await db.from("mun_submissions").select("*").order("created_at", { ascending: false }).limit(100);
  return NextResponse.json({ items: data ?? [] });
}

export async function PATCH(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { id?: string; status?: string } | null;
  if (!b?.id || !["new", "added", "rejected"].includes(b.status ?? "")) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const db = supabaseAdmin();
  if (db) await db.from("mun_submissions").update({ status: b.status }).eq("id", b.id);
  return NextResponse.json({ ok: true });
}
