// Центральная Азия → каталог: Казахстан (ЕПВО — реестр образовательных программ и паспорта вузов; открытый набор НОБД
// на портале ashyq.data.gov.kz), Кыргызстан (EduGate — приём иностранных граждан: план, язык, форма, сумма оплаты).
// Таджикистан (план приёма НЦТ, PDF) — в centralAsiaTj.ts. Чистые функции: разбор записей, уровни, языки, названия.
// Персональные данные (ФИО сотрудников, ИИН руководителя, контакты) не берём: из записей источников читаются только поля программ и вузов.

import { hostOf, normName } from "./normalize";
import type { DegreeLevel, ProgramRec, ProgramRow } from "./programs";

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
/** «2026» → «2026/27». */
export const academicYear = (y: number) => `${y}/${String(y + 1).slice(2)}`;

// ── Названия вузов ──────────────────────────────────────────────────────────

/** Организационно-правовые формы в начале/конце названия (ru, kk) — для чистого названия и сравнения. */
const LEGAL = [
  "некоммерческое акционерное общество", "акционерное общество", "товарищество с ограниченной ответственностью",
  "республиканское государственное предприятие на праве хозяйственного ведения", "республиканское государственное казенное предприятие",
  "республиканское государственное учреждение", "государственное учреждение", "негосударственное учреждение образования",
  "частное учреждение", "учреждение образования", "образовательное учреждение", "учреждение", "некоммерческое учреждение",
  "коммерциялық емес акционерлік қоғамы", "коммерциялық емес акционерлік қоғам", "акционерлік қоғамы", "жауапкершілігі шектеулі серіктестігі",
  "шаруашылық жүргізу құқығындағы республикалық мемлекеттік кәсіпорны", "республикалық мемлекеттік мекемесі", "білім беру мекемесі", "мекемесі",
  "нао", "ао", "тоо", "ргп на пхв", "ргп", "ргу", "ргкп", "уо", "ну", "чу", "каақ", "кеақ", "ке ақ", "ке аақ", "ақ", "жшс",
  "non-profit joint-stock company", "non-profit joint stock company", "non-commercial joint-stock company", "non-commercial joint stock company",
  "joint-stock company", "joint stock company", "limited liability partnership", "private institution", "educational institution",
  "npjsc", "ncjsc", "njsc", "jsc", "llp", "nao", "rse",
];
const LEGAL_RE = new RegExp(`^(?:${LEGAL.map((s) => s.replace(/\s+/g, "\\s+")).join("|")})(?=\\s|["«“„]|$)\\s*|\\s+(?:${LEGAL.map((s) => s.replace(/\s+/g, "\\s+")).join("|")})\\s*$`, "giu");

/**
 * Название без организационно-правовой формы и кавычек: «НАО "Медицинский университет Астана"» → «Медицинский университет Астана».
 * Хвост «Министерства … Республики Казахстан» тоже отбрасываем.
 */
export function cleanOrgName(s: string | null | undefined): string {
  let t = (s ?? "").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEGAL_RE, "").trim();
  // Хвост ведомственной принадлежности («… Министерства здравоохранения Республики Казахстан»). \b в JS не работает с кириллицей.
  t = t.replace(/\s+(министерства|министерство|при министерстве|мз рк|қазақстан республикасы)(?=[\s,."»”]|$).*$/iu, "").trim();
  t = t.replace(/^["«“„']+|["»”'"]+$/g, "").replace(/["«»“”„]/g, "").replace(/\s+/g, " ").trim();
  return t;
}

/**
 * Ядро названия для сравнения разных написаний: без формы собственности, без кавычек и без части «имени …» /
 * «ба номи …» (тадж.) / «… атындағы» (каз.): «Донишгоҳи давлатии Хуҷанд ба номи академик Б. Ғафуров» → «донишгоҳи давлатии хуҷанд».
 */
export function coreName(s: string | null | undefined): string {
  let t = normName(cleanOrgName(s));
  t = t.replace(/\s(ба номи|имени|им|named after)\s.*$/u, "");
  // Казахский порядок: «әл фараби атындағы қазақ ұлттық университеті» → «қазақ ұлттық университеті».
  t = t.replace(/^.*\sатындағы\s/u, "");
  // «Государственный» в названии то есть, то нет (ROR: «… State Medical University», НОБД: «… медицинский университет»).
  // normName уже превратил «й» в «и»: «государственныи».
  t = t.replace(/(^|\s)(государственн(?:ыи|ая|ого|ои)|мемлекеттік|давлатии)(?=\s|$)/gu, " ");
  return t.replace(/\s+/g, " ").trim();
}

// ── Казахстан: НОБД (ashyq.data.gov.kz, CC BY 4.0) ──────────────────────────

export interface KzNobdInst {
  id: string;
  nameRu: string;
  shortRu: string | null;
  nameKk: string | null;
  shortKk: string | null;
  host: string | null;
  city: string | null;
  founded: number | null;
  /** Дата выгрузки (SDU_LOAD_IN_DT) — ISO-дата. */
  asOf: string | null;
}

/** Дата Excel (число дней от 1899-12-30) или «2024-09-16 17:53:16» → «2024-09-16». */
export function excelDate(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const n = Number(s);
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).toISOString().slice(0, 10);
}

/** «г.Семей» → «Семей»; районы городов («Медеуский район», «район Сарыарка») — не город. */
export function kzCity(area: string | null | undefined, region: string | null | undefined): string | null {
  const a = (area ?? "").trim();
  const m = /^г\.\s*(.+)$/u.exec(a);
  if (m) return m[1].trim();
  const r = (region ?? "").trim();
  const rm = /^г\.\s*(.+)$/u.exec(r);
  return rm ? rm[1].trim() : null;
}

/** Строка НОБД «Организации высшего образования» (ключи в нижнем или верхнем регистре). */
export function nobdRecord(raw: Record<string, string>): KzNobdInst | null {
  const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), (v ?? "").trim()]));
  const id = r.education_center_id;
  const nameRu = clip(r.fullname_ru, 400);
  if (!id || !nameRu) return null;
  const est = /^(\d{4})-/.exec(r.establish_date ?? "");
  const year = est ? Number(est[1]) : null;
  return {
    id,
    nameRu,
    shortRu: clip(r.shortname_ru, 300),
    nameKk: clip(r.fullname_kz, 400),
    shortKk: clip(r.shortname_kz, 300),
    host: hostOf(r.web_address ? (/^https?:\/\//i.test(r.web_address) ? r.web_address : `http://${r.web_address}`) : null),
    city: kzCity(r.area_name, r.region_name),
    founded: year && year >= 1800 && year <= new Date().getUTCFullYear() ? year : null,
    asOf: excelDate(r.sdu_load_in_dt),
  };
}

// ── Казахстан: ЕПВО (epvo.kz) ───────────────────────────────────────────────

const CYR_LAT: Record<string, string> = { В: "B", М: "M", Д: "D", Р: "R" };

/** Код образовательной программы из начала названия: «6В10103 Общая медицина» (кириллическая В) → { code: "6B10103", name: "Общая медицина" }. */
export function kzProgramName(s: string | null | undefined): { code: string | null; name: string } {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  const m = /^([5-8])\s?([A-ZА-Я])\s?(\d{5,6})\b\s*[-–.:]?\s*/u.exec(t);
  const strip = (x: string) => x.replace(/^["«“„]+|["»”"]+$/g, "").trim();
  if (!m) return { code: null, name: strip(t) };
  const letter = CYR_LAT[m[2]] ?? m[2];
  return { code: `${m[1]}${letter}${m[3]}`, name: strip(t.slice(m[0].length)) || strip(t) };
}

/** Уровень по коду программы РК: 6B — бакалавриат, 7M — магистратура, 8D — докторантура, 7R — резидентура. Старые 5B/6M/6D тоже. */
export function kzLevel(code: string | null): DegreeLevel | null {
  if (!code) return null;
  const p = code.slice(0, 2);
  if (p === "6B" || p === "5B") return "bachelor";
  if (p === "7M" || p === "6M") return "master";
  if (p === "8D" || p === "6D") return "phd";
  if (p === "7R") return "other";
  return null;
}

/** Язык обучения в фильтре реестра ЕПВО (studyLang) → код ISO. */
export const EPVO_LANG: Record<number, string> = { 1: "ru", 2: "kk", 3: "en" };

/** Минимальная запись реестра образовательных программ (только поля программы — без сведений о сотрудниках и экспертах). */
export interface EpvoRegEntry {
  regNo: string;
  univId: number;
  code: string | null;
  nameRu: string;
  nameKk: string | null;
  nameEn: string | null;
  degree: number | null;
  years: number | null;
  credits: number | null;
  accredited: boolean | null;
  /** NO | DDOP (двудипломная) | SOP (совместная). */
  distinct: string | null;
  partner: string | null;
  gop: number | null;
  eduType: string | null;
  excluded: boolean;
}

/** Запись реестра (dto) → минимальная; исключённые из реестра помечаются. */
export function epvoRegEntry(d: Record<string, unknown>): EpvoRegEntry | null {
  const regNo = typeof d.registrationNumber === "string" ? d.registrationNumber.trim() : "";
  const univId = typeof d.universityId === "number" ? d.universityId : null;
  const ru = kzProgramName(d.eduProgramNameRu as string);
  if (!regNo || univId == null || !ru.name) return null;
  const kk = kzProgramName(d.eduProgramNameKz as string);
  const en = kzProgramName(d.eduProgramNameEn as string);
  const period = Array.isArray(d.trainingPeriod) ? Number(String(d.trainingPeriod[0]).replace(",", ".")) : NaN;
  const partner = d.universityPartner as { nameRu?: string | null } | null;
  return {
    regNo,
    univId,
    code: ru.code ?? kk.code ?? en.code,
    nameRu: ru.name,
    nameKk: kk.name || null,
    nameEn: en.name || null,
    degree: typeof d.academicDegree === "number" ? d.academicDegree : null,
    years: Number.isFinite(period) && period > 0 && period < 10 ? period : null,
    credits: typeof d.creditsCount === "number" ? d.creditsCount : null,
    accredited: typeof d.hasAccreditation === "boolean" ? d.hasAccreditation : null,
    distinct: typeof d.distinctType === "string" ? d.distinctType : null,
    partner: partner?.nameRu ? clip(partner.nameRu, 200) : null,
    gop: typeof d.groupEduProgram === "number" ? d.groupEduProgram : null,
    eduType: typeof d.eduType === "string" ? d.eduType : null,
    excluded: d.appStatus === "EXCLUDED" || Boolean(d.excludedDate),
  };
}

/** Программа из паспорта вуза (edu-process): стоимость за текущий год и аккредитация, по коду. */
export interface EpvoPassportProg {
  code: string;
  cost: number | null;
  accredited: boolean | null;
}

export function epvoPassportProgs(d: { eduPrograms?: unknown }): Map<string, EpvoPassportProg> {
  const out = new Map<string, EpvoPassportProg>();
  for (const p of Array.isArray(d.eduPrograms) ? (d.eduPrograms as Record<string, unknown>[]) : []) {
    const name = p.name as { ru?: string; kz?: string; en?: string } | null;
    const code = kzProgramName(name?.ru ?? name?.kz ?? name?.en ?? "").code;
    if (!code) continue;
    const cost = typeof p.cost === "number" && p.cost > 0 ? p.cost : null;
    const prev = out.get(code);
    // Дубли кода в паспорте — берём запись со стоимостью.
    if (!prev || (prev.cost == null && cost != null)) out.set(code, { code, cost, accredited: typeof p.accredited === "boolean" ? p.accredited : null });
  }
  return out;
}

export interface EpvoUniv { id: number; nameRu: string; nameKk: string | null; nameEn: string | null }
export type EpvoGop = { code: string | null; nameRu: string };

const DISTINCT: Record<string, string> = { DDOP: "двудипломная программа", SOP: "совместная программа" };

/** Программа ЕПВО → запись каталога (бакалавриат и магистратура). */
export function epvoProgram(e: EpvoRegEntry, u: EpvoUniv, langs: string[], passport: EpvoPassportProg | undefined, gop: EpvoGop | undefined, year: number): ProgramRec | null {
  if (e.excluded) return null;
  const level = kzLevel(e.code);
  if (level !== "bachelor" && level !== "master") return null;
  const cost = passport?.cost ?? null;
  const row: ProgramRow = {
    external_key: `epvo:${e.regNo}`,
    source_id: "epvo",
    institution_name: u.nameRu,
    country_code: "KZ",
    city: null,
    name: clip(e.nameRu, 300)!,
    degree_level: level,
    field: gop ? clip(`${gop.code ? `${gop.code} ` : ""}${gop.nameRu}`, 200) : null,
    languages: [...new Set(langs)].sort((a, b) => ["kk", "ru", "en"].indexOf(a) - ["kk", "ru", "en"].indexOf(b)),
    duration_months: e.years ? Math.round(e.years * 12) : null,
    study_mode: null,
    official_url: null,
    tuition_min: cost,
    tuition_max: cost,
    currency: cost != null ? "KZT" : null,
    tuition_note: cost != null ? "стоимость обучения за текущий учебный год по паспорту вуза в ЕПВО (для граждан РК; для иностранцев может отличаться)" : null,
    academic_year: academicYear(year),
    extra: {
      session: year,
      code: e.code,
      registration_number: e.regNo,
      name_kk: e.nameKk,
      name_en: e.nameEn,
      credits: e.credits,
      accredited: passport?.accredited ?? e.accredited ?? undefined,
      program_type: DISTINCT[e.distinct ?? ""] ?? undefined,
      partner_university: e.partner ?? undefined,
      new_program: e.eduType === "2" || e.eduType === "3" ? true : undefined,
      grants_note: "Госгранты РК распределяются по группам образовательных программ (ГОП) на конкурсе ЕНТ; число грантов по программе ЕПВО открыто не публикует.",
    },
  };
  return { instKey: String(e.univId), instName: u.nameRu, city: null, host: null, row };
}

/** Языки обучения из паспорта (строка «казахский, английский, русский») или из числа студентов по языкам. */
export function kzLanguagesText(passport: string | null | undefined, byLang: Record<string, number> | null | undefined): string | null {
  const t = (passport ?? "").replace(/\s+/g, " ").trim();
  if (t) return t.replace(/multilingual/i, "полиязычное").replace(/мультиязычн\S*/i, "полиязычное");
  const names: Record<string, string> = { "1": "русский", "2": "казахский", "3": "английский" };
  const list = Object.entries(byLang ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k]) => names[k]).filter(Boolean);
  return list.length ? list.join(", ") : null;
}

// ── Кыргызстан: EduGate (edugate.ilim.gov.kg) ───────────────────────────────

export interface KgSpec {
  id_faculty: number;
  faculty: string | null;
  id_direction: number;
  direction_cipher: string | null;
  direction: string | null;
  specialty: string | null;
  learning: string | null;
  control_type: string | null;
  bk: string | null;
  el: string | null;
  plan: number | null;
  smeta_education: number | null;
  smeta_near_abroad: number | null;
  smeta_far_abroad: number | null;
  kol: string | number | null;
}

export interface KgPlan {
  id_plan: number;
  id_university: number;
  id_faculty: number;
  id_specialty: number;
  specialty: string | null;
  specialty_en: string | null;
  faculty_en: string | null;
  kol_plan: number | null;
  total: number | null;
}

export const KG_LANG: Record<string, string> = { "русский": "ru", "английский": "en", "кыргызский": "ky", "киргизский": "ky", "турецкий": "tr", "арабский": "ar", "казахский": "kk", "узбекский": "uz", "китайский": "zh", "немецкий": "de" };

/** Уровень и форма по полю «learning» EduGate; null — не программа высшего образования (курсы). */
export function kgLevel(learning: string | null, specialty: string | null, cipher: string | null): { level: DegreeLevel; mode: string | null } | null {
  const l = (learning ?? "").toLowerCase();
  const s = (specialty ?? "").toLowerCase();
  const mode = /заоч|дистан/.test(l) ? "заочная / дистанционная" : /вечер/.test(l) ? "вечерняя" : /оч/.test(l) ? "очная" : null;
  if (/подготовит/.test(s)) return { level: "foundation", mode };
  if (/^курс/.test(s) || (cipher ?? "").startsWith("00")) return null;
  if (/бакалавр/.test(l)) return { level: "bachelor", mode };
  if (/магистр/.test(l)) return { level: "master", mode };
  if (/phd|аспирант|докторант/.test(l)) return { level: "phd", mode };
  if (/ординатур|интернатур/.test(l)) return { level: "other", mode };
  // «Очное», «Заочное / Дистанционное», «Вечернее» — первое высшее (бакалавриат или специалитет, например «Лечебное дело»).
  return { level: "bachelor", mode };
}

const posNum = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

const kgNorm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** План приёма EduGate (с id_plan) для строки специальности вуза: по факультету и названию, при повторе — по числу мест. */
export function kgPlanFor(spec: KgSpec, univ: number, plans: KgPlan[]): KgPlan | null {
  const c = plans.filter((p) => p.id_university === univ && p.id_faculty === spec.id_faculty && kgNorm(p.specialty) === kgNorm(spec.specialty));
  if (c.length === 1) return c[0];
  const byPlan = c.filter((p) => p.kol_plan === spec.plan);
  return byPlan.length === 1 ? byPlan[0] : null;
}

/** Специальность вуза EduGate → программа каталога. year — год приёма (2026 → 2026/27). */
export function kgProgram(spec: KgSpec, univ: { id: number; name: string; host: string | null }, plan: KgPlan | null, year: number): ProgramRec | null {
  const name = clip(spec.specialty ?? spec.direction, 300);
  if (!name) return null;
  const lv = kgLevel(spec.learning, name, spec.direction_cipher);
  if (!lv) return null;
  const lang = KG_LANG[kgNorm(spec.el)];
  const near = posNum(spec.smeta_near_abroad);
  const key = plan ? `${plan.id_plan}` : `${univ.id}-${spec.id_faculty}-${spec.id_direction}-${normName(`${name} ${spec.learning ?? ""} ${spec.el ?? ""}`).replace(/\s+/g, "-").slice(0, 80)}`;
  return {
    instKey: String(univ.id),
    instName: univ.name,
    city: null,
    host: univ.host,
    row: {
      external_key: `kg_edugate:${year}:${key}`,
      source_id: "kg_edugate",
      institution_name: univ.name,
      country_code: "KG",
      city: null,
      name,
      degree_level: lv.level,
      field: clip(spec.faculty, 200),
      languages: lang ? [lang] : [],
      duration_months: null,
      study_mode: lv.mode,
      official_url: null,
      tuition_min: near,
      tuition_max: near,
      currency: near != null ? "KGS" : null,
      tuition_note: near != null
        ? "сумма оплаты для граждан стран ближнего зарубежья (СНГ, в т. ч. Узбекистан) по данным EduGate; период оплаты в источнике не подписан (обычно — за учебный год), сверь с вузом"
        : null,
      academic_year: academicYear(year),
      extra: {
        session: year,
        quota_contract: posNum(spec.plan),
        quota_total: posNum(spec.plan),
        applicants: plan ? posNum(plan.total) ?? posNum(spec.kol) : posNum(spec.kol),
        cipher: spec.direction_cipher,
        direction: spec.direction,
        name_en: plan?.specialty_en ?? undefined,
        learning: spec.learning,
        entrance: spec.control_type,
        fee_local: posNum(spec.smeta_education),
        fee_near_abroad: near,
        fee_far_abroad: posNum(spec.smeta_far_abroad),
        admission: "приём иностранных граждан через EduGate (контракт)",
      },
    },
  };
}
