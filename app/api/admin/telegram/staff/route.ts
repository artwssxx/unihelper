import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/server/adminAuth";
import { supabaseAdmin } from "@/lib/server/supabase";
import { setStaffCommands } from "@/lib/server/tgStaff";
import { parseWho } from "@/lib/telegram/staff";

// Команда Telegram-бота: админы и модераторы. Выдаются здесь, по Telegram ID или @username.

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ staff: [], actions: [] });
  const [{ data: staff }, { data: actions }] = await Promise.all([
    db.from("bot_staff").select("id,telegram_id,username,role,label,added_by,created_at").order("role").order("created_at"),
    db.from("bot_actions").select("telegram_id,role,action,ref,at").order("at", { ascending: false }).limit(30),
  ]);
  return NextResponse.json({ staff: staff ?? [], actions: actions ?? [] });
}

const add = z.object({ who: z.string().min(2).max(40), role: z.enum(["admin", "moderator"]), label: z.string().max(80).default("") });

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = add.safeParse(await req.json().catch(() => null));
  const who = parsed.success ? parseWho(parsed.data.who) : null;
  if (!parsed.success || !who) return NextResponse.json({ error: "invalid", message: "Укажите числовой Telegram ID или @username." }, { status: 400 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_database" }, { status: 503 });
  const key: Record<string, string | number> = "telegramId" in who ? { telegram_id: who.telegramId } : { username: who.username };
  const { data: exists } = await db.from("bot_staff").select("id").match(key).maybeSingle();
  const row: Record<string, unknown> = { ...key, role: parsed.data.role, label: parsed.data.label, added_by: "admin-panel" };
  const { error } = exists ? await db.from("bot_staff").update(row).eq("id", exists.id) : await db.from("bot_staff").insert(row);
  if (error) return NextResponse.json({ error: "db_error" }, { status: 500 });
  if ("telegramId" in who) await setStaffCommands(who.telegramId, parsed.data.role);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_database" }, { status: 503 });
  const { data } = await db.from("bot_staff").delete().eq("id", id).select("telegram_id").maybeSingle();
  if (data?.telegram_id) await setStaffCommands(data.telegram_id as number, null);
  return NextResponse.json({ ok: true });
}
