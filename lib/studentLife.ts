// «Студенческая жизнь» в карточке вуза: сначала официальные факты с источником (каталог данных — общежития,
// иностранные студенты, College Scorecard; страна — расходы на жизнь и право на работу; база знаний Юни),
// потом часть, собранная ИИ (жильё, кампус и город, клубы, климат, безопасность, земляки, подработка) —
// с пометкой «собрано ИИ, не проверено экспертом» и без единой цифры: числа — только из официальных данных.
// Чистые функции без сети (клиент, сервер, тесты). Схема ответа ИИ — lib/studentLifeSchema.ts (только сервер).

import { formatFact } from "./catalogFacts";
import { amountText, COUNTRY_COSTS, type OfficialAmount } from "./costs";
import type { KnowledgeFact } from "./knowledge";

/** Факт для показа: подпись, значение и источник. */
export interface LifeFact {
  key: string;
  label: string;
  value: string;
  note?: string | null;
  source: string;
  url?: string | null;
  asOf?: string | null;
  /** Открытые данные без проверки — «сверь». */
  unverified?: boolean;
}
export interface OfficialLife {
  uni: LifeFact[];
  country: LifeFact[];
}

/** Факт каталога (catalog_facts) с именем источника — как отдаёт /api/universities/facts. */
export interface SourceFact {
  field: string;
  value: unknown;
  unit: string | null;
  as_of: string | null;
  source_url: string | null;
  source_name: string;
  note: string | null;
  unverified: boolean;
}

export interface UsLifeFacts { undergrads: number | null; intlShare: number | null; release: string | null }

export interface OfficialLifeInput {
  country: string;
  /** Город из реестра ROR. */
  city?: string | null;
  /** Официальная статистика США (College Scorecard). */
  us?: UsLifeFacts | null;
  /** Факты каталога о вузе. */
  inst?: SourceFact[] | null;
  /** Факты каталога о стране. */
  countryFacts?: SourceFact[] | null;
  /** Факты исследования (data/knowledge) — работа студентов и после выпуска. */
  knowledge?: KnowledgeFact[] | null;
  /** Официальные расходы на жизнь по странам (lib/costs.ts) — если в каталоге их нет. */
  costs?: Record<string, { living?: OfficialAmount }>;
}

/** Поля вуза, которые относятся к жизни студента, — в порядке показа, со своими подписями. */
const UNI_FIELDS: Record<string, string> = {
  dorm_share: "Места в общежитиях",
  students_total: "Студентов всего",
  students_undergrad: "На бакалавриате",
  students_intl: "Иностранных студентов",
  intl_share: "Доля иностранных студентов",
  students_per_staff: "Студентов на преподавателя",
};
const COUNTRY_FIELDS: Record<string, string> = {
  living_cost_month: "Расходы на жизнь в месяц",
  work_rights: "Работа во время учёбы",
  post_study_work: "После выпуска",
};

const pct = (v: number) => `${String(Math.round(v * 1000) / 10).replace(".", ",")}%`;
const SCORECARD = "College Scorecard (Минобразования США)";

/** Источник без имени (запасные данные из файлов) — по домену ссылки. */
export const hostLabel = (url: string | null | undefined) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "официальный источник";
  } catch {
    return "официальный источник";
  }
};

/** Один факт на поле: подтверждённый источником раньше непроверенного, иначе — первый. */
function bestByField(facts: SourceFact[]): Map<string, SourceFact> {
  const m = new Map<string, SourceFact>();
  for (const f of facts) {
    const cur = m.get(f.field);
    if (!cur || (cur.unverified && !f.unverified)) m.set(f.field, f);
  }
  return m;
}

const fromSource = (key: string, label: string, value: string, f: SourceFact): LifeFact => ({
  key, label, value, note: f.note, source: f.source_name || hostLabel(f.source_url), url: f.source_url, asOf: f.as_of, unverified: f.unverified,
});

/** Факты базы знаний о работе студентов и работе после выпуска (не об «отработке» стипендии). */
export function workKnowledge(facts: KnowledgeFact[], country: string): KnowledgeFact[] {
  return facts.filter((f) => f.topic === "admissions" && f.countries?.includes(country) && (f.countries?.length ?? 0) <= 2 && /(^|-)work(-|$)|post-study/.test(f.id) && !/obligation/.test(f.id));
}

/**
 * Официальная часть блока: о вузе (город, общежития, студенты и иностранцы) и о стране (расходы на жизнь, работа во
 * время учёбы и после выпуска). Официальная статистика США важнее открытых данных о том же; одно поле — один факт;
 * факты базы знаний с той же ссылкой, что у факта страны, не повторяются.
 */
export function officialLife(i: OfficialLifeInput): OfficialLife {
  const uni: LifeFact[] = [];
  const country: LifeFact[] = [];
  if (i.city) uni.push({ key: "city", label: "Город", value: i.city, source: "реестр организаций ROR" });

  const us = i.us;
  const usNote = us?.release ? `выпуск ${us.release.split("-").reverse().join(".")}` : null;
  if (us?.undergrads != null) uni.push({ key: "us_undergrads", label: "Студентов бакалавриата", value: us.undergrads.toLocaleString("ru-RU"), source: SCORECARD, asOf: usNote, url: "https://collegescorecard.ed.gov/" });
  if (us?.intlShare != null && us.intlShare >= 0 && us.intlShare <= 1) {
    uni.push({ key: "us_intl", label: "Иностранных студентов", value: us.intlShare < 0.01 ? "меньше 1%" : pct(us.intlShare), source: SCORECARD, asOf: usNote, url: "https://collegescorecard.ed.gov/" });
  }

  const inst = bestByField((i.inst ?? []).filter((f) => f.field in UNI_FIELDS));
  // Иностранные студенты: число и доля одного источника — одной строкой.
  const intlN = inst.get("students_intl"), intlS = inst.get("intl_share");
  for (const field of Object.keys(UNI_FIELDS)) {
    const f = inst.get(field);
    if (!f) continue;
    if (us && ((field === "intl_share" || field === "students_intl") && us.intlShare != null)) continue;
    if (us && field === "students_undergrad" && us.undergrads != null) continue;
    if (field === "intl_share" && intlN && intlN.source_url === f.source_url && !(us && us.intlShare != null)) continue;
    let value = formatFact(f);
    if (value == null) continue;
    if (field === "dorm_share") value = typeof f.value === "number" && f.value > 0 ? `на ${pct(f.value)} студентов` : "нет мест или нет данных";
    if (field === "students_intl" && intlS && intlS.source_url === f.source_url && typeof intlS.value === "number") value = `${value} (${pct(intlS.value)})`;
    uni.push(fromSource(field, UNI_FIELDS[field], value, f));
  }

  const ctry = bestByField((i.countryFacts ?? []).filter((f) => f.field in COUNTRY_FIELDS));
  for (const field of Object.keys(COUNTRY_FIELDS)) {
    const f = ctry.get(field);
    if (f) {
      const value = formatFact(f);
      if (value) country.push(fromSource(field, COUNTRY_FIELDS[field], value, f));
    } else if (field === "living_cost_month") {
      const l = (i.costs ?? COUNTRY_COSTS)[i.country.toUpperCase()]?.living;
      if (l) country.push({ key: field, label: COUNTRY_FIELDS[field], value: amountText(l), note: l.note, source: l.source, url: l.url, asOf: l.asOf });
    }
  }
  const seen = new Set(country.map((f) => f.url).filter(Boolean));
  for (const k of workKnowledge(i.knowledge ?? [], i.country.toUpperCase())) {
    if (seen.has(k.source_url)) continue;
    seen.add(k.source_url);
    country.push({ key: k.id, label: /post-study/.test(k.id) ? "После выпуска" : "Работа во время учёбы", value: k.text, source: hostLabel(k.source_url), url: k.source_url, asOf: k.as_of });
  }
  return { uni, country };
}

// ── Часть, собранная ИИ ──

export type LifeConfidence = "low" | "medium" | "high";
export interface StudentLifeAi {
  confidence: LifeConfidence;
  housing: string[];
  campus: string | null;
  clubs: string[];
  climate: string | null;
  safety: string[];
  community: string | null;
  work: string[];
}

/** Разделы ИИ-части по порядку показа. */
export const LIFE_SECTIONS: { key: Exclude<keyof StudentLifeAi, "confidence">; title: string }[] = [
  { key: "housing", title: "Жильё" },
  { key: "campus", title: "Кампус и город" },
  { key: "clubs", title: "Клубы и студенческие организации" },
  { key: "climate", title: "Климат" },
  { key: "safety", title: "Безопасность" },
  { key: "community", title: "Студенты из Узбекистана и Центральной Азии" },
  { key: "work", title: "Подработка" },
];

/** Цифры, деньги, проценты, количества — в ИИ-части их быть не должно. */
const NUMERIC = /[\d$€£¥₩₽₺₸%‰]|(?<!\p{L})(процент\p{L}*|percent\p{L}*|foiz\p{L}*|тысяч\p{L}*|миллион\p{L}*|миллиард\p{L}*|thousand\p{L}*|million\p{L}*|billion\p{L}*|ming|mln|mlrd|сум(?:ов|ы|а)?|so['ʻ‘]m|долл\p{L}*|dollar\p{L}*|евро|euros?|воны?|иен\p{L}*|юан\p{L}*|лир(?:а|ы|ов)?|фунт\p{L}*)(?!\p{L})/iu;

/** Без цифр: предложения с числами, суммами и процентами убираем целиком; разметку — тоже. */
export function stripNumbers(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/[*_#`>]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .split(/(?<=[.!?…])\s+/)
    .filter((s) => !NUMERIC.test(s))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

const MAX_ITEMS = 6;
const MAX_ITEM = 220;
const MAX_TEXT = 600;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const text = (v: unknown, n = MAX_TEXT): string | null => {
  const s = typeof v === "string" ? stripNumbers(v) : "";
  return s.length >= 3 ? clip(s, n) : null;
};
const list = (v: unknown): string[] =>
  [...new Set((Array.isArray(v) ? v : []).map((x) => text(x, MAX_ITEM)).filter((x): x is string => Boolean(x)))].slice(0, MAX_ITEMS);

/** «Нет данных» вместо текста — не показываем раздел. */
const EMPTY = /^(нет (надёжных |надежных )?данных|неизвестно|не знаю|unknown|no (reliable )?data|n\/a|ma['ʻ‘]lumot yo['ʻ‘]q)\.?$/i;

/** Ответ ИИ → данные для показа: без цифр, без пустых разделов, с ограничением длины. null — показывать нечего. */
export function cleanLife(raw: unknown): StudentLifeAi | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.known === false) return null;
  const one = (k: string) => {
    const s = text(r[k]);
    return s && !EMPTY.test(s) ? s : null;
  };
  const many = (k: string) => list(r[k]).filter((s) => !EMPTY.test(s));
  const out: StudentLifeAi = {
    confidence: r.confidence === "high" || r.confidence === "medium" ? r.confidence : "low",
    housing: many("housing"),
    campus: one("campus"),
    clubs: many("clubs"),
    climate: one("climate"),
    safety: many("safety"),
    community: one("community"),
    work: many("work"),
  };
  const filled = LIFE_SECTIONS.filter(({ key }) => (Array.isArray(out[key]) ? (out[key] as string[]).length : out[key])).length;
  return filled >= 2 ? out : null;
}
