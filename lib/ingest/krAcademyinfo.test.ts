import { describe, expect, it } from "vitest";
import { factProblems } from "./factDraft";
import {
  academyUnits, addFormerNames, attachAcademyinfo, attachDorm, attachEmployment, attachScholarship, attachTuition, baseName, branchBases, decodeKr,
  kessSchools, koIndex, koKey, krFacts, krInstitutionType, krLevel, matchKr, namesByCode, schoolIndex, schoolKey, tableFrom,
} from "./krAcademyinfo";
import { buildIndex } from "./match";

// Строка KESS «학교별» (ключи — заголовки без пробелов, как отдаёт tableFrom).
const kess = (o: Record<string, string>) => ({
  연도: "2026", 학제: "대학교", 대학원구분: "", 학교상태: "기존", 본분교: "본교(제1캠퍼스)", 시도: "서울", 시군구: "서울 성북구", 설립: "사립",
  홈페이지: "", 재학생_전체_계: "0", 재적생_전체_계: "0", 외국학생학위과정_계: "0", 전임교원_계: "0", ...o,
});

const KESS = [
  kess({ 학교코드: "53018000", 학교명: "고려대학교", 홈페이지: "www.korea.ac.kr", 재학생_전체_계: "22565", 재적생_전체_계: "29385", 외국학생학위과정_계: "3698", 전임교원_계: "1283" }),
  kess({ 학교코드: "53018000", 학교명: "고려대학교 세종캠퍼스", 본분교: "분교(제1캠퍼스)", 시도: "세종", 홈페이지: "http://sejong.korea.ac.kr", 재학생_전체_계: "7144", 재적생_전체_계: "9605", 외국학생학위과정_계: "573", 전임교원_계: "153" }),
  kess({ 학교코드: "53018600", 학제: "일반대학원", 대학원구분: "부설대학원", 학교명: "고려대학교 대학원", 재학생_전체_계: "5810", 재적생_전체_계: "6182", 외국학생학위과정_계: "721", 전임교원_계: "257" }),
  kess({ 학교코드: "53018600", 학제: "일반대학원", 대학원구분: "부설대학원", 학교명: "고려대학교 일반대학원", 본분교: "분교(제1캠퍼스)", 재학생_전체_계: "591", 재적생_전체_계: "632", 외국학생학위과정_계: "67", 전임교원_계: "98" }),
  kess({ 학교코드: "53001000", 학교명: "가야대학교", 홈페이지: "http://www.kaya.ac.kr/main/kaya_main.aspx", 재학생_전체_계: "1621", 재적생_전체_계: "1915", 외국학생학위과정_계: "21", 전임교원_계: "61" }),
  kess({ 학교코드: "53001000", 학교명: "가야대학교", 본분교: "본교(제2캠퍼스)", 홈페이지: "http://www.kaya.ac.kr" }),
  kess({ 학교코드: "51001000", 학교명: "국립강릉원주대학교", 학교상태: "폐교", 설립: "국립", 재학생_전체_계: "3546", 재적생_전체_계: "5497" }),
  kess({ 학교코드: "99999600", 학제: "특수대학원", 대학원구분: "부설대학원", 학교명: "어딘가 대학원" }),
];

describe("Корея: названия и таблицы", () => {
  it("декодирует UTF-8 с BOM и CP949 (выгрузки KOSAF)", () => {
    expect(decodeKr(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe("a");
    expect(decodeKr(new Uint8Array([176, 161, 190, 223, 180, 235, 199, 208, 177, 179]))).toBe("가야대학교");
  });

  it("находит строку заголовков в многострочной шапке и чистит пробелы в ключах", () => {
    const rows = [["■ 2026년"], ["학교 기본 정보", "", ""], ["연도", "KEDI\r\n학교코드", "학교명"], ["2026", "53018000", " 고려대학교 "], ["", "", ""]];
    expect(tableFrom(rows, ["KEDI학교코드", "학교명"])).toEqual([{ 연도: "2026", KEDI학교코드: "53018000", 학교명: "고려대학교" }]);
    expect(() => tableFrom(rows, ["нет"])).toThrow();
  });

  it("базовое название и ключ: кампус и «국립» не мешают, филиал — отдельно", () => {
    expect(baseName("가야대학교(김해)")).toBe("가야대학교");
    expect(baseName("고려대학교 세종캠퍼스")).toBe("고려대학교");
    expect(baseName("연세대학교 미래캠퍼스")).toBe("연세대학교");
    expect(schoolKey("고려대학교(세종)", true)).toBe(schoolKey("고려대학교 세종캠퍼스", true));
    expect(schoolKey("강릉원주대학교", false)).toBe(schoolKey("국립강릉원주대학교", false));
    expect(schoolKey("고려대학교", false)).not.toBe(schoolKey("고려대학교", true));
  });

  it("уровень: университеты, колледжи, магистерские вузы, прочее", () => {
    expect(krLevel("대학교")).toBe("university");
    expect(krLevel("교육대학")).toBe("university");
    expect(krLevel("전문대학")).toBe("college");
    expect(krLevel("사이버대학(전문)")).toBe("college");
    expect(krLevel("사이버대학(대학)")).toBe("other");
    expect(krLevel("대학원대학")).toBe("graduate");
    expect(krLevel("기능대학")).toBe("excluded");
    expect(krLevel("사내대학(대학)")).toBe("excluded");
  });

  it("компактный корейский ключ: без пробелов, «국립» и «캠퍼스»", () => {
    expect(koKey("신한 대학교")).toBe(koKey("신한대학교"));
    expect(koKey("국립목포대학교")).toBe(koKey("목포대학교"));
    expect(koKey("한경국립대학교")).toBe(koKey("한경대학교"));
    expect(koKey("동국대학교 WISE캠퍼스")).toBe(koKey("동국대학교(WISE)"));
  });
});

describe("Корея: школы KESS и привязка наборов", () => {
  it("группирует кампусы, отделяет филиал, прибавляет аспирантские школы по префиксу кода", () => {
    const { schools, orphanGraduate } = kessSchools(KESS);
    expect(orphanGraduate).toBe(1);
    const ku = schools.find((s) => s.name === "고려대학교")!;
    expect(ku).toMatchObject({ branch: false, host: "korea.ac.kr", undergrad: 22565, students: 22565 + 5810, registered: 29385 + 6182, intlDegree: 3698 + 721, staff: 1283 + 257 });
    const sejong = schools.find((s) => s.branch)!;
    expect(sejong).toMatchObject({ name: "고려대학교 세종캠퍼스", host: "sejong.korea.ac.kr", undergrad: 7144, students: 7144 + 591, staff: 153 + 98 });
    const kaya = schools.find((s) => s.name === "가야대학교")!;
    expect(kaya).toMatchObject({ host: "kaya.ac.kr", undergrad: 1621, staff: 61 });
    expect(schools.find((s) => s.name === "국립강릉원주대학교")!.closed).toBe(true);
  });

  it("индекс без закрытых и без неоднозначных ключей", () => {
    const { schools } = kessSchools([...KESS, kess({ 학교코드: "53777000", 학교명: "가야대학교(다른)" })]);
    const { byKey, ambiguous } = schoolIndex(schools);
    expect(ambiguous.has(schoolKey("가야대학교", false))).toBe(true);
    expect(byKey.has(schoolKey("가야대학교", false))).toBe(false);
    expect(byKey.has(schoolKey("국립강릉원주대학교", false))).toBe(false);
    expect(byKey.has(schoolKey("고려대학교", true))).toBe(true);
  });

  it("대학알리미: коды кампусов к головному вузу, 분교 — к филиалу; плата, стипендии, общежития, трудоустройство", () => {
    const { schools } = kessSchools(KESS);
    const { byKey } = schoolIndex(schools);
    const enrolled = (o: Record<string, string>) => ({ 공시연도: "2026", 본분교명: "본교", 학교종류: "대학교", 학교상태: "기존", 재학생_계_정원내: "0", 재학생_계_정원외: "0", ...o });
    const units = academyUnits([
      enrolled({ 학교코드: "2748", 학교명: "가야대학교(김해)", 재학생_계_정원내: "1500", 재학생_계_정원외: "100" }),
      enrolled({ 학교코드: "2748", 학교명: "가야대학교(김해)", 재학생_계_정원내: "21" }),
      enrolled({ 학교코드: "2749", 학교명: "가야대학교(고령)", 본분교명: "제2캠퍼스" }),
      enrolled({ 학교코드: "69", 학교명: "고려대학교", 재학생_계_정원내: "20000" }),
      enrolled({ 학교코드: "70", 학교명: "고려대학교(세종)", 본분교명: "분교", 재학생_계_정원내: "7000" }),
      enrolled({ 학교코드: "5", 학교명: "없는대학교" }),
      enrolled({ 공시연도: "2025", 학교코드: "69", 학교명: "고려대학교" }),
    ], "2026");
    expect(units.find((u) => u.code === "2748")!.students).toBe(1621);
    const { attached, missing } = attachAcademyinfo(byKey, units);
    expect(attached).toBe(4);
    expect(missing.map((u) => u.code)).toEqual(["5"]);
    const kaya = byKey.get(schoolKey("가야대학교", false))!;
    expect(kaya.academyCodes).toEqual(["2748", "2749"]);
    expect(kaya.aliases).toEqual(["가야대학교(김해)", "가야대학교(고령)"]);
    expect(byKey.get(schoolKey("고려대학교", true))!.academyCodes).toEqual(["70"]);

    const withBranch = branchBases(schools);
    expect(attachTuition(byKey, [{ 대학명: "가야대학교(김해)", "평균등록금(원)": "7012345.6" }, { 대학명: "고려대학교", "평균등록금(원)": "9125415" }], "2026", withBranch)).toBe(2);
    expect(kaya.tuition).toEqual({ amount: 7012346, year: "2026", merged: false });
    expect(byKey.get(schoolKey("고려대학교", false))!.tuition!.merged).toBe(true);
    expect(byKey.get(schoolKey("고려대학교", true))!.tuition).toBeUndefined();

    const sch = attachScholarship(byKey, [{ 학교명: "가야대학교(김해)", 기준연도: "2026", "총계(원)": "6712210339" }, { 학교명: "고려대학교", 기준연도: "2026", "총계(원)": "102757233116" }], units, withBranch);
    expect(sch).toEqual({ attached: 1, skippedBranch: 1 });
    expect(kaya.scholarship).toEqual({ perStudent: Math.round(6712210339 / 1621), total: 6712210339, students: 1621, year: "2026" });

    const dorm = attachDorm(byKey, [
      { 년도: "2024", 학교명: "가야대학교", 캠퍼스명: "본교", "재학생 수": "1000", 수용가능인원: "900" },
      { 년도: "2025", 학교명: "가야대학교", 캠퍼스명: "본교(김해)", "재학생 수": "1600", 수용가능인원: "400" },
      { 년도: "2025", 학교명: "가야대학교", 캠퍼스명: "제2캠퍼스(고령)", "재학생 수": "0", 수용가능인원: "0" },
      { 년도: "2025", 학교명: "고려대학교", 캠퍼스명: "분교(세종)", "재학생 수": "7000", 수용가능인원: "2100" },
      { 년도: "2025", 학교명: "고려대학교", 캠퍼스명: "본교", "재학생 수": "100", 수용가능인원: "500" },
    ]);
    expect(dorm).toEqual({ attached: 2, year: "2025" });
    expect(kaya.dorm).toEqual({ share: 0.25, capacity: 400, students: 1600, year: "2025" });
    expect(byKey.get(schoolKey("고려대학교", true))!.dorm!.share).toBe(0.3);
    expect(byKey.get(schoolKey("고려대학교", false))!.dorm).toBeUndefined(); // мест больше, чем студентов

    const emp = (o: Record<string, string>) => ({ 조사기준일: "2024.12.31.", 학위구분: "", 본분교: "본교", 졸업자_계: "0", 취업자_합계_계: "0", 진학자_계: "0", 입대자: "0", 취업불가능자_계: "0", 외국인유학생_계: "0", 제외인정자_계: "0", ...o });
    expect(attachEmployment(schools, [
      emp({ KEDI학교코드: "53018000", 졸업자_계: "4219", 취업률_계: "69.900000000000006", 취업자_합계_계: "2046" }),
      emp({ KEDI학교코드: "53018000", 본분교: "분교", 졸업자_계: "100", 취업률_계: "50" }),
      emp({ KEDI학교코드: "53018600", 학위구분: "석사", 졸업자_계: "500", 취업률_계: "80" }),
      emp({ KEDI학교코드: "53001000", 졸업자_계: "100", 취업률_계: "80", 취업자_합계_계: "60", 진학자_계: "10" }),
      emp({ KEDI학교코드: "53001000", 본분교: "캠퍼스", 졸업자_계: "100", 취업률_계: "50", 취업자_합계_계: "40", 입대자: "10", 외국인유학생_계: "10" }),
    ])).toBe(3);
    expect(byKey.get(schoolKey("고려대학교", false))!.employment).toEqual({ rate: 0.699, graduates: 4219, year: "2024" });
    expect(kaya.employment).toEqual({ rate: Math.round((100 / 170) * 1000) / 1000, graduates: 200, year: "2024" });
  });
});

describe("Корея: сопоставление с каталогом", () => {
  const insts = [
    { id: "ku", name: "Korea University", city: "Seoul", website: "https://www.korea.ac.kr", domains: ["korea.ac.kr"] },
    { id: "ut", name: "Korea National University of Transportation", city: null, website: null, domains: ["genglish.ut.ac.kr"] },
    { id: "sh", name: "Shinhan University", city: null, website: null, domains: ["en.shinhan.ac.kr"] },
    { id: "dw", name: "Dongguk University WISE", city: null, website: null, domains: ["wise.dongguk.ac.kr"] },
    { id: "yd", name: "Youngdong University", city: null, website: null, domains: ["ydueng.youngdong.ac.kr"] },
  ];
  const aliases = [
    { institution_id: "ku", alias: "고려대학교" }, { institution_id: "ut", alias: "한국교통대학교" }, { institution_id: "sh", alias: "신한 대학교" },
    { institution_id: "dw", alias: "동국대학교 WISE캠퍼스" }, { institution_id: "yd", alias: "영동대학교" },
  ];
  const idx = buildIndex(insts, aliases);
  const ko = koIndex([...insts, ...aliases.map((a) => ({ id: a.institution_id, name: a.alias }))]);
  const school = (o: Partial<Parameters<typeof matchKr>[2]>) => ({ ...kessSchools([kess({ 학교코드: "1", 학교명: "x" })]).schools[0], aliases: [], ...o });

  it("головной вуз: сайт, корейское название без пробелов/«국립», общий регистрируемый домен", () => {
    expect(matchKr(idx, ko, school({ name: "고려대학교", host: "korea.ac.kr" }))).toEqual({ id: "ku", by: "host" });
    expect(matchKr(idx, ko, school({ name: "국립한국교통대학교", host: "ut.ac.kr" }))).toEqual({ id: "ut", by: "ko_name" });
    expect(matchKr(idx, ko, school({ name: "신한대학교", host: null }))).toEqual({ id: "sh", by: "ko_name" });
    expect(matchKr(idx, ko, school({ name: "없는대학교", host: "shinhan.ac.kr" }))).toEqual({ id: "sh", by: "domain" });
    expect(matchKr(idx, ko, school({ name: "없는대학교", host: "nowhere.ac.kr" }))).toBeNull();
  });

  it("филиал — только по названию с кампусом, не по сайту головного вуза", () => {
    expect(matchKr(idx, ko, school({ name: "고려대학교 세종캠퍼스", host: "sejong.korea.ac.kr", branch: true }))).toBeNull();
    expect(matchKr(idx, ko, school({ name: "동국대학교(WISE)", aliases: ["동국대학교"], host: "web.dongguk.ac.kr", branch: true }))).toEqual({ id: "dw", by: "ko_name" });
  });

  it("прежние названия: по кодам 대학알리미 за прошлые годы и по списку переименований", () => {
    const byCode = namesByCode([{ 학교코드: "9", 학교명: "신경대학교" }, { 학교코드: "9", 학교명: "화성의과학대학교" }]);
    const s = school({ name: "화성의과학대학교", academyCodes: ["9"] });
    expect(addFormerNames(s, byCode)).toEqual(["신경대학교", "Shingyeong University"]);
    const u1 = school({ name: "유원대학교", host: "u1.ac.kr" });
    addFormerNames(u1, new Map());
    expect(matchKr(idx, ko, u1)).toEqual({ id: "yd", by: "ko_name" });
  });

  it("филиал с названием головного вуза в KESS получает название 대학알리미", () => {
    const { schools } = kessSchools([
      kess({ 학교코드: "53150000", 학교명: "한양대학교", 재학생_전체_계: "100" }),
      kess({ 학교코드: "53150000", 학교명: "한양대학교", 본분교: "분교(제1캠퍼스)", 재학생_전체_계: "50" }),
    ]);
    const { byKey } = schoolIndex(schools);
    attachAcademyinfo(byKey, [{ code: "204", name: "한양대학교(ERICA)", campus: "분교", kind: "대학교", status: "기존", year: "2026", students: 50 }]);
    const erica = byKey.get(schoolKey("한양대학교", true))!;
    expect(erica.name).toBe("한양대학교(ERICA)");
    expect(erica.aliases).toEqual(["한양대학교"]);
  });
});

describe("Корея: факты", () => {
  it("только поля словаря, доли 0..1, деньги в KRW, ссылка на набор", () => {
    const { schools } = kessSchools(KESS);
    const ku = schools.find((s) => s.name === "고려대학교")!;
    ku.employment = { rate: 0.699, graduates: 4219, year: "2024" };
    ku.tuition = { amount: 9125415, year: "2026", merged: true };
    ku.dorm = { share: 0.21, capacity: 4700, students: 22500, year: "2025" };
    const facts = krFacts(ku);
    expect(facts.map((f) => f.field).sort()).toEqual([
      "dorm_share", "employment_rate", "institution_type", "intl_share", "staff_academic", "students_intl", "students_total", "students_undergrad", "tuition_avg",
    ]);
    for (const f of facts) expect(factProblems(f)).toEqual([]);
    const by = Object.fromEntries(facts.map((f) => [f.field, f]));
    expect(by.intl_share.value).toBe(Math.round(((3698 + 721) / (29385 + 6182)) * 1000) / 1000);
    expect(by.tuition_avg).toMatchObject({ value: 9125415, unit: "KRW", as_of: "2026", source_url: "https://www.data.go.kr/data/3071171/fileData.do" });
    expect(by.tuition_avg.note).toContain("вместе с филиалом");
    expect(by.institution_type.value).toBe("университет, частный");
    expect(by.students_total).toMatchObject({ value: 22565 + 5810, as_of: "2026" });
  });

  it("тип вуза: неизвестные значения не переводим", () => {
    expect(krInstitutionType({ kind: "교육대학", ownership: "국립", level: "university" })).toBe("педагогический университет, государственный (национальный)");
    expect(krInstitutionType({ kind: "대학교", ownership: "기타", level: "university" })).toBeNull();
  });
});
