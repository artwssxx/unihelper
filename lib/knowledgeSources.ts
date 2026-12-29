// Превращаем уже проверенные данные каталога в факты базы знаний Юни:
// стипендии (data/catalog/scholarships — у каждой официальная страница и цитаты) и факты стран (data/catalog/country_facts).
import type { KnowledgeFact } from "./knowledge";
import { countryName } from "./countries";

export interface ScholarshipRecord {
  id: string;
  provider?: string | null;
  name: string;
  host_country: string | null;
  degree_levels?: string[];
  official_url: string;
  summary?: string | null;
  eligible_nationalities?: string | null;
  uz_eligible?: "yes" | "no" | "unclear" | string | null;
  tuition_coverage?: string | null;
  living_coverage?: string | null;
  travel_coverage?: string | null;
  amount_text?: string | null;
  requirements?: string | null;
  application_process?: string | null;
  deadlines?: { cycle?: string | null; closes_at?: string | null; opens_at?: string | null; status?: string | null; note?: string | null; applicant_category?: string | null }[];
  evidence?: { quote?: string; excerpt?: string }[];
  verification_status?: string | null;
  verified_at?: string | null;
}

export interface CountryFactRecord {
  country: string;
  field: string;
  value: string;
  unit?: string | null;
  as_of?: string | null;
  source_url: string;
  excerpt?: string | null;
  note?: string | null;
  retrieved_at?: string | null;
}

const LEVEL: Record<string, string> = { bachelor: "бакалавриат", master: "магистратура", phd: "PhD", exchange: "обмен", short: "короткая программа", associate: "associate degree", research: "исследовательская программа" };
const COVER: Record<string, string> = { full: "полностью", partial: "частично", none: "нет", unknown: "нет данных" };
const UZ: Record<string, string> = {
  yes: "открыта гражданам Узбекистана",
  no: "гражданам Узбекистана НЕ открыта",
  unknown: "открыта ли гражданам Узбекистана — уточнить на официальном сайте",
  unclear: "открыта ли гражданам Узбекистана — уточнить на официальном сайте",
};
const STATUS: Record<string, string> = { past: ", срок прошёл", historical: ", прошлый цикл — новые даты уточнить", estimated: ", ориентировочно", expected: ", ожидается" };

export function scholarshipFact(s: ScholarshipRecord): KnowledgeFact {
  const levels = (s.degree_levels ?? []).map((l) => LEVEL[l] ?? l);
  const cover = `Покрытие: обучение — ${COVER[s.tuition_coverage ?? "unknown"] ?? "нет данных"}, проживание — ${COVER[s.living_coverage ?? "unknown"] ?? "нет данных"}, дорога — ${COVER[s.travel_coverage ?? "unknown"] ?? "нет данных"}.`;
  const dl = (s.deadlines ?? [])
    .filter((d) => d.closes_at || d.note)
    .slice(0, 2)
    .map((d) => `${d.applicant_category ? `${d.applicant_category}: ` : ""}${d.closes_at ? `подача до ${d.closes_at}` : ""}${d.cycle ? ` (цикл ${d.cycle}${STATUS[d.status ?? ""] ?? ""})` : ""}`.trim())
    .filter(Boolean)
    .join("; ");
  const text = [
    s.verification_status === "unverified" ? "(Не подтверждено официальным сайтом программы — сверить.)" : null,
    s.summary,
    s.uz_eligible ? `Статус: ${UZ[s.uz_eligible] ?? s.uz_eligible}.` : null,
    levels.length ? `Уровни: ${levels.join(", ")}.` : null,
    cover,
    s.amount_text ? `Суммы (из источника): ${s.amount_text}` : null,
    s.requirements ? `Требования: ${s.requirements}` : null,
    dl ? `Сроки: ${dl}.` : "Сроки текущего цикла — на официальном сайте.",
  ]
    .filter(Boolean)
    .join(" ");
  const cycle = (s.deadlines ?? []).map((d) => d.cycle).find(Boolean);
  return {
    id: `sch-${s.id.replace(/_/g, "-")}`,
    topic: "scholarships",
    title: `${/^стипенди/i.test(s.name) ? s.name : `Стипендия ${s.name}`}${s.host_country ? ` (${countryName(s.host_country)})` : ""}`,
    text,
    tags: ["стипендия", "грант", "scholarship", "funding", s.host_country ? countryName(s.host_country) : "", s.provider ?? "", ...levels].filter(Boolean),
    ...(s.host_country ? { countries: [s.host_country] } : {}),
    source_url: s.official_url,
    excerpt: s.evidence?.map((e) => e.quote ?? e.excerpt).find(Boolean),
    as_of: cycle ? `цикл ${cycle}` : "2026",
    kind: "official",
    // Сроки — для свежести базы: все прошли → в промпте пометка (lib/knowledgeFreshness).
    deadlines: (s.deadlines ?? []).map((d) => ({ closes: d.closes_at ?? null, status: d.status ?? null, cycle: d.cycle ?? null })),
    checked: s.verified_at ?? null,
  };
}

const FIELD: Record<string, { title: string; tags: string[] }> = {
  application_platform: { title: "как подать заявку", tags: ["подача заявки", "платформа", "application", "apply"] },
  application_fee: { title: "плата за заявку", tags: ["плата за заявку", "application fee", "стоимость"] },
  entrance_exam: { title: "вступительные экзамены", tags: ["вступительный экзамен", "entrance exam", "тест"] },
  foundation_required: { title: "нужен ли подготовительный год", tags: ["foundation", "подготовительный год", "studienkolleg", "аттестат", "11 лет"] },
  intake_months: { title: "когда начинается учёба", tags: ["набор", "intake", "начало учёбы", "сроки"] },
  language_requirement: { title: "требования к языку", tags: ["язык", "IELTS", "language requirement", "английский"] },
  living_cost_month: { title: "проживание в месяц", tags: ["проживание", "living cost", "стоимость жизни", "жильё"] },
  school_certificate: { title: "какой школьный документ нужен", tags: ["аттестат", "school certificate", "11 лет", "12 лет", "признание"] },
  tuition_public_bachelor: { title: "плата в государственных вузах (бакалавриат)", tags: ["стоимость", "плата", "tuition", "бакалавриат"] },
  tuition_public_master: { title: "плата в государственных вузах (магистратура)", tags: ["стоимость", "плата", "tuition", "магистратура"] },
  tuition_note: { title: "плата за обучение", tags: ["стоимость", "плата", "tuition", "fee"] },
  visa_note: { title: "студенческая виза", tags: ["виза", "visa", "посольство"] },
  work_rights: { title: "работа во время учёбы", tags: ["работа", "подработка", "work rights", "part-time"] },
};

export function countryFact(f: CountryFactRecord, i: number): KnowledgeFact {
  const meta = FIELD[f.field] ?? { title: f.field.replace(/_/g, " "), tags: [] };
  const name = countryName(f.country);
  return {
    id: `cf-${f.country.toLowerCase()}-${f.field.replace(/_/g, "-")}-${i}`,
    topic: "country",
    title: `${name}: ${meta.title}`,
    text: [f.value + (f.unit ? ` (${f.unit})` : ""), f.note].filter(Boolean).join(". "),
    tags: [name, ...meta.tags],
    countries: [f.country],
    source_url: f.source_url,
    excerpt: f.excerpt ?? undefined,
    as_of: f.as_of ?? "2026",
    kind: "official",
    checked: f.retrieved_at ?? null,
  };
}
