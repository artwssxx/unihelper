import { NextResponse } from "next/server";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";

// Программы вуза из национальных баз (Parcoursup, Mon Master, CRICOS, College Scorecard) для «Подробнее» в «Все вузы мира».
// Только чтение каталога; данные официальные, ИИ не участвует. Уровень и поиск — фильтры, до 40 строк на страницу.

const LEVELS = ["foundation", "bachelor", "master", "phd", "other"] as const;
const COLS = "id, name, degree_level, field, city, languages, duration_months, study_mode, official_url, tuition_min, tuition_max, currency, tuition_note, academic_year, source_id, extra, data_sources(name, license)";

export async function GET(req: Request) {
  if (!takeQuota(clientKey(req) + ":uniprogs", 600).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });
  const level = LEVELS.find((l) => l === sp.get("level")) ?? null;
  const q = (sp.get("q") ?? "").trim().replace(/[%,()]/g, " ").slice(0, 60);
  const page = Math.max(0, Number(sp.get("page")) || 0);
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ items: [], total: 0, levels: {} });

  let query = db.from("catalog_programs").select(COLS, { count: "exact" }).eq("institution_id", id);
  if (level) query = query.eq("degree_level", level);
  if (q) query = query.ilike("name", `%${q}%`);
  const head = (l: string) => db.from("catalog_programs").select("id", { count: "exact", head: true }).eq("institution_id", id).eq("degree_level", l);
  const [list, ...counts] = await Promise.all([query.order("degree_level").order("name").range(page * 40, page * 40 + 39), ...LEVELS.map(head)]);
  if (list.error) return NextResponse.json({ error: "failed" }, { status: 500 });
  const levels = Object.fromEntries(LEVELS.map((l, i) => [l, counts[i].count ?? 0]).filter(([, n]) => Number(n) > 0));
  return NextResponse.json({ items: list.data ?? [], total: list.count ?? 0, page, levels }, { headers: { "cache-control": "public, max-age=600" } });
}
