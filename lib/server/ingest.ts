import "server-only";
import { supabaseAdmin } from "./supabase";
import { chunked } from "@/lib/ingest/normalize";
import type { NormalizedInstitution } from "@/lib/ingest/ror";

// Запись каталога данных (миграция 0024): источники, запуски импорта, вузы, статистика, стоимость, стипендии.
// Статусы допроверки (review_status) ставит только админка: повторный импорт их не сбрасывает —
// новые строки получают значения по умолчанию (verified / pending), у существующих эти поля не трогаем.

function db() {
  const c = supabaseAdmin();
  if (!c) throw new Error("Нет NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  return c;
}

function check<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
}

export type SourceRow = { id: string; name: string } & Record<string, unknown>;
const REVIEW_FIELDS = ["verification_status", "review_status", "review_note"] as const;

/** Источник: новый — целиком, существующий — без полей допроверки. */
export async function upsertSources(rows: SourceRow[]): Promise<{ inserted: number; updated: number }> {
  const ids = rows.map((r) => r.id);
  const existing = new Set((check(await db().from("data_sources").select("id").in("id", ids), "data_sources select") ?? []).map((x: { id: string }) => x.id));
  const fresh = rows.filter((r) => !existing.has(r.id));
  const old = rows.filter((r) => existing.has(r.id)).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !(REVIEW_FIELDS as readonly string[]).includes(k))));
  if (fresh.length) check(await db().from("data_sources").insert(fresh), "data_sources insert");
  for (const r of old) check(await db().from("data_sources").update({ ...r, updated_at: new Date().toISOString() }).eq("id", r.id as string), "data_sources update");
  return { inserted: fresh.length, updated: old.length };
}

/** Минимальная запись источника, если его ещё нет (полную карточку даёт аудит — docs/data-sources/sources_catalog.json). */
export async function ensureSource(row: SourceRow) {
  check(await db().from("data_sources").upsert(row, { onConflict: "id", ignoreDuplicates: true }), "data_sources ensure");
}

export async function recordRelease(sourceId: string, r: { version: string; released_at?: string | null; url?: string | null; checksum?: string | null; records?: number | null }): Promise<string> {
  const data = check(await db().from("source_releases").insert({ source_id: sourceId, ...r }).select("id").single(), "source_releases");
  return (data as { id: string }).id;
}

export async function startRun(sourceId: string, releaseId: string | null): Promise<string> {
  const data = check(await db().from("ingestion_runs").insert({ source_id: sourceId, release_id: releaseId, status: "running" }).select("id").single(), "ingestion_runs start");
  return (data as { id: string }).id;
}

export async function finishRun(id: string, status: "ok" | "partial" | "failed", counters: Record<string, number>, error?: string | null) {
  check(await db().from("ingestion_runs").update({ status, counters, error_summary: error ?? null, finished_at: new Date().toISOString() }).eq("id", id), "ingestion_runs finish");
}

export async function updateReleaseCount(id: string, records: number) {
  check(await db().from("source_releases").update({ records }).eq("id", id), "source_releases count");
}

/** Вузы ROR: upsert по ror_id, синонимы и внешние ID — только добавляются, без дублей. Возвращает ror_id → uuid. */
export async function upsertInstitutions(batch: NormalizedInstitution[], verifiedAt: string): Promise<Map<string, string>> {
  const rows = batch.map((b) => ({ ...b.row, verified_at: verifiedAt, updated_at: new Date().toISOString() }));
  const saved = check(await db().from("institutions").upsert(rows, { onConflict: "ror_id" }).select("id, ror_id"), "institutions upsert") as { id: string; ror_id: string }[];
  const map = new Map(saved.map((s) => [s.ror_id, s.id]));
  // Синонимы ROR только добавляем: удаление стёрло бы названия из других источников (ETER, Минвуз, местные названия).
  const aliases = batch.flatMap((b) => {
    const id = map.get(b.row.ror_id);
    const seen = new Set<string>();
    return id ? b.aliases.filter((a) => !seen.has(a.alias) && seen.add(a.alias)).map((a) => ({ institution_id: id, ...a })) : [];
  });
  for (const part of chunked(aliases, 1000)) check(await db().from("institution_aliases").upsert(part, { onConflict: "institution_id,alias", ignoreDuplicates: true }), "aliases upsert");
  const extIds = batch.flatMap((b) => {
    const id = map.get(b.row.ror_id);
    return id ? [{ institution_id: id, namespace: "ror", value: b.row.ror_id }, ...b.ids.map((x) => ({ institution_id: id, ...x }))] : [];
  });
  const uniq = [...new Map(extIds.map((x) => [`${x.namespace}:${x.value}`, x])).values()];
  for (const part of chunked(uniq, 1000)) check(await db().from("institution_ids").upsert(part, { onConflict: "namespace,value", ignoreDuplicates: true }), "institution_ids upsert");
  return map;
}

export type InstitutionLite = { id: string; name: string; city: string | null; website: string | null; domains: string[] };

/** Все вузы страны (постранично) — для сопоставления с национальными выгрузками. */
export async function institutionsOf(country: string): Promise<InstitutionLite[]> {
  const out: InstitutionLite[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await db().from("institutions").select("id, name, city, website, domains").eq("country_code", country).range(from, from + 999), "institutions select") as InstitutionLite[];
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}

/** Синонимы вузов страны (для сопоставления по названию). */
export async function aliasesOf(ids: string[]): Promise<{ institution_id: string; alias: string }[]> {
  const out: { institution_id: string; alias: string }[] = [];
  // База отдаёт не больше 1000 строк за запрос: у части вузов десятки синонимов — читаем постранично.
  for (const part of chunked(ids, 300)) {
    for (let from = 0; ; from += 1000) {
      const page = check(await db().from("institution_aliases").select("institution_id, alias").in("institution_id", part).order("institution_id").order("alias").range(from, from + 999), "aliases select") as { institution_id: string; alias: string }[];
      out.push(...page);
      if (page.length < 1000) break;
    }
  }
  return out;
}

/** Внешние ID одного пространства (ipeds, opeid…) → uuid вуза. */
export async function idsOf(namespace: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (let from = 0; ; from += 1000) {
    const page = check(await db().from("institution_ids").select("institution_id, value").eq("namespace", namespace).range(from, from + 999), "institution_ids select") as { institution_id: string; value: string }[];
    for (const r of page) map.set(r.value, r.institution_id);
    if (page.length < 1000) break;
  }
  return map;
}

/** Вуз, которого нет в ROR (например, из College Scorecard). */
export async function insertInstitution(row: Record<string, unknown>): Promise<string> {
  const data = check(await db().from("institutions").insert(row).select("id").single(), "institution insert");
  return (data as { id: string }).id;
}

export async function addInstitutionIds(rows: { institution_id: string; namespace: string; value: string }[]) {
  for (const part of chunked(rows, 1000)) check(await db().from("institution_ids").upsert(part, { onConflict: "namespace,value", ignoreDuplicates: true }), "institution_ids add");
}

export async function upsertAdmissionStats(rows: Record<string, unknown>[]) {
  for (const part of chunked(rows, 500)) check(await db().from("admission_statistics").upsert(part, { onConflict: "institution_id,source_id,reporting_year,applicant_category" }), "admission_statistics upsert");
}

export async function upsertCosts(rows: Record<string, unknown>[]) {
  // Уникальность — (institution_id, program_id, source_id, academic_year, applicant_category, cost_type) с NULLS NOT DISTINCT:
  // старые строки источника по этим вузам удаляем и вставляем заново (проще, чем upsert с NULL в ключе).
  const bySource = new Map<string, Set<string>>();
  for (const r of rows) {
    const s = bySource.get(r.source_id as string) ?? new Set<string>();
    s.add(r.institution_id as string);
    bySource.set(r.source_id as string, s);
  }
  for (const [source, ids] of bySource) {
    for (const part of chunked([...ids], 300)) check(await db().from("catalog_costs").delete().eq("source_id", source).is("program_id", null).in("institution_id", part), "catalog_costs delete");
  }
  for (const part of chunked(rows, 500)) check(await db().from("catalog_costs").insert(part), "catalog_costs insert");
}

/** Стипендии: карточка (без полей допроверки у существующих), сроки и доказательства перезаписываются. */
export async function upsertScholarship(row: Record<string, unknown>, deadlines: Record<string, unknown>[], evidence: Record<string, unknown>[]) {
  const id = row.id as string;
  const exists = (check(await db().from("scholarships").select("id").eq("id", id), "scholarships select") as unknown[]).length > 0;
  if (exists) {
    const upd = Object.fromEntries(Object.entries(row).filter(([k]) => !(REVIEW_FIELDS as readonly string[]).includes(k)));
    check(await db().from("scholarships").update({ ...upd, updated_at: new Date().toISOString() }).eq("id", id), "scholarships update");
  } else {
    check(await db().from("scholarships").insert(row), "scholarships insert");
  }
  check(await db().from("catalog_deadlines").delete().eq("entity_type", "scholarship").eq("entity_id", id), "deadlines delete");
  if (deadlines.length) check(await db().from("catalog_deadlines").insert(deadlines.map((d) => ({ ...d, entity_type: "scholarship", entity_id: id }))), "deadlines insert");
  check(await db().from("field_evidence").delete().eq("entity_type", "scholarship").eq("entity_id", id), "evidence delete");
  if (evidence.length) check(await db().from("field_evidence").insert(evidence.map((e) => ({ ...e, entity_type: "scholarship", entity_id: id }))), "evidence insert");
}

/** Вузы каталога по ROR ID (короткий вид, «00mfpxb84») → id. */
export async function institutionsByRor(rors: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const part of chunked([...new Set(rors)], 300)) {
    const rows = check(await db().from("institutions").select("id, ror_id").in("ror_id", part), "institutions by ror") as { id: string; ror_id: string }[];
    for (const r of rows) map.set(r.ror_id, r.id);
  }
  return map;
}

/**
 * Программы национальных баз: upsert по external_key. Поля допроверки не передаём — у существующих строк они сохраняются,
 * новые получают значения по умолчанию (verified / pending).
 */
export async function upsertPrograms(rows: Record<string, unknown>[], onBatch?: (done: number) => void, batch = 200): Promise<number> {
  let n = 0;
  // По 200 строк: пачки по 500 под нагрузкой упирались в statement timeout.
  for (const part of chunked(rows, batch)) {
    check(await db().from("catalog_programs").upsert(part, { onConflict: "external_key" }), "catalog_programs upsert");
    n += part.length;
    onBatch?.(n);
  }
  return n;
}

/**
 * Факты каталога (миграция 0027): upsert по (entity_type, entity_id, source_id, field). Поля допроверки не передаём —
 * у существующих строк они сохраняются. Строка: { entity_type, entity_id, source_id, field, value, unit?, as_of?, source_url?, excerpt?, note? }.
 */
export async function upsertFacts(rows: Record<string, unknown>[]): Promise<number> {
  const now = new Date().toISOString();
  // Один ключ — одна строка в пачке (иначе Postgres откажет: «ON CONFLICT … affect row a second time»).
  const uniq = [...new Map(rows.map((r) => [`${r.entity_type}|${r.entity_id}|${r.source_id}|${r.field}`, r])).values()];
  // В одной пачке — строки с одинаковым набором полей: иначе supabase-js дополнит недостающие NULL (verification_status NOT NULL).
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const r of uniq) {
    const k = Object.keys(r).sort().join(",");
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  let n = 0;
  for (const rowsOfShape of groups.values()) {
    for (const part of chunked(rowsOfShape, 500)) {
      check(await db().from("catalog_facts").upsert(part.map((r) => ({ verified_at: now, ...r, updated_at: now })), { onConflict: "entity_type,entity_id,source_id,field" }), "catalog_facts upsert");
      n += part.length;
    }
  }
  return n;
}

/** Дополнительные названия вуза (другой язык, сокращение) — без удаления существующих. kind: label | alias | acronym. */
export async function addAliases(rows: { institution_id: string; alias: string; kind: "label" | "alias" | "acronym"; lang?: string | null }[]) {
  const uniq = [...new Map(rows.filter((r) => r.alias.trim()).map((r) => [`${r.institution_id}|${r.alias.trim()}`, { ...r, alias: r.alias.trim().slice(0, 300) }])).values()];
  for (const part of chunked(uniq, 1000)) check(await db().from("institution_aliases").upsert(part, { onConflict: "institution_id,alias", ignoreDuplicates: true }), "institution_aliases add");
}
