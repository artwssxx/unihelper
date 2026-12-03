// Тайвань — открытые данные Министерства образования (data.gov.tw, Open Government Data License 1.0, совместима с CC BY 4.0):
//   6091  大專校院名錄 — справочник вузов (код, название, государственный/частный, город, сайт, система);
//   9621  大專校院各校科系別概況 — отделения по уровням (студенты, преподаватели, выпускники прошлого года);
//   24726 大專校院學雜費收費基準 — базовая плата за семестр (бакалавриат, дневная форма) по типам факультетов.
// Чистые функции: разбор строк CSV в записи вузов, программы (дневные: бакалавриат, магистратура, докторантура) и факты.

import type { FactDraft } from "./factDraft";
import type { DegreeLevel, ProgramRec } from "./programs";
import { ISCED_BROAD, academicYear, cellNum, cleanHost, twNameVariants, type AsiaInst } from "./asiaOpen";

export const TW_SOURCES = {
  directory: "tw_moe_directory",
  departments: "tw_moe_departments",
  tuition: "tw_moe_tuition",
} as const;
export const TW_ID_NAMESPACE = "tw_moe";
export const TW_URLS = {
  directory: "https://data.gov.tw/dataset/6091",
  departments: "https://data.gov.tw/dataset/9621",
  tuition: "https://data.gov.tw/dataset/24726",
} as const;

/** Учебный год Тайваня (民國): 114 → 2025. */
export const rocYear = (y: string | number) => Number(y) + 1911;

/** «[38]臺北市» / «30 臺北市» → «臺北市». */
export const twCity = (s: string | undefined) => (s ?? "").replace(/^\[\d+\]\s*|^\d+\s+/, "").trim() || null;

const CONTROL: Record<string, string> = { 公立: "Государственный вуз", 私立: "Частный вуз" };
const SYSTEM: Record<string, string> = { "1": "общий университетский профиль (一般)", "2": "технологический и профессиональный профиль (技職)", "3": "педагогический профиль (師範)" };

export type TwDirRow = { code: string; name: string; control: string | null; city: string | null; website: string | null; system: string | null; year: number };

/** Справочник: последняя редакция по каждому коду (в файле — все годы с 103). */
export function twDirectory(rows: Record<string, string>[]): Map<string, TwDirRow> {
  const out = new Map<string, TwDirRow>();
  for (const r of rows) {
    const code = (r["代碼"] ?? "").trim();
    const year = Number(r["學年度"]);
    if (!code || !Number.isFinite(year)) continue;
    const prev = out.get(code);
    if (prev && prev.year >= year) continue;
    out.set(code, {
      code,
      name: (r["學校名稱"] ?? "").trim(),
      control: (r["公/私立"] ?? "").trim() || null,
      city: twCity(r["縣市名稱"]),
      website: (r["網址"] ?? "").trim() || null,
      system: /\[(\d)\]/.exec(r["體系別"] ?? "")?.[1] ?? null,
      year,
    });
  }
  return out;
}

export function twTypeFact(d: TwDirRow): FactDraft | null {
  const control = d.control ? CONTROL[d.control] : null;
  if (!control) return null;
  const sys = d.system ? SYSTEM[d.system] : null;
  return {
    field: "institution_type",
    value: sys ? `${control}, ${sys}` : control,
    as_of: academicYear(rocYear(d.year)),
    source_url: TW_URLS.directory,
    note: "Справочник вузов Министерства образования Тайваня (大專校院名錄): форма собственности и система (общая, технологическая, педагогическая).",
  };
}

/** Уровень отделения (等級別) → уровень программы; пятилетние и двухлетние колледжи, «4+X» — не берём. */
export const TW_LEVEL: Record<string, { level: DegreeLevel; label: string }> = {
  "B 學士": { level: "bachelor", label: "Бакалавриат (學士)" },
  "B 四技": { level: "bachelor", label: "Бакалавриат технологического вуза, 4 года (四技)" },
  "C 二技": { level: "other", label: "Двухлетний бакалавриат для выпускников колледжей (二技)" },
  "C 二年制": { level: "other", label: "Двухлетний бакалавриат для выпускников колледжей (二年制)" },
  "M 碩士": { level: "master", label: "Магистратура (碩士)" },
  "D 博士": { level: "phd", label: "Докторантура (博士)" },
};
const UNDERGRAD = new Set(["B 學士", "B 四技", "C 二技", "C 二年制", "X 4+X"]);

export type TwDeptRow = Record<string, string>;
export const twLatestYear = (rows: TwDeptRow[]) => rows.reduce((m, r) => Math.max(m, Number(r["學年度"]) || 0), 0);

/** Программы: дневная форма (日), уровни из TW_LEVEL, есть студенты. */
export function twPrograms(rows: TwDeptRow[], year: number, dir: Map<string, TwDirRow>): ProgramRec[] {
  const out: ProgramRec[] = [];
  const start = rocYear(year);
  for (const r of rows) {
    if (Number(r["學年度"]) !== year || !(r["日間∕進修別"] ?? "").startsWith("D")) continue;
    const lv = TW_LEVEL[(r["等級別"] ?? "").trim()];
    const students = cellNum(r["學生數"]);
    if (!lv || !students) continue;
    const school = (r["學校代碼"] ?? "").trim();
    const dept = (r["科系代碼"] ?? "").trim();
    const name = (r["科系名稱"] ?? "").trim();
    if (!school || !dept || !name) continue;
    const d = dir.get(school);
    const inst = (r["學校名稱"] ?? "").trim() || d?.name || school;
    const city = twCity(r["縣市名稱"]) ?? d?.city ?? null;
    out.push({
      instKey: school,
      instName: inst,
      city,
      host: cleanHost(d?.website),
      row: {
        external_key: `tw_moe:${school}:${dept}:${(r["等級別"] ?? "").replace(/\s+/g, "")}:D`,
        source_id: TW_SOURCES.departments,
        institution_name: inst,
        country_code: "TW",
        city,
        name: name.slice(0, 300),
        degree_level: lv.level,
        field: ISCED_BROAD[dept.slice(0, 2)] ?? null,
        languages: [],
        duration_months: null,
        study_mode: "очная (дневная)",
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: academicYear(start),
        extra: {
          session: start,
          school_code: school,
          dept_code: dept,
          level: lv.label,
          students,
          teachers: cellNum(r["教師數"]),
          graduates_prev_year: cellNum(r["上學年度畢業生數"]),
        },
      },
    });
  }
  return out;
}

export type TwTotals = { students: number; undergrad: number; teachers: number; degreePrograms: number; name: string; city: string | null };

/** Итоги вуза за год: все уровни и формы (студенты, штатные преподаватели), отделения от бакалавриата (дневные). */
export function twTotals(rows: TwDeptRow[], year: number): Map<string, TwTotals> {
  const out = new Map<string, TwTotals>();
  for (const r of rows) {
    if (Number(r["學年度"]) !== year) continue;
    const code = (r["學校代碼"] ?? "").trim();
    if (!code) continue;
    const t = out.get(code) ?? { students: 0, undergrad: 0, teachers: 0, degreePrograms: 0, name: (r["學校名稱"] ?? "").trim(), city: twCity(r["縣市名稱"]) };
    const lvl = (r["等級別"] ?? "").trim();
    const st = cellNum(r["學生數"]) ?? 0;
    t.students += st;
    if (UNDERGRAD.has(lvl)) t.undergrad += st;
    t.teachers += cellNum(r["教師數"]) ?? 0;
    if (st > 0 && (r["日間∕進修別"] ?? "").startsWith("D") && TW_LEVEL[lvl]?.level && TW_LEVEL[lvl].level !== "other") t.degreePrograms++;
    out.set(code, t);
  }
  return out;
}

export function twFacts(t: TwTotals, year: number): FactDraft[] {
  const as_of = academicYear(rocYear(year));
  const base = { as_of, source_url: TW_URLS.departments };
  const out: FactDraft[] = [];
  if (t.students > 0) out.push({ ...base, field: "students_total", value: t.students, note: `Все студенты вуза в ${as_of} учебном году (${year} 學年度): все уровни, дневная и вечерняя формы — сумма по отделениям (大專校院各校科系別概況).` });
  if (t.undergrad > 0) out.push({ ...base, field: "students_undergrad", value: t.undergrad, note: "Студенты бакалавриата (學士, 四技, 二技) всех форм обучения — сумма по отделениям." });
  if (t.teachers > 0) out.push({ ...base, field: "staff_academic", value: t.teachers, note: "Штатные преподаватели (專任教師; с 110 學年度 — вместе с ассистентами), сумма по отделениям и колледжам вуза." });
  if (t.degreePrograms > 0) out.push({ ...base, field: "programs_count", value: t.degreePrograms, note: "Дневные программы бакалавриата, магистратуры и докторантуры, где есть студенты (отделение × уровень)." });
  return out;
}

/** Колонки платы: бакалавриат дневной формы по типам факультетов (副學士 — колледжи, не берём). */
export const TW_FEE_COLUMNS: Record<string, string> = {
  "日間學制學士班學雜費收費基準-醫學系": "медицина (醫學系)",
  "日間學制學士班學雜費收費基準-牙醫學系": "стоматология (牙醫學系)",
  "日間學制學士班學雜費收費基準-醫學院": "медицинские специальности (醫學院)",
  "日間學制學士班學雜費收費基準-工學院": "инженерия (工學院)",
  "日間學制學士班學雜費收費基準-理農學院": "естественные науки и сельское хозяйство (理農學院)",
  "日間學制學士班學雜費收費基準-商學院": "бизнес (商學院)",
  "日間學制學士班學雜費收費基準-文法學院": "гуманитарные науки и право (文法學院)",
  "日間學制學士班學雜費收費基準-其他": "прочие (其他)",
};

const fmtNum = (n: number) => Math.round(n).toLocaleString("ru-RU");

/** Плата за семестр: последний год по каждому вузу → текстовый факт с диапазоном и разбивкой по факультетам. */
export function twTuitionFacts(rows: Record<string, string>[]): Map<string, { year: number; fact: FactDraft }> {
  const latest = new Map<string, Record<string, string>>();
  for (const r of rows) {
    const code = (r["學校統計處代碼"] ?? "").trim();
    if (!code) continue;
    const prev = latest.get(code);
    if (!prev || Number(r["學年度"]) > Number(prev["學年度"])) latest.set(code, r);
  }
  const out = new Map<string, { year: number; fact: FactDraft }>();
  for (const [code, r] of latest) {
    const parts: { label: string; v: number }[] = [];
    for (const [col, label] of Object.entries(TW_FEE_COLUMNS)) {
      const v = cellNum(r[col]);
      if (v && v > 0) parts.push({ label, v });
    }
    if (!parts.length) continue;
    const year = Number(r["學年度"]);
    const min = Math.min(...parts.map((p) => p.v));
    const max = Math.max(...parts.map((p) => p.v));
    const as_of = academicYear(rocYear(year));
    out.set(code, {
      year,
      fact: {
        field: "tuition_note",
        value: `Бакалавриат (дневная форма), ${as_of}: ${min === max ? fmtNum(min) : `${fmtNum(min)}–${fmtNum(max)}`} TWD за семестр`,
        as_of,
        source_url: TW_URLS.tuition,
        note: `Базовая плата за обучение и сборы (學雜費收費基準) для граждан Тайваня, за семестр: ${parts.map((p) => `${p.label} — ${fmtNum(p.v)}`).join("; ")}. Плату для иностранных студентов вуз устанавливает сам — сверь на сайте вуза.`.slice(0, 1000),
      },
    });
  }
  return out;
}

/** Вузы для сопоставления: справочник + итоги отделений (создавать — только с сайтом и программами от бакалавриата). */
export function twInstitutions(dir: Map<string, TwDirRow>, totals: Map<string, TwTotals>, codes: Iterable<string>): AsiaInst[] {
  const out: AsiaInst[] = [];
  for (const code of codes) {
    const d = dir.get(code);
    const t = totals.get(code);
    const name = d?.name || t?.name;
    if (!name) continue;
    const host = cleanHost(d?.website);
    out.push({
      key: code,
      name,
      lang: "zh",
      city: d?.city ?? t?.city ?? null,
      host,
      website: host ? `https://${host}` : null,
      altNames: twNameVariants(name),
      size: t?.students ?? null,
      create: Boolean(host && t && t.degreePrograms > 0),
    });
  }
  return out;
}
