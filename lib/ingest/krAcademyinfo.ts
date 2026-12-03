// Корея (대학알리미 / data.go.kr): факты о вузах из открытых файлов Минобразования и подведомственных организаций.
// Чистые функции: разбор таблиц KESS (KEDI), 대학알리미, KOSAF, KASFO → «школа» (вуз с кампусами, филиал отдельно) → факты.
//   KESS «학교별» (상반기)         — студенты, иностранцы со степенью, штатные преподаватели, сайт, код KEDI;
//   KESS «학교별 취업통계»         — трудоустройство выпускников бакалавриата;
//   대학알리미 «재적 학생 현황»     — код вуза 대학알리미, названия кампусов, студенты бакалавриата прошлого года;
//   KOSAF «대학별 평균등록금»       — средняя плата за обучение; KOSAF «대학별 장학금 수혜 현황» — сумма стипендий;
//   KASFO «기숙사 수용현황»         — места в общежитиях.
// Названия в наборах пишутся по-разному («고려대학교(세종)», «고려대학교 세종캠퍼스», «분교(세종)»), поэтому ключ школы —
// базовое название без кампуса и приставки «국립» + признак филиала (분교).

import { excerptOf, type FactDraft } from "./factDraft";
import { matchInstitution, type InstIndex } from "./match";
import { baseDomain, hostOf, normName } from "./normalize";

export const KR_SOURCE_ID = "kr_academyinfo_datagokr";

/** Страницы наборов на data.go.kr (ссылка факта — на сам набор). */
export const KR_URLS = {
  kessSchool: "https://www.data.go.kr/data/15139277/fileData.do",
  kessEmployment: "https://www.data.go.kr/data/15139279/fileData.do",
  enrolled: "https://www.data.go.kr/data/15164558/fileData.do",
  tuition: "https://www.data.go.kr/data/3071171/fileData.do",
  scholarship: "https://www.data.go.kr/data/15038576/fileData.do",
  dorm: "https://www.data.go.kr/data/15136867/fileData.do",
} as const;

/** Текст файла: UTF-8 (с BOM или без), иначе CP949/EUC-KR (выгрузки KOSAF). */
export function decodeKr(buf: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

const clean = (s: string) => s.replace(/\s+/g, "");

/**
 * Таблица из листа XLSX с шапкой в несколько строк: ищем строку заголовков, где есть все `need` (без пробелов и переносов),
 * и берём строки после неё. Ключи — заголовки без пробелов («KEDI\n학교코드» → «KEDI학교코드»).
 */
export function tableFrom(rows: string[][], need: string[]): Record<string, string>[] {
  const want = need.map(clean);
  const at = rows.findIndex((r) => {
    const h = new Set(r.map((c) => clean(c ?? "")));
    return want.every((w) => h.has(w));
  });
  if (at < 0) throw new Error(`нет строки заголовков с ${need.join(", ")}`);
  const head = rows[at].map((c) => clean(c ?? ""));
  return rows
    .slice(at + 1)
    .filter((r) => r.some((v) => (v ?? "").trim()))
    .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()] as const).filter(([h]) => h)));
}

/** Название без кампуса: «가야대학교(김해)», «고려대학교 세종캠퍼스» → «가야대학교», «고려대학교». */
export function baseName(name: string): string {
  let s = name.replace(/\s+/g, " ").trim();
  s = s.replace(/\s*\([^()]*\)\s*$/, "");
  s = s.replace(/\s+\S*캠퍼스$/, "");
  return s.trim();
}

/** Ключ школы: базовое название без «국립» (вузы переименовывались) + филиал. */
export function schoolKey(name: string, branch: boolean): string {
  const b = baseName(name).replace(/^(국립|공립)\s*/, "");
  return `${normName(b)}${branch ? "|branch" : ""}`;
}

/** Число из ячейки: «1,234», «78.599999999999994» → число; пусто/«-» → null. */
export function krNum(v: string | undefined | null): number | null {
  if (v == null) return null;
  const s = v.replace(/,/g, "").trim();
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const sumOf = (vals: (number | null)[]) => (vals.some((v) => v != null) ? vals.reduce<number>((a, v) => a + (v ?? 0), 0) : null);

export type KrLevel = "university" | "college" | "graduate" | "other" | "excluded";

/**
 * Уровень по 학제 KESS / 학교종류 대학알리미. Университеты (создаются при отсутствии в каталоге) — только 대학교, 교육대학, 산업대학.
 * Политехнические (기능대학, кампусы Korea Polytechnics) и корпоративные (사내대학) не берём: это профобучение, а кампусы с общим сайтом
 * сопоставились бы с одним вузом каталога.
 */
export function krLevel(kind: string): KrLevel {
  const k = clean(kind);
  if (/^(기능대학|사내대학)/.test(k)) return "excluded";
  if (["대학교", "대학", "교육대학", "산업대학"].includes(k)) return "university";
  if (k === "대학원대학") return "graduate";
  if (/^(전문대학|기능대학|전공대학)$|\(전문\)$/.test(k)) return "college";
  return "other"; // кибер-, дистанционные, корпоративные, особые и технический — только факты для уже известных вузов
}

export interface KrSchool {
  key: string;
  /** Название в KESS (официальное корейское). */
  name: string;
  /** Другие названия (대학알리미, кампусы). */
  aliases: string[];
  kind: string;
  level: KrLevel;
  ownership: string;
  branch: boolean;
  status: string;
  closed: boolean;
  host: string | null;
  region: string | null;
  district: string | null;
  kediCode: string;
  academyCodes: string[];
  /** 재학생 всех уровней (вуз + его аспирантские школы), 1 апреля. */
  students: number | null;
  /** 재학생 бакалавриата (сам вуз без 부설대학원). */
  undergrad: number | null;
  /** 재적생 всех уровней (с академотпуском). */
  registered: number | null;
  /** Иностранцы на программах со степенью (학위과정). */
  intlDegree: number | null;
  /** 전임교원. */
  staff: number | null;
  year: string;
  employment?: { rate: number; graduates: number; year: string } | null;
  tuition?: { amount: number; year: string; merged: boolean } | null;
  scholarship?: { perStudent: number; total: number; students: number; year: string } | null;
  dorm?: { share: number; capacity: number; students: number; year: string } | null;
}

/**
 * Школы из KESS «학교별» (상반기): строки самих вузов (без 부설대학원) группируются по коду KEDI и признаку филиала —
 * кампусы (본교 제2캠퍼스…) входят в головной вуз; строки аспирантских школ (부설대학원) прибавляются к вузу
 * по первым 5 знакам кода и признаку филиала (нет филиала — к головному).
 */
export function kessSchools(recs: Record<string, string>[]): { schools: KrSchool[]; graduateRows: number; orphanGraduate: number } {
  const groups = new Map<string, Record<string, string>[]>();
  const grads: Record<string, string>[] = [];
  for (const r of recs) {
    const code = r["학교코드"];
    if (!code || !r["학교명"]) continue;
    if (r["대학원구분"] === "부설대학원") { grads.push(r); continue; }
    const branch = (r["본분교"] ?? "").startsWith("분교");
    const g = `${code}|${branch ? "B" : "M"}`;
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const byPrefix = new Map<string, string>();
  for (const g of groups.keys()) {
    const [code, b] = g.split("|");
    byPrefix.set(`${code.slice(0, 5)}|${b}`, g);
  }
  const extra = new Map<string, Record<string, string>[]>();
  let orphan = 0;
  for (const r of grads) {
    const p = r["학교코드"].slice(0, 5);
    const branch = (r["본분교"] ?? "").startsWith("분교");
    const g = byPrefix.get(`${p}|${branch ? "B" : "M"}`) ?? byPrefix.get(`${p}|M`);
    if (!g) { orphan++; continue; }
    extra.set(g, [...(extra.get(g) ?? []), r]);
  }
  const schools: KrSchool[] = [];
  for (const [g, rows] of groups) {
    const [code, b] = g.split("|");
    const main = rows.find((r) => /제1캠퍼스/.test(r["본분교"] ?? "")) ?? rows[0];
    const all = [...rows, ...(extra.get(g) ?? [])];
    const host = [main, ...rows].map((r) => hostOf(r["홈페이지"])).find(Boolean) ?? null;
    const district = (main["시군구"] ?? "").trim();
    schools.push({
      key: schoolKey(main["학교명"], b === "B"),
      name: main["학교명"].trim(),
      aliases: [...new Set(rows.map((r) => r["학교명"].trim()).filter((n) => n !== main["학교명"].trim()))],
      kind: main["학제"],
      level: krLevel(main["대학원구분"] === "대학원대학" ? "대학원대학" : main["학제"]),
      ownership: main["설립"] ?? "",
      branch: b === "B",
      status: main["학교상태"] ?? "",
      closed: rows.every((r) => r["학교상태"] === "폐교"),
      host,
      region: main["시도"] || null,
      district: district || null,
      kediCode: code,
      academyCodes: [],
      students: sumOf(all.map((r) => krNum(r["재학생_전체_계"]))),
      undergrad: sumOf(rows.map((r) => krNum(r["재학생_전체_계"]))),
      registered: sumOf(all.map((r) => krNum(r["재적생_전체_계"]))),
      intlDegree: sumOf(all.map((r) => krNum(r["외국학생학위과정_계"]))),
      staff: sumOf(all.map((r) => krNum(r["전임교원_계"]))),
      year: main["연도"] ?? "",
    });
  }
  return { schools, graduateRows: grads.length, orphanGraduate: orphan };
}

/** Индекс школ по ключу; ключ, на который претендуют несколько школ, неоднозначен — по нему не сопоставляем. */
export function schoolIndex(schools: KrSchool[]): { byKey: Map<string, KrSchool>; ambiguous: Set<string> } {
  const byKey = new Map<string, KrSchool>();
  const ambiguous = new Set<string>();
  for (const s of schools) {
    if (s.closed || s.level === "excluded") continue;
    if (byKey.has(s.key)) ambiguous.add(s.key);
    else byKey.set(s.key, s);
  }
  for (const k of ambiguous) byKey.delete(k);
  return { byKey, ambiguous };
}

export interface AcademyUnit { code: string; name: string; campus: string; kind: string; status: string; year: string; students: number }

/** 대학알리미 «재적 학생 현황 (학과별)»: единицы (код вуза/кампуса) за год с суммой 재학생 (정원 내 + 외). */
export function academyUnits(recs: Record<string, string>[], year: string): AcademyUnit[] {
  const m = new Map<string, AcademyUnit>();
  for (const r of recs) {
    if (r["공시연도"] !== year || !r["학교코드"]) continue;
    const u = m.get(r["학교코드"]) ?? { code: r["학교코드"], name: r["학교명"].trim(), campus: r["본분교명"] ?? "", kind: r["학교종류"] ?? "", status: r["학교상태"] ?? "", year, students: 0 };
    u.students += (krNum(r["재학생_계_정원내"]) ?? 0) + (krNum(r["재학생_계_정원외"]) ?? 0);
    m.set(u.code, u);
  }
  return [...m.values()];
}

/** Код и названия 대학알리미 → школа KESS (кампусы — к головному вузу, 분교 — к филиалу). Возвращает число не найденных единиц. */
export function attachAcademyinfo(byKey: Map<string, KrSchool>, units: AcademyUnit[]): { attached: number; missing: AcademyUnit[] } {
  let attached = 0;
  const missing: AcademyUnit[] = [];
  for (const u of units) {
    const s = byKey.get(schoolKey(u.name, u.campus === "분교"));
    if (!s) { missing.push(u); continue; }
    if (!s.academyCodes.includes(u.code)) s.academyCodes.push(u.code);
    // Филиал, названный в KESS как головной вуз («한양대학교»), получает название 대학알리미 («한양대학교(ERICA)»).
    if (s.branch && u.campus === "분교" && baseName(s.name) === s.name && baseName(u.name) !== u.name) {
      s.aliases = [s.name, ...s.aliases.filter((a) => a !== u.name)];
      s.name = u.name;
    } else if (u.name !== s.name && !s.aliases.includes(u.name)) s.aliases.push(u.name);
    attached++;
  }
  return { attached, missing };
}

/** Компактный ключ корейского названия: без «국립» и пробелов («신한 대학교» = «신한대학교», «국립목포대학교» = «목포대학교»). */
export const koKey = (s: string) => normName(s.replace(/국립|캠퍼스/g, "")).replace(/\s+/g, "");

/**
 * Переименования, которых нет ни в 대학알리미 2023–2026, ни в синонимах ROR: прежние названия — только для сопоставления
 * (проверено по ROR и сайтам вузов: 유원대학교 = бывш. 영동대학교, 2019; 강서대학교 = бывш. KC대학교 / 그리스도대학교;
 * 서울한영대학교 = бывш. 한영신학대학교; 화성의과학대학교 = бывш. 신경대학교; 장로회신학대학교 = Presbyterian University and Theological Seminary).
 */
export const KR_FORMER_NAMES: Record<string, string[]> = {
  유원대학교: ["영동대학교", "Youngdong University"],
  강서대학교: ["케이씨대학교", "그리스도대학교", "Korea Christian University"],
  서울한영대학교: ["한영신학대학교", "Hanyoung Theological University"],
  화성의과학대학교: ["신경대학교", "Shingyeong University"],
  장로회신학대학교: ["Presbyterian University and Theological Seminary"],
};

/** Прежние названия по коду 대학알리미 (набор «재적 학생 현황» за 2023–2026): код → названия всех лет. */
export function namesByCode(recs: Record<string, string>[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const r of recs) {
    const code = r["학교코드"];
    const name = (r["학교명"] ?? "").trim();
    if (code && name) m.set(code, (m.get(code) ?? new Set()).add(name));
  }
  return m;
}

/** Прежние названия (по кодам 대학알리미 и KR_FORMER_NAMES) — в синонимы школы. */
export function addFormerNames(s: KrSchool, byCode: Map<string, Set<string>>): string[] {
  const added: string[] = [];
  const names = [...s.academyCodes.flatMap((c) => [...(byCode.get(c) ?? [])]), ...(KR_FORMER_NAMES[s.name] ?? [])];
  for (const n of names) {
    if (n === s.name || s.aliases.includes(n)) continue;
    s.aliases.push(n);
    added.push(n);
  }
  return added;
}
const HANGUL = /[\uac00-\ud7a3]/;

/** Индекс корейских названий каталога (названия и синонимы с хангылем) → id. */
export function koIndex(names: { id: string; name: string }[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const { id, name } of names) {
    if (!HANGUL.test(name)) continue;
    const k = koKey(name);
    if (!k) continue;
    m.set(k, (m.get(k) ?? new Set()).add(id));
  }
  return m;
}

/** Названия школы с пометкой кампуса («고려대학교 세종캠퍼스», «한양대학교(ERICA)») — по ним ищем филиал. */
const campusNames = (s: KrSchool) => [s.name, ...s.aliases].filter((n) => baseName(n) !== n);

/**
 * Вуз каталога для школы. Головной вуз: сайт/название (общий matchInstitution) → корейское название без пробелов и «국립» →
 * единственный вуз с тем же регистрируемым доменом («ut.ac.kr» ↔ «genglish.ut.ac.kr»). Филиал — только по названию с кампусом:
 * сайт у него на домене головного вуза.
 */
export function matchKr(idx: InstIndex, ko: Map<string, Set<string>>, s: KrSchool): { id: string; by: "host" | "domain" | "name" | "ko_name" } | null {
  const byKo = (names: string[]) => {
    for (const n of names) {
      const ids = ko.get(koKey(n));
      if (ids?.size === 1) return [...ids][0];
    }
    return null;
  };
  if (s.branch) {
    const names = campusNames(s);
    for (const n of names) {
      const m = matchInstitution(idx, { host: null, name: n, city: null });
      if (m) return m;
    }
    const id = byKo(names);
    return id ? { id, by: "ko_name" } : null;
  }
  const m = matchInstitution(idx, { host: s.host, name: s.name, city: null });
  if (m) return m;
  const id = byKo([s.name, ...s.aliases]);
  if (id) return { id, by: "ko_name" };
  for (const a of s.aliases) {
    const n = matchInstitution(idx, { host: null, name: a, city: null });
    if (n) return n;
  }
  if (s.host) {
    const same = idx.byBase.get(baseDomain(s.host));
    if (same?.size === 1) return { id: [...same][0], by: "domain" };
  }
  return null;
}

/** Вузы с филиалом (분교): у них плата и стипендии KOSAF сведены в головной вуз. */
export function branchBases(schools: KrSchool[]): Set<string> {
  return new Set(schools.filter((s) => s.branch && !s.closed).map((s) => s.key.replace(/\|branch$/, "")));
}

/** KOSAF «대학별 평균등록금»: средняя плата за год (KRW), кампусы и филиалы сведены в головной вуз. */
export function attachTuition(byKey: Map<string, KrSchool>, recs: Record<string, string>[], year: string, withBranch: Set<string>): number {
  let n = 0;
  for (const r of recs) {
    const amount = krNum(r["평균등록금(원)"]);
    const s = byKey.get(schoolKey(r["대학명"] ?? "", false));
    if (!s || amount == null || amount <= 0) continue;
    s.tuition = { amount: Math.round(amount), year, merged: withBranch.has(s.key) };
    n++;
  }
  return n;
}

/**
 * KOSAF «대학별 장학금 수혜 현황» (сумма за финансовый год) ÷ 재학생 бакалавриата того же года по 대학알리미 (вуз со всеми кампусами).
 * Вузы с филиалом пропускаем: неясно, входит ли филиал в сумму.
 */
export function attachScholarship(byKey: Map<string, KrSchool>, recs: Record<string, string>[], units: AcademyUnit[], withBranch: Set<string>): { attached: number; skippedBranch: number } {
  const students = new Map<string, number>();
  for (const u of units) {
    if (u.campus === "분교") continue;
    const k = schoolKey(u.name, false);
    students.set(k, (students.get(k) ?? 0) + u.students);
  }
  let attached = 0;
  let skippedBranch = 0;
  for (const r of recs) {
    const total = krNum(r["총계(원)"]);
    const k = schoolKey(r["학교명"] ?? "", false);
    const s = byKey.get(k);
    if (!s || total == null || total <= 0) continue;
    if (withBranch.has(k)) { skippedBranch++; continue; }
    const st = students.get(k);
    if (!st) continue;
    s.scholarship = { perStudent: Math.round(total / st), total: Math.round(total), students: st, year: r["기준연도"] ?? "" };
    attached++;
  }
  return { attached, skippedBranch };
}

/** KASFO «기숙사 수용현황»: последний год файла, места ÷ 재학생 по всем кампусам вуза (филиал — отдельно). */
export function attachDorm(byKey: Map<string, KrSchool>, recs: Record<string, string>[]): { attached: number; year: string } {
  const year = recs.map((r) => r["년도"]).filter(Boolean).sort().at(-1) ?? "";
  const agg = new Map<string, { capacity: number; students: number }>();
  for (const r of recs) {
    if (r["년도"] !== year) continue;
    const k = schoolKey(r["학교명"] ?? "", (r["캠퍼스명"] ?? "").startsWith("분교"));
    const a = agg.get(k) ?? { capacity: 0, students: 0 };
    a.capacity += krNum(r["수용가능인원"]) ?? 0;
    a.students += krNum(r["재학생수"] ?? r["재학생 수"]) ?? 0;
    agg.set(k, a);
  }
  let attached = 0;
  for (const [k, a] of agg) {
    const s = byKey.get(k);
    if (!s || a.students <= 0) continue;
    const share = Math.round((a.capacity / a.students) * 1000) / 1000;
    if (share > 1) continue; // мест больше, чем студентов, — не доля; не пишем
    s.dorm = { share, capacity: a.capacity, students: a.students, year };
    attached++;
  }
  return { attached, year };
}

/**
 * KESS «학교별 취업통계»: строки бакалавриата (학위구분 пусто) по коду KEDI и филиалу. Одна строка — официальный 취업률;
 * несколько (кампусы) — по формуле из «용어정의»: 취업자 ÷ (졸업자 − 진학자 − 입대자 − 취업불가능자 − 외국인유학생 − 제외인정자).
 */
export function attachEmployment(schools: KrSchool[], recs: Record<string, string>[]): number {
  const byCode = new Map(schools.filter((s) => !s.closed).map((s) => [`${s.kediCode}|${s.branch ? "B" : "M"}`, s]));
  const groups = new Map<string, Record<string, string>[]>();
  for (const r of recs) {
    if ((r["학위구분"] ?? "").trim()) continue;
    const code = r["KEDI학교코드"] ?? r["학교코드"];
    if (!code) continue;
    const g = `${code}|${r["본분교"] === "분교" ? "B" : "M"}`;
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  let n = 0;
  const year = (r: Record<string, string>) => (/(\d{4})/.exec(r["조사기준일"] ?? "")?.[1] ?? "");
  for (const [g, rows] of groups) {
    const s = byCode.get(g);
    if (!s) continue;
    const sum = (c: string) => rows.reduce((a, r) => a + (krNum(r[c]) ?? 0), 0);
    const grads = sum("졸업자_계");
    let rate: number | null;
    if (rows.length === 1) rate = krNum(rows[0]["취업률_계"]);
    else {
      const base = grads - sum("진학자_계") - sum("입대자") - sum("취업불가능자_계") - sum("외국인유학생_계") - sum("제외인정자_계");
      rate = base > 0 ? (sum("취업자_합계_계") / base) * 100 : null;
    }
    if (rate == null || rate < 0 || rate > 100 || grads <= 0) continue;
    s.employment = { rate: Math.round(rate * 10) / 1000, graduates: grads, year: year(rows[0]) };
    n++;
  }
  return n;
}

const OWNERSHIP_RU: Record<string, string> = {
  국립: "государственный (национальный)",
  국립대법인: "национальный, университет-корпорация",
  공립: "государственный (региональный)",
  사립: "частный",
  특별법법인: "государственный, по особому закону (институты науки и технологий)",
  특별법국립: "государственный, по особому закону",
  특별법사립: "частный, по особому закону",
};
const KIND_RU: Record<string, string> = {
  대학교: "университет",
  교육대학: "педагогический университет",
  산업대학: "промышленный университет",
  기술대학: "технический университет",
  방송통신대학교: "открытый (дистанционный) университет",
  "사이버대학(대학)": "кибер-университет (дистанционный)",
  "원격대학(대학)": "дистанционный университет",
  "각종대학(대학)": "особое учебное заведение высшего образования",
  전문대학: "колледж (2–3 года)",
  대학원대학: "университет только с магистратурой и аспирантурой",
};

/** Тип вуза по-русски: «университет, частный»; неизвестные значения — null. */
export function krInstitutionType(s: Pick<KrSchool, "kind" | "ownership" | "level">): string | null {
  const kind = KIND_RU[s.level === "graduate" ? "대학원대학" : clean(s.kind)];
  const own = OWNERSHIP_RU[clean(s.ownership)];
  if (!kind || !own) return null;
  return `${kind}, ${own}`;
}

const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU");

/** Факты школы (только то, что есть в данных; доли 0..1, деньги — KRW). */
export function krFacts(s: KrSchool): FactDraft[] {
  const out: FactDraft[] = [];
  const kess = { as_of: s.year || null, source_url: KR_URLS.kessSchool };
  const where = s.branch ? " (филиал)" : "";
  if (s.students != null && s.students > 0) {
    out.push({
      field: "students_total", value: s.students, ...kess,
      excerpt: excerptOf(`${s.name}: 재학생_전체_계 (вуз + 부설대학원) = ${s.students}`),
      note: `Студенты всех уровней${where} на 1 апреля ${s.year} г., без академического отпуска (재학생). Статистика образования Кореи (KEDI/KESS, 교육기본통계).`,
    });
  }
  // Бакалавриат — только у вузов, дающих степень бакалавра (у колледжей 전문대학 — 전문학사, у 대학원대학 бакалавриата нет).
  if (s.undergrad != null && s.undergrad > 0 && (s.level === "university" || s.level === "other")) {
    out.push({
      field: "students_undergrad", value: s.undergrad, ...kess,
      excerpt: excerptOf(`${s.name}: 재학생_전체_계 = ${s.undergrad}`),
      note: `Студенты бакалавриата${where} на 1 апреля ${s.year} г., без академического отпуска (재학생), KEDI/KESS.`,
    });
  }
  if (s.intlDegree != null && s.registered) {
    out.push({
      field: "students_intl", value: s.intlDegree, ...kess,
      excerpt: excerptOf(`${s.name}: 외국 학생 학위과정_계 = ${s.intlDegree}`),
      note: `Иностранные студенты на программах со степенью (бакалавриат, магистратура, аспирантура)${where}, 1 апреля ${s.year} г.; языковые курсы не входят. KEDI/KESS.`,
    });
    const share = Math.round((s.intlDegree / s.registered) * 1000) / 1000;
    if (share <= 1) {
      out.push({
        field: "intl_share", value: share, ...kess,
        excerpt: excerptOf(`${s.name}: 외국 학생 학위과정 ${s.intlDegree} / 재적생 ${s.registered}`),
        note: `Расчёт: иностранцы на программах со степенью ÷ все зачисленные студенты (재적생, с академотпуском), 1 апреля ${s.year} г. KEDI/KESS.`,
      });
    }
  }
  if (s.staff != null && s.staff > 0) {
    out.push({
      field: "staff_academic", value: s.staff, ...kess,
      excerpt: excerptOf(`${s.name}: 전임교원_계 = ${s.staff}`),
      note: `Штатные преподаватели (전임교원), включая аспирантские школы вуза${where}, 1 апреля ${s.year} г. Почасовые (비전임) не входят. KEDI/KESS.`,
    });
  }
  const type = krInstitutionType(s);
  if (type) {
    out.push({
      field: "institution_type", value: type, ...kess,
      excerpt: excerptOf(`${s.name}: 학제 ${s.kind}, 설립 ${s.ownership}`),
      note: "Вид вуза (학제) и форма собственности (설립) по статистике образования Кореи (KEDI/KESS).",
    });
  }
  if (s.employment) {
    out.push({
      field: "employment_rate", value: s.employment.rate, as_of: s.employment.year || null, source_url: KR_URLS.kessEmployment,
      excerpt: excerptOf(`${s.name}: 취업률 ${Math.round(s.employment.rate * 1000) / 10}%, 졸업자 ${s.employment.graduates}`),
      note: `Трудоустройство выпускников бакалавриата${where} ${s.employment.year} г. на 31 декабря (취업률): работающие ÷ (выпускники − продолжившие учёбу, призванные в армию, иностранцы и др. исключённые). Опрос KEDI «고등교육기관 졸업자 취업통계».`,
    });
  }
  if (s.tuition) {
    out.push({
      field: "tuition_avg", value: s.tuition.amount, unit: "KRW", as_of: s.tuition.year || null, source_url: KR_URLS.tuition,
      excerpt: excerptOf(`${s.name}: 평균등록금(원) ${s.tuition.amount}`),
      note: `Средняя плата за обучение в бакалавриате за год (평균등록금), взвешенная по местам приёма, по раскрытию информации вузов в апреле ${s.tuition.year} г. (KOSAF)${s.tuition.merged ? "; в среднем по вузу вместе с филиалом и кампусами" : ""}. Это плата для корейских студентов; для иностранцев вуз может назначать свою.`,
    });
  }
  if (s.scholarship) {
    out.push({
      field: "scholarship_per_student", value: s.scholarship.perStudent, unit: "KRW", as_of: s.scholarship.year || null, source_url: KR_URLS.scholarship,
      excerpt: excerptOf(`${s.name}: 총계(원) ${s.scholarship.total} / 재학생 ${s.scholarship.students}`),
      note: `Расчёт: все стипендии вуза (внутренние и внешние, включая государственные) за ${s.scholarship.year} финансовый год (KOSAF, ${fmt(s.scholarship.total)} KRW) ÷ студенты бакалавриата на 1 апреля ${s.scholarship.year} г. (대학알리미, ${fmt(s.scholarship.students)}). В основном это стипендии для корейских студентов.`,
    });
  }
  if (s.dorm) {
    out.push({
      field: "dorm_share", value: s.dorm.share, as_of: s.dorm.year || null, source_url: KR_URLS.dorm,
      excerpt: excerptOf(`${s.name}: 수용가능인원 ${s.dorm.capacity} / 재학생 수 ${s.dorm.students}`),
      note: `Места в общежитиях ÷ студенты (기숙사수용률) по всем кампусам${where}, ${s.dorm.year} г. Фонд содействия частным школам Кореи (KASFO, 대학재정알리미).`,
    });
  }
  return out;
}
