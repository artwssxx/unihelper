// Факты стран с официальных страниц (data/catalog/country_facts/*.json → catalog_facts, entity_type = country).
// Источники «все права защищены»: никакой выгрузки баз, только отдельные факты. Правило как у стипендий: у каждого значения
// есть ссылка на страницу и дословная цитата (excerpt ≤ 250 символов; несколько кусков одной страницы — через « … »),
// иначе запись отклоняется. Значение и пояснение — по-русски, ничего сверх цитаты и страницы.

import { z } from "zod";
import { FACT_FIELDS, type FactKind } from "@/lib/catalogFacts";

/** Поля словаря, которые имеют смысл для страны (поступающему из Узбекистана). */
export const COUNTRY_FACT_FIELDS = [
  "application_platform",
  "application_fee",
  "language_of_instruction",
  "tuition_public_bachelor",
  "tuition_public_master",
  "tuition_note",
  "living_cost_month",
  "language_requirement",
  "entrance_exam",
  "school_certificate",
  "foundation_required",
  "intake_months",
  "work_rights",
  "visa_note",
] as const satisfies readonly (keyof typeof FACT_FIELDS)[];
export type CountryFactField = (typeof COUNTRY_FACT_FIELDS)[number];

/** Сайты, с которых берутся факты для источника из реестра (official_pages — любой официальный сайт). */
export const SOURCE_HOSTS: Record<string, string[]> = {
  uni_assist: ["uni-assist.de"],
  daad_programmes: ["daad.de", "study-in-germany.de", "study-in-germany.com"],
  daad_admission_db: ["daad.de"],
  university_admissions_se: ["universityadmissions.se"],
  universitaly: ["universitaly.it", "universitaly-private.cineca.it"],
  study_in_japan: ["studyinjapan.go.jp"],
  study_in_korea: ["studyinkorea.go.kr"],
  tr_studyinturkiye: ["studyinturkiye.gov.tr"],
  tr_yokatlas: ["yokatlas.yok.gov.tr"],
  cz_studyin: ["studyin.gov.cz"],
  at_unidata: ["unidata.gv.at"],
  in_studyinindia: ["studyinindia.gov.in"],
  educationusa: ["educationusa.state.gov"],
  my_emgs: ["educationmalaysia.gov.my"],
  qa_datagovqa: ["data.gov.qa"],
};

export const EXCERPT_MAX = 250;
export const EXCERPT_GAP = " … ";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

export const countryFactSchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/),
  field: z.enum(COUNTRY_FACT_FIELDS),
  source_id: z.string().regex(/^[a-z0-9_]{2,60}$/),
  value: z.union([z.string(), z.number(), z.boolean(), z.strictObject({ min: z.number().nullable().optional(), max: z.number().nullable().optional() })]),
  unit: z.string().regex(/^[A-Z]{3}$/).nullable(),
  as_of: text(4, 40).regex(/(19|20)\d{2}/, "as_of: нужен год или цикл"),
  source_url: z.string().url().regex(/^https?:\/\//),
  excerpt: z.string().min(1).max(EXCERPT_MAX),
  note: text(10, 600),
  retrieved_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type CountryFact = z.infer<typeof countryFactSchema>;

const hasCyrillic = (s: string) => /[а-яё]/i.test(s);

function hostMatches(url: string, hosts: string[]): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

/** Проблемы, которые схема не ловит: вид значения по словарю, валюта, цитата, язык пояснения, сайт источника. */
export function countryFactProblems(f: CountryFact): string[] {
  const out: string[] = [];
  const kind = FACT_FIELDS[f.field].kind as FactKind;
  const v = f.value;
  if (kind === "text") {
    if (typeof v !== "string" || v.trim().length < 3 || v.length > 500) out.push("значение: нужен текст 3–500 символов");
    else if (!hasCyrillic(v)) out.push("значение: текст по-русски");
    if (f.unit) out.push("у текстового поля нет валюты");
  } else if (kind === "money") {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) out.push("значение: нужна сумма ≥ 0");
    if (!f.unit) out.push("у суммы нет валюты (unit)");
  } else if (kind === "range_money") {
    const r = typeof v === "object" && v !== null ? (v as { min?: number | null; max?: number | null }) : null;
    const ok = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0;
    if (!r || (!ok(r.min) && !ok(r.max))) out.push("значение: нужен диапазон { min, max }");
    else if (ok(r.min) && ok(r.max) && (r.min as number) > (r.max as number)) out.push("значение: min больше max");
    else if ((r.min != null && !ok(r.min)) || (r.max != null && !ok(r.max))) out.push("значение: границы — числа ≥ 0");
    if (!f.unit) out.push("у суммы нет валюты (unit)");
  }
  const parts = f.excerpt.split(EXCERPT_GAP);
  if (f.excerpt !== f.excerpt.trim() || /[\r\n]/.test(f.excerpt)) out.push("цитата: без переносов и пробелов по краям");
  if (parts.some((p) => p.trim().length < 10)) out.push("цитата: каждый кусок не короче 10 символов");
  if (!hasCyrillic(f.note)) out.push("пояснение (note) — по-русски");
  const hosts = SOURCE_HOSTS[f.source_id];
  if (hosts && !hostMatches(f.source_url, hosts)) out.push(`ссылка не с сайта источника ${f.source_id}`);
  return out;
}

export const countryFactKey = (f: Pick<CountryFact, "country" | "source_id" | "field">) => `${f.country}|${f.source_id}|${f.field}`;

/** Запись → строка catalog_facts (поля допроверки не передаём: у новых — значения по умолчанию, у старых — сохраняются). */
export function countryFactRow(f: CountryFact) {
  const value = typeof f.value === "object" && f.value !== null ? { min: f.value.min ?? null, max: f.value.max ?? null } : f.value;
  return {
    entity_type: "country" as const,
    entity_id: f.country,
    source_id: f.source_id,
    field: f.field,
    value,
    unit: f.unit,
    as_of: f.as_of,
    source_url: f.source_url,
    excerpt: f.excerpt,
    note: f.note,
    verified_at: `${f.retrieved_at}T00:00:00Z`,
  };
}

export type CountryFactResult = { ok: true; fact: CountryFact } | { ok: false; reason: string };

/** Проверка одной сырой записи: схема + правила. Повторы ключа (страна, источник, поле) отсекает вызывающий по countryFactKey. */
export function checkCountryFact(raw: unknown): CountryFactResult {
  const p = countryFactSchema.safeParse(raw);
  if (!p.success) return { ok: false, reason: p.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "запись"} — ${i.message}`).join("; ") };
  const problems = countryFactProblems(p.data);
  return problems.length ? { ok: false, reason: problems.join("; ") } : { ok: true, fact: p.data };
}
