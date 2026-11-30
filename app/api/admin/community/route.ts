import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/server/adminAuth";
import { applyReport, reportPreview as preview } from "@/lib/server/moderation";
import { supabaseAdmin } from "@/lib/server/supabase";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ reports: null, orgs: null });
  const { data: reports } = await db.from("community_reports").select("id,target_type,target_id,reason,status,created_at").order("created_at", { ascending: false }).limit(100);
  const withPreview = await Promise.all(
    (reports ?? []).map(async (r) => ({ ...r, target: await preview(db, { type: r.target_type, id: r.target_id }) })),
  );
  const { data: orgs } = await db.from("community_orgs").select("id,slug,name,kind,city,description,verified,hidden,created_at").order("created_at", { ascending: false }).limit(100);
  const [{ count: people }, { count: posts }, { count: messages }] = await Promise.all([
    db.from("community_profiles").select("user_id", { count: "exact", head: true }),
    db.from("community_posts").select("id", { count: "exact", head: true }),
    db.from("community_messages").select("id", { count: "exact", head: true }),
  ]);
  return NextResponse.json({ reports: withPreview, orgs: orgs ?? [], stats: { people: people ?? 0, posts: posts ?? 0, messages: messages ?? 0 } });
}

const body = z.union([
  z.object({ reportId: z.string().uuid(), action: z.enum(["hide", "dismiss", "restore"]) }),
  z.object({ orgId: z.string().uuid(), action: z.enum(["verify", "unverify", "hide-org", "show-org"]) }),
]);

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_database" }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const p = parsed.data;

  if ("orgId" in p) {
    const patch = p.action === "verify" ? { verified: true } : p.action === "unverify" ? { verified: false } : { hidden: p.action === "hide-org" };
    await db.from("community_orgs").update(patch).eq("id", p.orgId);
    return NextResponse.json({ ok: true });
  }

  if (!(await applyReport(db, p.reportId, p.action))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
