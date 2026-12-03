import "server-only";
import { supabaseAdmin } from "./supabase";

// Админка каталога данных: обзор источников и запусков, полнота по странам, очередь допроверки.
// Допроверка меняет только review_status / review_note — сами данные правятся повторным импортом.

export const REVIEW_KINDS = ["sources", "scholarships", "institutions", "programs", "facts", "deadlines"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];
export type ReviewStatus = "pending" | "approved" | "flagged";

const TABLE: Record<ReviewKind, string> = { sources: "data_sources", scholarships: "scholarships", institutions: "institutions", programs: "catalog_programs", facts: "catalog_facts", deadlines: "catalog_deadlines" };

function db() {
  const c = supabaseAdmin();
  if (!c) throw new Error("no_db");
  return c;
}

/** Число строк таблицы, по желанию — с одним условием на статус допроверки. */
async function count(table: string, review?: ReviewStatus) {
  const q = db().from(table).select("*", { count: "exact", head: true });
  const { count: n } = review ? await q.eq("review_status", review) : await q;
  return n ?? 0;
}

export async function catalogOverview() {
  const [sources, runs, coverage] = await Promise.all([
    db().from("data_sources").select("id, name, publisher, url, geography, license, commercial_use, redistribution, rag_use, training_use, status, priority, http_status, verification_status, review_status, review_note, verified_at").order("priority", { ascending: true, nullsFirst: false }).limit(200),
    db().from("ingestion_runs").select("id, source_id, status, started_at, finished_at, counters, error_summary").order("started_at", { ascending: false }).limit(20),
    db().from("catalog_coverage").select("*").order("institutions", { ascending: false }).limit(60),
  ]);
  const totals = {
    institutions: await count("institutions"),
    institutionsPending: await count("institutions", "pending"),
    institutionsFlagged: await count("institutions", "flagged"),
    scholarships: await count("scholarships"),
    scholarshipsPending: await count("scholarships", "pending"),
    deadlines: await count("catalog_deadlines"),
    admissionStats: await count("admission_statistics"),
    costs: await count("catalog_costs"),
    programs: await count("catalog_programs"),
    programsPending: await count("catalog_programs", "pending"),
    facts: await count("catalog_facts"),
    factsPending: await count("catalog_facts", "pending"),
    evidence: await count("field_evidence"),
  };
  return { sources: sources.data ?? [], runs: runs.data ?? [], coverage: coverage.data ?? [], totals };
}

export type QueueFilter = { status: ReviewStatus | "all"; q?: string; country?: string; source?: string };

/** Условия очереди — одни и те же для показа и для «одобрить всё по фильтру». */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilter(kind: ReviewKind, q: any, f: QueueFilter) {
  if (f.status !== "all") q = q.eq("review_status", f.status);
  const term = f.q?.trim().replace(/[%,()]/g, " ");
  if (term) q = kind === "deadlines" ? q.ilike("entity_id", `%${term}%`) : kind === "facts" ? q.ilike("field", `%${term}%`) : q.ilike("name", `%${term}%`);
  const cc = f.country?.trim().toUpperCase();
  if (cc && /^[A-Z]{2}$/.test(cc)) {
    if (kind === "institutions" || kind === "programs") q = q.eq("country_code", cc);
    if (kind === "scholarships") q = q.eq("host_country", cc);
    if (kind === "facts") q = q.eq("entity_type", "country").eq("entity_id", cc);
  }
  if (f.source && /^[a-z0-9_]{2,60}$/.test(f.source) && (kind === "institutions" || kind === "programs" || kind === "facts")) q = q.eq("source_id", f.source);
  return q;
}

export async function reviewQueue(kind: ReviewKind, opts: QueueFilter & { page?: number }) {
  const size = 30;
  const from = (opts.page ?? 0) * size;
  const cols: Record<ReviewKind, string> = {
    sources: "id, name, publisher, url, license, commercial_use, redistribution, rag_use, training_use, status, http_status, limitations, verification_status, review_status, review_note, verified_at",
    scholarships: "id, provider, name, host_country, degree_levels, official_url, apply_url, summary, uz_eligible, tuition_coverage, living_coverage, travel_coverage, amount_text, verification_status, review_status, review_note, verified_at",
    institutions: "id, ror_id, name, country_code, city, website, domains, source_id, verification_status, review_status, review_note, verified_at",
    facts: "id, entity_type, entity_id, field, value, unit, as_of, source_id, source_url, excerpt, note, verification_status, review_status, review_note, verified_at",
    programs: "id, name, institution_name, country_code, city, degree_level, field, official_url, tuition_min, currency, tuition_note, academic_year, source_id, extra, verification_status, review_status, review_note, verified_at",
    deadlines: "id, entity_type, entity_id, cycle, deadline_type, opens_at, closes_at, date_precision, status, note, source_url, verification_status, review_status, verified_at",
  };
  let q = applyFilter(kind, db().from(TABLE[kind]).select(cols[kind], { count: "exact" }), opts);
  q = kind === "deadlines" ? q.order("closes_at", { ascending: true, nullsFirst: false }) : kind === "facts" ? q.order("entity_id").order("field") : q.order("name", { ascending: true });
  const { data, count: total, error } = await q.range(from, from + size - 1);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  // Доказательства и сроки стипендий — рядом с записью, чтобы проверить не уходя со страницы.
  let evidence: Record<string, unknown>[] = [];
  let deadlines: Record<string, unknown>[] = [];
  if (kind === "scholarships" && rows.length) {
    const ids = rows.map((r) => r.id as string);
    const [ev, dl] = await Promise.all([
      db().from("field_evidence").select("entity_id, field, source_url, value, excerpt, verified_at").eq("entity_type", "scholarship").in("entity_id", ids),
      db().from("catalog_deadlines").select("entity_id, cycle, deadline_type, opens_at, closes_at, date_precision, status, note, source_url").eq("entity_type", "scholarship").in("entity_id", ids),
    ]);
    evidence = ev.data ?? [];
    deadlines = dl.data ?? [];
  }
  // Факты о вузах: название вуза рядом с id.
  if (kind === "facts" && rows.length) {
    const ids = [...new Set(rows.filter((r) => r.entity_type === "institution").map((r) => r.entity_id as string))];
    if (ids.length) {
      const inst = await db().from("institutions").select("id, name, country_code").in("id", ids);
      const byId = new Map((inst.data ?? []).map((i) => [i.id as string, i]));
      for (const r of rows) if (r.entity_type === "institution") r.institution = byId.get(r.entity_id as string) ?? null;
    }
  }
  if (kind === "institutions" && rows.length) {
    const ids = rows.map((r) => r.id as string);
    const st = await db().from("admission_statistics").select("institution_id, acceptance_rate, sat_25, sat_75, enrolled").in("institution_id", ids);
    const byId = new Map((st.data ?? []).map((s) => [s.institution_id as string, s]));
    for (const r of rows) r.stats = byId.get(r.id as string) ?? null;
  }
  return { rows, total: total ?? 0, page: opts.page ?? 0, size, evidence, deadlines };
}

/** «Одобрить всё по фильтру»: меняет статус у всех записей, подходящих под те же условия, что видит админ в очереди. */
export async function setReviewWhere(kind: ReviewKind, f: QueueFilter, status: ReviewStatus): Promise<number> {
  const patch: Record<string, unknown> = { review_status: status };
  const { error, count: n } = await applyFilter(kind, db().from(TABLE[kind]).update(patch, { count: "exact" }), f);
  if (error) throw new Error(error.message);
  return n ?? 0;
}

export async function setReview(kind: ReviewKind, ids: string[], status: ReviewStatus, note: string | null) {
  if (!ids.length) return 0;
  const patch: Record<string, unknown> = { review_status: status };
  if (kind !== "deadlines") patch.review_note = note;
  const { error, count: n } = await db().from(TABLE[kind]).update(patch, { count: "exact" }).in("id", ids.slice(0, 500));
  if (error) throw new Error(error.message);
  return n ?? 0;
}
