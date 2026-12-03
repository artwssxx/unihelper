import { NextResponse } from "next/server";
import { isFactField } from "@/lib/catalogFacts";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Факты каталога (catalog_facts, миграция 0027): о вузе (?id=<uuid>) и о стране (?country=XX) — с источником и ссылкой.
// Только поля из словаря lib/catalogFacts.ts; записи, помеченные админом «есть вопросы», не показываем.

const COLS = "entity_type, entity_id, field, value, unit, as_of, source_id, source_url, note, verification_status, data_sources(name, license)";

export async function GET(req: Request) {
  if (!takeQuota(clientKey(req) + ":unifacts", 600).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id");
  const country = sp.get("country")?.toUpperCase() ?? null;
  const okId = id && /^[0-9a-f-]{36}$/i.test(id);
  const okCountry = country && /^[A-Z]{2}$/.test(country);
  if (!okId && !okCountry) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ institution: [], country: [] });
  const q = (type: "institution" | "country", eid: string) =>
    db.from("catalog_facts").select(COLS).eq("entity_type", type).eq("entity_id", eid).neq("review_status", "flagged").order("field").limit(200);
  const [inst, ctry] = await Promise.all([okId ? q("institution", id!) : null, okCountry ? q("country", country!) : null]);
  const clean = (rows: unknown[] | null | undefined) =>
    ((rows ?? []) as Record<string, unknown>[])
      .filter((r) => isFactField(String(r.field)))
      .map((r) => {
        const src = (Array.isArray(r.data_sources) ? r.data_sources[0] : r.data_sources) as { name?: string; license?: string } | null;
        return {
          field: r.field, value: r.value, unit: r.unit, as_of: r.as_of, source_id: r.source_id, source_url: r.source_url, note: r.note,
          unverified: r.verification_status !== "verified", source_name: src?.name ?? r.source_id, license: src?.license ?? null,
        };
      });
  return NextResponse.json({ institution: clean(inst?.data), country: clean(ctry?.data) }, { headers: { "cache-control": "public, max-age=600" } });
}
