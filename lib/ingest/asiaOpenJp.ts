// Япония — «大学基本情報» NIAD (Национальный институт академических степеней и оценки качества), Excel на
// https://portal.niad.ac.jp/ptrt/table.html: данные государственных (国立) и публичных (公立) вузов на 1 мая года.
// Условие источника — указать «出典：大学改革支援・学位授与機構「大学基本情報」» (при переработке — «…を加工して作成»).
// Частных вузов в наборе нет. Таблицы: 7-A студенты, 7-B преподаватели, 8-D отделения бакалавриата (студенты, заявления,
// зачисленные), 9-I/9-H магистратура и докторантура (заявления, зачисленные, в т. ч. выпускники зарубежных вузов; студенты),
// 11 иностранные студенты. Чистые функции над строками листа (string[][] из readXlsx).

import type { FactDraft } from "./factDraft";
import type { DegreeLevel, ProgramRec } from "./programs";
import { academicYear, cellNum, columnsOf, type AsiaInst } from "./asiaOpen";

export const JP_SOURCE = "jp_niad_basic_info";
export const JP_ID_NAMESPACE = "mext_school_code";
export const JP_PAGE = "https://portal.niad.ac.jp/ptrt/table.html";

/** Файлы набора года: ключ → имя в архиве R08.zip («2026_07go_A.xlsx»). */
export const JP_FILES = ["07go_A", "07go_B", "08go_D", "09go_I", "09go_H", "11go_gkssu"] as const;
export type JpFile = (typeof JP_FILES)[number];
export const jpFileName = (year: number, f: JpFile) => `${year}_${f}.xlsx`;
/** Год → код архива: 2026 → R08 (Рэйва 8). */
export const jpReiwa = (year: number) => `R${String(year - 2018).padStart(2, "0")}`;

/**
 * Лист «大学基本情報»: над данными несколько строк шапки, последняя — машинные подписи («年度», «学校コード», «計_男»…).
 * Возвращает записи «подпись → значение» только для строк данных (год из 4 цифр, код школы).
 */
export function jpRecords(rows: string[][]): Record<string, string>[] {
  let head = -1;
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    if ((rows[i][0] ?? "").trim() === "年度" && (rows[i][1] ?? "").trim() === "学校コード") head = i;
  }
  if (head < 0) return [];
  const cols = columnsOf(rows[head]);
  const out: Record<string, string>[] = [];
  for (const r of rows.slice(head + 1)) {
    if (!/^\d{4}$/.test((r[0] ?? "").trim()) || !(r[1] ?? "").trim()) continue;
    const rec: Record<string, string> = {};
    for (const [k, i] of cols) rec[k] = (r[i] ?? "").trim();
    out.push(rec);
  }
  return out;
}

/**
 * Код школы MEXT (13 знаков): вид (F1 — университет, F2 — колледж 短期大学), префектура (2), учредитель (1 — 国立,
 * 2 — 公立, 3 — 私立), признак кампуса, номер, контрольная цифра.
 */
export function jpCodeInfo(code: string): { kind: "university" | "junior_college" | null; control: "national" | "public" | "private" | null } {
  const kind = code.startsWith("F1") ? "university" : code.startsWith("F2") ? "junior_college" : null;
  const c = code[4];
  const control = c === "1" ? "national" : c === "2" ? "public" : c === "3" ? "private" : null;
  return { kind, control };
}

const TYPE_TEXT: Record<string, string> = {
  "university:national": "Национальный университет (国立大学)",
  "university:public": "Публичный университет префектуры или города (公立大学)",
  "university:private": "Частный университет (私立大学)",
  "junior_college:national": "Национальный двухгодичный колледж (国立短期大学)",
  "junior_college:public": "Публичный двухгодичный колледж (公立短期大学)",
  "junior_college:private": "Частный двухгодичный колледж (私立短期大学)",
};

const n = (v: string | undefined) => cellNum(v ?? "") ?? 0;
const pair = (r: Record<string, string>, k: string) => n(r[`${k}_男`]) + n(r[`${k}_女`]);

export type JpSchool = {
  code: string;
  name: string;
  students: number;
  undergrad: number;
  intl: number | null;
  staff: number | null;
  applicants: number | null;
};

/** Итоги по вузам из 7-A (студенты), 7-B (преподаватели), 11 (иностранцы), 8-D (заявления на бакалавриат). */
export function jpSchools(t: { A: Record<string, string>[]; B: Record<string, string>[]; D: Record<string, string>[]; F: Record<string, string>[] }): Map<string, JpSchool> {
  const out = new Map<string, JpSchool>();
  const get = (code: string, name: string) => {
    let s = out.get(code);
    if (!s) {
      s = { code, name, students: 0, undergrad: 0, intl: null, staff: null, applicants: null };
      out.set(code, s);
    }
    return s;
  };
  for (const r of t.A) {
    const s = get(r["学校コード"], r["学校名"]);
    // Студенты программ: докторантура, магистратура, профессиональная магистратура, бакалавриат (без вольнослушателей).
    s.students += pair(r, "博士") + pair(r, "修士") + pair(r, "専門") + pair(r, "本科");
    s.undergrad += pair(r, "本科");
  }
  for (const r of t.B) {
    if (r["学部名"] !== "計") continue;
    const v = cellNum(r["計_計"]);
    if (v != null) get(r["学校コード"], r["学校名"]).staff = v;
  }
  for (const r of t.F) {
    // Строки «計» по виду: 国費留学生 (стипендиаты правительства), 私費留学生 (за свой счёт); иностранцы-резиденты не считаются.
    if (r["国籍名"] !== "計" || !(r["種類"] === "国費留学生" || r["種類"] === "私費留学生")) continue;
    const s = get(r["学校コード"], r["学校名"]);
    s.intl = (s.intl ?? 0) + pair(r, "計");
  }
  for (const r of t.D) {
    if (r["学科"] === "計") continue;
    const s = get(r["学校コード"], r["大学名"]);
    const a = pair(r, "志願者");
    if (a > 0) s.applicants = (s.applicants ?? 0) + a;
  }
  return out;
}

export function jpFacts(s: JpSchool, year: number): FactDraft[] {
  const as_of = `${year}-05-01`;
  const base = { as_of, source_url: JP_PAGE };
  const { kind, control } = jpCodeInfo(s.code);
  const out: FactDraft[] = [];
  const type = kind && control ? TYPE_TEXT[`${kind}:${control}`] : null;
  if (type) out.push({ ...base, field: "institution_type", value: type, note: "По коду школы MEXT (учредитель: государство, префектура или город)." });
  if (s.students > 0) out.push({ ...base, field: "students_total", value: s.students, note: "Студенты бакалавриата, магистратуры, докторантуры и профессиональной магистратуры на 1 мая (дневные и вечерние), без вольнослушателей и исследовательских студентов." });
  if (kind === "university" && s.undergrad > 0) out.push({ ...base, field: "students_undergrad", value: s.undergrad, note: "Студенты бакалавриата (学部) на 1 мая." });
  if (s.intl != null) {
    out.push({ ...base, field: "students_intl", value: s.intl, note: "Иностранные студенты со статусом 留学生 (стипендиаты правительства Японии и обучающиеся за свой счёт) в программах вуза на 1 мая; без вольнослушателей и исследовательских студентов." });
    if (s.students > 0 && s.intl <= s.students) out.push({ ...base, field: "intl_share", value: Math.round((s.intl / s.students) * 1000) / 1000, note: "Иностранные студенты (留学生) делённые на всех студентов программ того же года." });
  }
  if (s.staff != null && s.staff > 0) out.push({ ...base, field: "staff_academic", value: s.staff, note: "Штатные преподаватели (本務者): ректор, проректоры, профессора, доценты, лекторы, ассистенты." });
  if (s.applicants != null) out.push({ ...base, field: "applicants_total", value: s.applicants, note: `Заявлений на бакалавриат (学科別入学志願者数) при приёме ${year} года — сумма по отделениям.` });
  return out;
}

/** Вузы для сопоставления: только по названию (сайта в наборе нет) — новые не создаём, чтобы не дублировать ROR. */
export function jpInstitutions(schools: Map<string, JpSchool>): AsiaInst[] {
  return [...schools.values()].map((s) => ({
    key: s.code,
    name: s.name,
    lang: "ja",
    city: null,
    host: null,
    website: null,
    // «公立千歳科学技術大学» в ROR бывает без «公立».
    altNames: s.name.startsWith("公立") ? [s.name.slice(2)] : [],
    size: s.students || null,
    create: false,
  }));
}

const GRAD_LEVEL: Record<string, { level: DegreeLevel; label: string }> = {
  "1": { level: "master", label: "Магистратура (修士課程)" },
  "2": { level: "master", label: "Магистратура — первая ступень докторантуры (博士前期課程)" },
  "3": { level: "phd", label: "Докторантура (博士後期課程)" },
  "4": { level: "phd", label: "Докторантура с магистратурой (一貫制博士課程)" },
  "5": { level: "master", label: "Профессиональная магистратура (専門職学位課程)" },
};

const mode = (dn: string) => (dn === "2" ? "вечерняя" : "очная (дневная)");

/** Бакалавриат (8-D): отделения университетов с приёмом последних лет (1–2 курс или зачисленные). */
export function jpUndergrad(rows: Record<string, string>[], year: number): ProgramRec[] {
  const out: ProgramRec[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const code = r["学校コード"];
    if (r["学科"] === "計" || !r["学科"] || jpCodeInfo(code).kind !== "university") continue;
    const recent = pair(r, "1年") + pair(r, "2年");
    const admitted = pair(r, "入学者");
    const students = pair(r, "計");
    if (recent + admitted <= 0) continue;
    let key = `niad:${code}:${r["学部番号"]}:${r["所在地"]}:${r["昼夜別"]}:${r["符号"]}`;
    if (seen.has(key)) key += `:${r["学科"]}`;
    seen.add(key);
    const name = `${r["学部名"]} ${r["学科"]}`.replace(/\s+/g, " ").trim();
    const applicants = pair(r, "志願者");
    out.push(prog(code, r["大学名"], key, name, "bachelor", year, r["昼夜別"], {
      level: r["課程別"] === "1" ? "Профессиональный бакалавриат (学士(専門職)課程)" : "Бакалавриат (学部)",
      faculty: r["学部名"], students, ...(applicants > 0 ? { applicants } : {}), ...(admitted > 0 ? { admitted } : {}),
    }));
  }
  return out;
}

/** Магистратура и докторантура (9-I заявления/зачисленные + 9-H студенты). */
export function jpGraduate(intake: Record<string, string>[], students: Record<string, string>[], year: number): ProgramRec[] {
  const key = (r: Record<string, string>) => [r["学校コード"], r["研究科番号"], r["所在地"], r["昼夜別"], r["課程別"], r["符号"], r["専攻"]].join("|");
  const st = new Map<string, number>();
  for (const r of students) if (r["専攻"] !== "計") st.set(key(r), (st.get(key(r)) ?? 0) + (cellNum(r["計_計"]) ?? 0));
  const out: ProgramRec[] = [];
  const seen = new Set<string>();
  for (const r of intake) {
    const code = r["学校コード"];
    const lv = GRAD_LEVEL[r["課程別"]];
    if (r["専攻"] === "計" || !r["専攻"] || !lv || jpCodeInfo(code).kind !== "university") continue;
    const applicants = pair(r, "志願_計");
    const admitted = pair(r, "入学_計");
    const count = st.get(key(r)) ?? 0;
    if (applicants + admitted + count <= 0) continue;
    let ext = `niad:${code}:${r["研究科番号"]}:${r["所在地"]}:${r["昼夜別"]}:${r["課程別"]}:${r["符号"]}`;
    if (seen.has(ext)) ext += `:${r["専攻"]}`;
    seen.add(ext);
    const fa = pair(r, "志願_外国");
    const fm = pair(r, "入学_外国");
    out.push(prog(code, r["大学名"], ext, `${r["研究科名"]} ${r["専攻"]}`.replace(/\s+/g, " ").trim(), lv.level, year, r["昼夜別"], {
      level: lv.label, faculty: r["研究科名"], ...(count > 0 ? { students: count } : {}),
      applicants, admitted, applicants_foreign_degree: fa, admitted_foreign_degree: fm,
    }));
  }
  return out;
}

function prog(code: string, inst: string, key: string, name: string, level: DegreeLevel, year: number, dn: string, extra: Record<string, unknown>): ProgramRec {
  return {
    instKey: code,
    instName: inst,
    city: null,
    host: null,
    row: {
      external_key: key,
      source_id: JP_SOURCE,
      institution_name: inst,
      country_code: "JP",
      city: null,
      name: name.slice(0, 300),
      degree_level: level,
      field: null,
      languages: [],
      duration_months: null,
      study_mode: mode(dn),
      official_url: null,
      tuition_min: null,
      tuition_max: null,
      currency: null,
      tuition_note: null,
      academic_year: academicYear(year),
      extra: { session: year, school_code: code, ...extra },
    },
  };
}

