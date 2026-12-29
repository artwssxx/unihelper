// Что показать о вузе из справочника и о программах национальных баз — чистые функции для экранов
// (приложение; та же логика, что у components/programs/UniFacts.tsx и CatalogPrograms.tsx на сайте).
// Официальное (ROR, College Scorecard, национальные базы) и собранное ИИ не смешиваются: у каждого — своя подпись источника.

import { formatFact } from "./catalogFacts";
import type { UniFacts } from "./uniFacts";

const money = (v: number) => `$${Math.round(v).toLocaleString("ru-RU")}`;
// Процент — внутри шаблона строки, чтобы словарь перевода нашёл «≈ #% заявок».
export const acceptedText = (v: number) => (v < 0.01 ? "< 1% заявок" : `≈ ${Math.round(v * 100)}% заявок`);
export const shareText = (v: number) => (v < 0.01 ? "< 1%" : `${Math.round(v * 100)}%`);
export const US_CONTROL = { public: "государственный", private_nonprofit: "частный некоммерческий", private_forprofit: "частный коммерческий" } as const;

/** Тип вуза: официальный (США) важнее карточки ИИ. */
export function uniTypeOf(f: UniFacts | null | undefined): string | null {
  if (f?.us?.control) return f.us.control === "public" ? "государственный" : "частный";
  if (f?.ai?.type) return f.ai.type === "public" ? "государственный" : "частный";
  return null;
}

export type FactChip = { k: string; v: string; hint?: string };
export type FactSource = "us" | "ai" | "src" | null;

/** Короткие подписи фактов источников для карточки списка (полные — в «Подробнее»). */
const SHORT: Record<string, string> = {
  tuition_intl: "Обучение для иностранцев", tuition_avg: "Плата в год", contract_fee: "Контракт", passing_score_min: "Проходной балл",
  students_total: "Студентов", intl_share: "Иностранцев", employment_rate: "Трудоустройство", recognized_by: "Признан", qa_result: "Аккредитация",
};

/** До четырёх цифр для карточки списка и откуда они: официальная статистика США, факты источников или карточка ИИ. */
export function factChips(f: UniFacts | null | undefined): { chips: FactChip[]; source: FactSource } {
  if (!f) return { chips: [], source: null };
  const us = f.us;
  if (us && (us.acceptance != null || us.sat25 != null || us.tuition != null || us.undergrads != null)) {
    const chips: FactChip[] = [];
    if (us.acceptance != null) chips.push({ k: "Принимают", v: acceptedText(us.acceptance), hint: "доля принятых среди всех заявок, не только иностранцев" });
    if (us.sat25 != null && us.sat75 != null) chips.push({ k: "SAT поступивших", v: `${us.sat25}–${us.sat75}`, hint: "середина поступивших: от 25-го до 75-го процентиля" });
    if (us.tuition != null) chips.push({ k: "Обучение", v: `${money(us.tuition)} в год`, hint: "ставка для студентов из других штатов; иностранцы обычно платят не меньше" });
    if (us.undergrads != null) chips.push({ k: "Студентов", v: us.undergrads.toLocaleString("ru-RU") });
    return { chips: chips.slice(0, 4), source: "us" };
  }
  const kf = (f.keyFacts ?? []).flatMap((x) => {
    const v = formatFact(x);
    return v ? [{ x, v }] : [];
  });
  if (kf.length) {
    return { chips: kf.map(({ x, v }) => ({ k: SHORT[x.field] ?? x.field, v: v.length > 42 ? `${v.slice(0, 40)}…` : v, hint: x.unverified ? "по открытым данным, не проверено — сверь" : undefined })), source: "src" };
  }
  const ai = f.ai;
  if (ai) {
    const chips: FactChip[] = [];
    if (ai.qsRank != null) chips.push({ k: "QS", v: `#${ai.qsRank}` });
    if (ai.tuitionUsd != null) chips.push({ k: "Обучение", v: `≈ ${money(ai.tuitionUsd)} в год` });
    if (ai.students != null) chips.push({ k: "Студентов", v: `≈ ${Math.round(ai.students).toLocaleString("ru-RU")}` });
    return { chips, source: chips.length ? "ai" : null };
  }
  return { chips: [], source: null };
}

/** Подпись источника под фактами карточки (официальное и ИИ — раздельно). */
export function factSourceNote(source: FactSource, hasSummary: boolean): string | null {
  if (source === "src") return "Данные официальных и открытых источников — подробнее в «Подробнее»";
  if (source === "us") return hasSummary ? "Цифры — официальная статистика США (College Scorecard), описание собрано ИИ" : "Официальная статистика США (College Scorecard)";
  if (source === "ai" || hasSummary) return "Из карточки, собранной ИИ, — сверь на сайте вуза";
  return null;
}

// ——— Программы вуза из национальных баз (официальные данные, без ИИ) ———

export type DegreeLevel = "foundation" | "bachelor" | "master" | "phd" | "other";
export type CatalogProgram = {
  id: string;
  name: string;
  degree_level: DegreeLevel;
  field: string | null;
  city: string | null;
  duration_months: number | null;
  study_mode: string | null;
  official_url: string | null;
  tuition_min: number | null;
  tuition_max: number | null;
  currency: string | null;
  tuition_note?: string | null;
  academic_year: string | null;
  source_id: string;
  extra: Record<string, unknown> | null;
  data_sources?: { name: string; license: string | null } | { name: string; license: string | null }[] | null;
};

export const DEGREE_LEVEL: Record<DegreeLevel, string> = { foundation: "Foundation", bachelor: "Бакалавриат", master: "Магистратура", phd: "Докторантура", other: "Другое" };

const SOURCE: Record<string, string> = {
  parcoursup: "Parcoursup, Минобрнауки Франции (Licence Ouverte 2.0)",
  mon_master: "Mon Master, Минобрнауки Франции (Licence Ouverte 2.0)",
  cricos: "CRICOS, Australian Government Department of Education (CC BY 2.5 AU); стоимость — для иностранных студентов, в австралийских долларах",
  college_scorecard: "College Scorecard, Минобразования США",
  uzbmb_otm: "Агентство по оценке знаний и навыков Узбекистана (my.uzbmb.uz)",
  nl_duo: "DUO, Open onderwijsdata (CC BY 4.0)",
  pl_radon: "RAD-on / POL-on, Министерство науки и высшего образования Польши",
  studyinfo: "Opintopolku (Studyinfo), Национальное агентство образования Финляндии",
  es_ruct: "RUCT, QEDU и SIIU, Министерство науки, инноваций и университетов Испании",
  onisep: "Onisep, Idéo (ODbL)",
  eacea_erasmus_mundus_catalogue: "Каталог Erasmus Mundus, EACEA (© European Union, CC BY 4.0)",
  se_susa_navet: "Skolverket, Susa-navet (CC0)",
  no_dbh: "HK-dir, DBH-data (NLOD 2.0)",
  pt_infocursos: "DGEEC, Infocursos",
  epvo: "ЕПВО, Министерство науки и высшего образования Казахстана",
  kg_edugate: "EduGate, Министерство образования и науки Кыргызстана",
  tj_ntc: "Национальный центр тестирования Таджикистана (ntc.tj)",
};

/** Подпись источника: своя (переводится словарём) или из реестра источников — название и лицензия (как есть). */
export function catalogSource(p: Pick<CatalogProgram, "source_id" | "data_sources">): { label: string; known: boolean } {
  if (SOURCE[p.source_id]) return { label: SOURCE[p.source_id], known: true };
  const ds = Array.isArray(p.data_sources) ? p.data_sources[0] : p.data_sources;
  return { label: ds?.name ? `${ds.name}${ds.license ? ` (${ds.license})` : ""}` : p.source_id, known: false };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");
const cut = (s: string) => (s.length > 40 ? `${s.slice(0, 38)}…` : s);

/** Цифры программы — только из источника, у каждого источника свои. */
export function catalogProgramStats(p: CatalogProgram): FactChip[] {
  const e = p.extra ?? {};
  const out: FactChip[] = [];
  const add = (k: string, v: string | null) => {
    if (v) out.push({ k, v });
  };
  if (p.source_id === "parcoursup") {
    const rate = num(e.access_rate);
    add("Предложение получили", rate != null ? `${Math.round(rate)}% кандидатов` : null);
    add("Мест", num(e.capacity) != null ? fmt(num(e.capacity)!) : null);
    add("Заявок", num(e.applications) != null ? fmt(num(e.applications)!) : null);
  } else if (p.source_id === "mon_master") {
    add("Мест", num(e.capacity) != null ? fmt(num(e.capacity)!) : null);
    add("Кандидатов", num(e.candidates) != null ? fmt(num(e.candidates)!) : null);
    add("Предложений", num(e.offers) != null ? fmt(num(e.offers)!) : null);
  } else if (p.source_id === "cricos") {
    add("Обучение", num(e.annual_tuition) != null ? `≈ A$${fmt(num(e.annual_tuition)!)} в год` : null);
    add("Весь курс", p.tuition_min != null ? `A$${fmt(p.tuition_min)}` : null);
  } else if (p.source_id === "college_scorecard") {
    add("Выпускников за год", num(e.graduates) ? fmt(num(e.graduates)!) : null);
    add("Медианный доход через год", num(e.median_earnings_1y) != null ? `$${fmt(num(e.median_earnings_1y)!)}` : null);
  }
  if (num(e.quota_grant) != null) add("Грантовых мест", fmt(num(e.quota_grant)!));
  if (num(e.quota_contract) != null) add("Контрактных мест", fmt(num(e.quota_contract)!));
  if (num(e.quota_total) != null && num(e.quota_grant) == null) add("План приёма", fmt(num(e.quota_total)!));
  if (num(e.passing_score_grant) != null) add("Проходной балл (грант)", String(num(e.passing_score_grant)));
  if (num(e.passing_score_contract) != null) add("Проходной балл (контракт)", String(num(e.passing_score_contract)));
  if (num(e.applicants) != null && p.source_id !== "parcoursup") add("Заявлений", fmt(num(e.applicants)!));
  if (num(e.admitted) != null && p.source_id !== "parcoursup") add("Зачислено", fmt(num(e.admitted)!));
  if (num(e.applicants_foreign_degree) != null) add("Заявлений с зарубежным дипломом", fmt(num(e.applicants_foreign_degree)!));
  if (num(e.admitted_foreign_degree) != null) add("Зачислено с зарубежным дипломом", fmt(num(e.admitted_foreign_degree)!));
  const studentsN = num(e.students) ?? num(e.students_enrolled);
  if (studentsN != null) add("Студентов", fmt(studentsN));
  if (e.international === true) add("Программа", "международная");
  if (num(e.cutoff_score) != null) add(p.source_id === "es_ruct" ? "Проходная оценка (из 14)" : p.source_id === "no_dbh" ? "Проходной балл (Samordna opptak)" : "Проходная оценка", `${String(num(e.cutoff_score)).replace(".", ",")}${num(e.cutoff_year) ? ` (${num(e.cutoff_year)})` : ""}`);
  if (num(e.scholarship_percent) != null) add("Стипендия вуза", `до ${num(e.scholarship_percent)}% платы`);
  // Период платы — из источника: «за год» только если источник так говорит (иначе — «Плата» и пояснение источника).
  if (p.source_id !== "cricos" && p.tuition_min != null && p.currency) {
    add(tuitionYearly(p) ? "Плата за год" : "Плата", `${fmt(p.tuition_min)}${p.tuition_max && p.tuition_max !== p.tuition_min ? `–${fmt(p.tuition_max)}` : ""} ${p.currency}`);
  }
  if (typeof e.entrance === "string" && e.entrance) add("Вступительные", cut(e.entrance));
  if (p.source_id === "eacea_erasmus_mundus_catalogue") {
    const countries = Array.isArray(e.consortium_countries) ? e.consortium_countries.length : 0;
    if (countries) add("Стран в консорциуме", String(countries));
    add("Стипендия", "Erasmus Mundus — не у всех программ, сверь на сайте");
  }
  if (p.source_id === "onisep") {
    if (typeof e.certification_ru === "string" && e.certification_ru) add("Диплом", cut(e.certification_ru));
    if (num(e.cost_total_max) != null && p.tuition_min == null) add("Весь цикл", `до ${fmt(num(e.cost_total_max)!)} EUR`);
  }
  if (typeof e.application_deadline === "string" && /^\d{4}-\d{2}-\d{2}/.test(e.application_deadline)) {
    add("Подача до", new Date(e.application_deadline).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" }));
  }
  if (num(e.avg_entry_grade) != null) add("Средний балл поступивших (из 20)", String(num(e.avg_entry_grade)).replace(".", ","));
  if (num(e.completion_on_time) != null && num(e.completion_on_time)! <= 1) add("Заканчивают вовремя", `${Math.round(num(e.completion_on_time)! * 100)}%`);
  if (typeof e.extra_exam === "string" && e.extra_exam) add("Доп. экзамен", cut(e.extra_exam));
  if (p.duration_months) add("Длительность", `${p.duration_months} мес.`);
  return out;
}

/** Плата подписана источником как годовая (иначе — просто «Плата» и пояснение источника). */
export function tuitionYearly(p: Pick<CatalogProgram, "tuition_note">): boolean {
  return !p.tuition_note || (!/не подписан|не указан|not stated/i.test(p.tuition_note) && /год|year/i.test(p.tuition_note));
}
