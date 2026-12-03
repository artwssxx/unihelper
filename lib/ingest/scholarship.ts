// Стипендии из официальных страниц (data/catalog/scholarships/*.json): проверка записи и перевод в строки таблиц.
// Правила: суммы, сроки и право на участие — только из источника; у каждого такого поля есть доказательство (URL + цитата).

import { z } from "zod";

const cov = z.enum(["full", "partial", "none", "unknown"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const scholarshipFileSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{2,80}$/),
  provider: z.string().min(1).max(200),
  name: z.string().min(1).max(300),
  host_country: z.string().regex(/^([A-Z]{2}|EU)$/).nullable(),
  degree_levels: z.array(z.enum(["foundation", "bachelor", "master", "phd"])),
  official_url: z.string().url(),
  apply_url: z.string().url().nullable(),
  summary: z.string().max(1200).nullable(),
  eligible_nationalities: z.string().max(1000).nullable(),
  uz_eligible: z.enum(["yes", "no", "unknown"]),
  tuition_coverage: cov,
  living_coverage: cov,
  travel_coverage: cov,
  amount_text: z.string().max(1000).nullable(),
  renewal: z.string().max(1000).nullable(),
  application_process: z.string().max(1500).nullable(),
  requirements: z.string().max(2000).nullable(),
  deadlines: z.array(z.object({
    cycle: z.string().max(40).nullable(),
    deadline_type: z.string().max(40),
    opens_at: date,
    closes_at: date,
    date_precision: z.enum(["day", "month", "season", "unknown"]),
    status: z.enum(["confirmed", "estimated", "historical", "rolling", "unknown"]),
    applicant_category: z.string().max(120).nullable(),
    note: z.string().max(600).nullable(),
    source_url: z.string().url().nullable(),
  })),
  evidence: z.array(z.object({
    field: z.string().max(60),
    source_url: z.string().url(),
    value: z.string().max(1000).nullable(),
    excerpt: z.string().max(400).nullable(),
    retrieved_at: z.string().max(40).nullable(),
  })),
  verification_status: z.enum(["verified", "unverified", "conflicting"]),
  review_status: z.enum(["pending", "approved", "flagged"]),
  verified_at: z.string().max(40).nullable(),
});
export type ScholarshipFile = z.infer<typeof scholarshipFileSchema>;

/** Проблемы записи, которые схема не ловит: заявленное без доказательства. */
export function scholarshipProblems(s: ScholarshipFile): string[] {
  const has = (f: string) => s.evidence.some((e) => e.field === f || e.field.startsWith(`${f}.`) || e.field.startsWith(`${f}[`));
  const out: string[] = [];
  if (s.amount_text && !has("amount_text")) out.push("amount_text без доказательства");
  if (s.uz_eligible !== "unknown" && !has("uz_eligible")) out.push("uz_eligible без доказательства");
  for (const k of ["tuition_coverage", "living_coverage", "travel_coverage"] as const) if (s[k] !== "unknown" && !has(k) && !has("coverage")) out.push(`${k} без доказательства`);
  if (s.deadlines.length && !has("deadlines")) out.push("сроки без доказательства");
  return out;
}

/** Запись → строки scholarships / catalog_deadlines / field_evidence (без entity_type/id — их ставит запись в базу). */
export function scholarshipRows(s: ScholarshipFile, sourceId: string) {
  const { deadlines, evidence, ...rest } = s;
  const row = { ...rest, source_id: sourceId, verified_at: s.verified_at ?? new Date().toISOString() };
  const dl = deadlines.map((d) => ({
    cycle: d.cycle,
    deadline_type: d.deadline_type,
    opens_at: d.opens_at,
    closes_at: d.closes_at,
    date_precision: d.date_precision,
    status: d.status,
    applicant_category: d.applicant_category ?? "international",
    note: d.note,
    source_url: d.source_url ?? s.official_url,
    verification_status: s.verification_status,
    verified_at: row.verified_at,
  }));
  const ev = evidence.map((e) => ({
    field: e.field,
    source_id: sourceId,
    source_url: e.source_url,
    value: e.value,
    excerpt: e.excerpt,
    verified_at: e.retrieved_at ?? row.verified_at,
    verification_status: s.verification_status,
  }));
  return { row, deadlines: dl, evidence: ev };
}
