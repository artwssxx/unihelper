// Таиланд — открытые данные Министерства высшего образования (data.mhesi.go.th, CKAN; лицензия в карточках наборов
// не указана — «License not specified»): действующие учебные программы (univ_cur_11_01, ISCED 2013), студенты по вузам
// (univ_std_11_01, 2567 учебный год, 2-й семестр) и иностранные студенты (univ_std_11_03, 2566–2568, 1-й семестр).
// Вузы — по тайскому названию головного кампуса (UNIV_MASTERNAME_TH): кодов вузов в наборах нет.

import type { FactDraft } from "./factDraft";
import type { DegreeLevel, ProgramRec } from "./programs";
import { ISCED_BROAD, academicYear, cellNum, type AsiaInst } from "./asiaOpen";

export const TH_SOURCE = "th_mhesi_opendata";
export const TH_NAMESPACE = "th_mhesi_name";
export const TH_PORTAL = "https://data.mhesi.go.th";
export const TH_FILES = {
  curricula: { page: `${TH_PORTAL}/dataset/univ_cur_11_01`, url: `${TH_PORTAL}/dataset/015a272c-62fa-4cb4-80ee-c37deb9642c5/resource/ea337874-b5f3-4b93-ad3b-0a9d2de98c39/download/univ_cur_11_01.csv` },
  students: { page: `${TH_PORTAL}/dataset/univ_std_11_01`, url: `${TH_PORTAL}/dataset/b26d853a-947e-4644-afba-66e6dc391c3c/resource/ec779786-2884-4e5e-b88b-c0df94d3d462/download/univ_std_11_01_2567_2.csv` },
  foreign: { page: `${TH_PORTAL}/dataset/univ_std_11_03`, url: "https://info.mhesi.go.th/open_data/univ_std_11_03_2566_2570.csv" },
} as const;

/** Буддийский год → григорианский: 2568 → 2025. */
export const beYear = (y: string | number) => Number(y) - 543;

export const TH_TYPE: Record<string, string> = {
  มหาวิทยาลัยรัฐในกำกับ: "Государственный автономный университет (มหาวิทยาลัยในกำกับของรัฐ)",
  มหาวิทยาลัยรัฐจำกัดรับ: "Государственный университет с конкурсным приёмом",
  มหาวิทยาลัยรัฐไม่จำกัดรับ: "Государственный открытый университет (приём без ограничения мест)",
  มหาวิทยาลัยราชภัฎ: "Государственный университет Раджабхат (มหาวิทยาลัยราชภัฏ)",
  มหาวิทยาลัยเทคโนโลยีราชมงคล: "Государственный технологический университет Раджамангала (มหาวิทยาลัยเทคโนโลยีราชมงคล)",
  มหาวิทยาลัยเอกชน: "Частный университет",
  วิทยาลัยเอกชน: "Частный колледж",
  สถาบันเอกชน: "Частный институт",
  สถาบันวิทยาลัยชุมชน: "Общественный колледж (สถาบันวิทยาลัยชุมชน)",
  "สถานศึกษานอกสังกัดฯ": "Вуз другого ведомства (вне Министерства высшего образования)",
};

const LEVEL: Record<string, { level: DegreeLevel; label: string }> = {
  ปริญญาตรี: { level: "bachelor", label: "Бакалавриат (ปริญญาตรี)" },
  ปริญญาโท: { level: "master", label: "Магистратура (ปริญญาโท)" },
  ปริญญาเอก: { level: "phd", label: "Докторантура (ปริญญาเอก)" },
};

/** «(หลักสูตรนานาชาติ)» — международная программа (по классификации министерства). */
export const isInternational = (name: string) => /หลักสูตรนานาชาติ/.test(name);

/** Программы бакалавриата, магистратуры и докторантуры с кодом и головным вузом. */
export function thPrograms(rows: Record<string, string>[], asOf: string): ProgramRec[] {
  const out: ProgramRec[] = [];
  for (const r of rows) {
    const lv = LEVEL[(r.LEVEL_DESC ?? "").trim()];
    const id = (r.CURR_ID ?? "").trim();
    const name = (r.CURR_NAME ?? "").trim();
    const inst = (r.UNIV_MASTER_NAME ?? "").trim();
    if (!lv || !id || !name || !inst) continue;
    const isced = (r.ISCED_2013 ?? "").trim();
    out.push({
      instKey: inst,
      instName: inst,
      city: null,
      host: null,
      row: {
        external_key: `th_mhesi:${id}`,
        source_id: TH_SOURCE,
        institution_name: inst,
        country_code: "TH",
        city: null,
        name: name.slice(0, 300),
        degree_level: lv.level,
        field: ISCED_BROAD[isced.slice(0, 2)] ?? null,
        languages: [],
        duration_months: null,
        study_mode: null,
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: null,
        extra: { curr_id: id, isced: isced || null, level: lv.label, international: isInternational(name) || undefined, listed: asOf },
      },
    });
  }
  return out;
}

export type ThSchool = { name: string; type: string | null; students: number | null; undergrad: number | null; studentsYear: number | null; intl: number | null; intlYear: number | null; programs: number };

/** Итоги по головным вузам: студенты (последний год/семестр файла), иностранцы (последний год), число программ. */
export function thSchools(students: Record<string, string>[], foreign: Record<string, string>[], programs: ProgramRec[]): Map<string, ThSchool> {
  const out = new Map<string, ThSchool>();
  const get = (name: string) => {
    let s = out.get(name);
    if (!s) {
      s = { name, type: null, students: null, undergrad: null, studentsYear: null, intl: null, intlYear: null, programs: 0 };
      out.set(name, s);
    }
    return s;
  };
  const lastStd = students.reduce((m, r) => Math.max(m, Number(r.ACADEMIC_YEAR) || 0), 0);
  for (const r of students) {
    const name = (r.UNIV_MASTERNAME_TH ?? "").trim();
    if (!name || Number(r.ACADEMIC_YEAR) !== lastStd) continue;
    const s = get(name);
    const v = cellNum(r["ALL STD"]) ?? 0;
    s.students = (s.students ?? 0) + v;
    if ((r.LEV_NAME_ENG ?? "").trim() === "ป.ตรี") s.undergrad = (s.undergrad ?? 0) + v;
    s.studentsYear = lastStd;
    s.type ??= (r.UNIV_TYPE_NAME ?? "").trim() || null;
  }
  const lastF = foreign.reduce((m, r) => Math.max(m, Number(r.ACADEMIC_YEAR) || 0), 0);
  for (const r of foreign) {
    const name = (r.UNIV_MASTERNAME_TH ?? "").trim();
    if (!name || Number(r.ACADEMIC_YEAR) !== lastF) continue;
    const s = get(name);
    s.intl = (s.intl ?? 0) + (cellNum(r.All_FOREIGN_STD ?? r.ALL_INTER_STD) ?? 0);
    s.intlYear = lastF;
    s.type ??= (r.UNIV_TYPE_NAME ?? "").trim() || null;
  }
  for (const p of programs) get(p.instKey).programs++;
  return out;
}

export function thFacts(s: ThSchool, semester: { students: string | null }): FactDraft[] {
  const out: FactDraft[] = [];
  const type = s.type ? TH_TYPE[s.type] : null;
  if (type) out.push({ field: "institution_type", value: type, as_of: s.studentsYear ? academicYear(beYear(s.studentsYear)) : null, source_url: TH_FILES.students.page, note: "Тип вуза по классификации Министерства высшего образования Таиланда (UNIV_TYPE_NAME)." });
  if (s.students && s.studentsYear) {
    const y = academicYear(beYear(s.studentsYear));
    out.push({ field: "students_total", value: s.students, as_of: y, source_url: TH_FILES.students.page, note: `Все студенты вуза (все кампусы и уровни, включая дипломы и сертификаты) в ${y} учебном году${semester.students ? `, ${semester.students}` : ""}.` });
    if (s.undergrad) out.push({ field: "students_undergrad", value: s.undergrad, as_of: y, source_url: TH_FILES.students.page, note: `Студенты бакалавриата (ปริญญาตรี) в ${y} учебном году${semester.students ? `, ${semester.students}` : ""}.` });
  }
  if (s.intl != null && s.intlYear) {
    const y = academicYear(beYear(s.intlYear));
    out.push({ field: "students_intl", value: s.intl, as_of: y, source_url: TH_FILES.foreign.page, note: `Студенты без тайского гражданства (все уровни и кампусы) в ${y} учебном году, 1-й семестр.` });
  }
  if (s.programs > 0) out.push({ field: "programs_count", value: s.programs, as_of: "2025", source_url: TH_FILES.curricula.page, note: "Учебные программы бакалавриата, магистратуры и докторантуры в реестре министерства (univ_cur_11_01)." });
  return out;
}

/** Другие написания: «ราชภัฏ» в каталоге часто через «ฎ» («ราชภัฎ») и наоборот. */
export const thNameVariants = (name: string): string[] =>
  [...new Set([name.replace(/ฏ/g, "ฎ"), name.replace(/ฎ/g, "ฏ")])].filter((x) => x !== name);

/** Только сопоставление по тайскому названию: новые вузы не создаём (в ROR многие есть лишь по-английски). */
export function thInstitutions(schools: Map<string, ThSchool>): AsiaInst[] {
  return [...schools.values()].map((s) => ({
    key: s.name,
    name: s.name,
    lang: "th",
    city: null,
    host: null,
    website: null,
    altNames: thNameVariants(s.name),
    size: s.students ?? s.programs,
    create: false,
  }));
}
