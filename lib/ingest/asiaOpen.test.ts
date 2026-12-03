import { describe, expect, it } from "vitest";
import { cellNum, cleanHost, creationAllowed, delimiterOf, matchAsia, parseDelimited, twNameVariants, withoutRuby } from "./asiaOpen";
import { idFacts, idInstitution, idInstitutions, idProgramCounts, idPrograms, idYear, type IdPt } from "./asiaOpenId";
import { jpCodeInfo, jpFacts, jpGraduate, jpRecords, jpSchools, jpUndergrad } from "./asiaOpenJp";
import { beYear, isInternational, thFacts, thNameVariants, thPrograms, thSchools } from "./asiaOpenTh";
import { rocYear, twCity, twDirectory, twFacts, twInstitutions, twPrograms, twTotals, twTuitionFacts, twTypeFact } from "./asiaOpenTw";
import { factProblems } from "./factDraft";
import { buildIndex } from "./match";

const inst = (id: string, name: string, domains: string[] = [], city: string | null = null) => ({ id, name, city, website: null, domains });

describe("общее", () => {
  it("cleanHost чинит адреса из выгрузок", () => {
    expect(cleanHost("https://.unitri.ac.id")).toBe("unitri.ac.id");
    expect(cleanHost(" pcmb.unusultra.ac.id")).toBe("pcmb.unusultra.ac.id");
    expect(cleanHost("www.unisda.ac.id.")).toBe("unisda.ac.id");
    expect(cleanHost("http://www.nccu.edu.tw/p/403.php")).toBe("nccu.edu.tw");
    expect(cleanHost("a.ac.id, b.ac.id")).toBe("a.ac.id");
    expect(cleanHost(null)).toBeNull();
  });

  it("matchAsia: сайт, другое написание, общий домен только по флагу и на академическом домене", () => {
    const idx = buildIndex(
      [inst("a", "Tamkang University", ["english.tku.edu.tw"]), inst("b", "National Taiwan University", ["ntu.edu.tw"]), inst("c", "Blog Uni", ["x.blogspot.com"])],
      [{ institution_id: "b", alias: "國立臺灣大學" }],
    );
    expect(matchAsia(idx, { host: "ntu.edu.tw", name: "x", city: null, altNames: [] })).toEqual({ id: "b", by: "host" });
    expect(matchAsia(idx, { host: null, name: "國立台灣大學", city: null, altNames: twNameVariants("國立台灣大學") })).toEqual({ id: "b", by: "alt" });
    expect(matchAsia(idx, { host: "tku.edu.tw", name: "淡江大學", city: null, altNames: [] })).toBeNull();
    expect(matchAsia(idx, { host: "tku.edu.tw", name: "淡江大學", city: null, altNames: [] }, { baseDomain: true })).toEqual({ id: "a", by: "base" });
    expect(matchAsia(idx, { host: "y.blogspot.com", name: "Other", city: null, altNames: [] }, { baseDomain: true })).toBeNull();
  });

  it("создавать можно не больше 40% записей", () => {
    expect(creationAllowed(100, 40)).toBe(true);
    expect(creationAllowed(100, 41)).toBe(false);
    expect(creationAllowed(0, 0)).toBe(false);
  });

  it("числа и CSV с любым разделителем", () => {
    expect(cellNum("28,430")).toBe(28430);
    expect(cellNum("／")).toBeNull();
    expect(cellNum("")).toBeNull();
    const t = '﻿"A";"B"\r\n"1";"x;y"\r\n"2";"say ""hi"""\r\n';
    expect(delimiterOf(t)).toBe(";");
    expect(parseDelimited(t, ";")).toEqual([{ A: "1", B: "x;y" }, { A: "2", B: 'say "hi"' }]);
    expect(parseDelimited("a,b\n1,2", delimiterOf("a,b\n1,2"))).toEqual([{ a: "1", b: "2" }]);
  });

  it("фуригана убирается из общих строк XLSX", () => {
    expect(withoutRuby('<si><t>学校名</t><rPh sb="0" eb="3"><t>ガッコウメイ</t></rPh><phoneticPr fontId="1"/></si>')).toBe('<si><t>学校名</t><phoneticPr fontId="1"/></si>');
  });
});

describe("Тайвань", () => {
  const dir = twDirectory([
    { 學年度: "114", 代碼: "0001", 學校名稱: "國立政治大學", "公/私立": "公立", 縣市名稱: "[38]臺北市", 網址: "http://www.nccu.edu.tw", 體系別: "[1]一般" },
    { 學年度: "115", 代碼: "0001", 學校名稱: "國立政治大學", "公/私立": "公立", 縣市名稱: "[38]臺北市", 網址: "https://www.nccu.edu.tw/", 體系別: "[1]一般" },
    { 學年度: "115", 代碼: "1283", 學校名稱: "仁德醫護管理專科學校", "公/私立": "私立", 縣市名稱: "[10]苗栗縣", 網址: "http://www.jente.edu.tw", 體系別: "[2]技職" },
  ]);
  const row = (o: Record<string, string>) => ({ 學年度: "114", 學校代碼: "0001", 學校名稱: "國立政治大學", 科系代碼: "01111001", 科系名稱: "教育學系", "日間∕進修別": "D 日", 等級別: "B 學士", 學生數: "216", 教師數: "10", 上學年度畢業生數: "47", 縣市名稱: "30 臺北市", 體系別: "1 一般", ...o });
  const dept: Record<string, string>[] = [
    row({}),
    row({ 等級別: "M 碩士", 學生數: "29", 教師數: "0" }),
    row({ 等級別: "", 科系代碼: "01199Y03", 科系名稱: "教育學院", 學生數: "0", 教師數: "13" }),
    row({ "日間∕進修別": "N 職", 等級別: "M 碩士", 科系代碼: "01114006", 科系名稱: "學校行政碩士在職專班", 學生數: "81" }),
    row({ 學年度: "113", 學生數: "999" }),
    row({ 學校代碼: "1283", 學校名稱: "仁德醫護管理專科學校", 等級別: "5 五專", 科系代碼: "09130001", 科系名稱: "護理科", 學生數: "500", 教師數: "20" }),
  ];

  it("справочник: последний год, город, тип", () => {
    expect(dir.get("0001")).toMatchObject({ year: 115, city: "臺北市", website: "https://www.nccu.edu.tw/" });
    expect(twCity("30 臺北市")).toBe("臺北市");
    expect(twTypeFact(dir.get("0001")!)).toMatchObject({ field: "institution_type", value: "Государственный вуз, общий университетский профиль (一般)", as_of: "2026/27" });
    expect(rocYear(114)).toBe(2025);
  });

  it("программы: только дневные бакалавриат и выше, поле ISCED", () => {
    const p = twPrograms(dept, 114, dir);
    expect(p.map((x) => [x.row.degree_level, x.row.name])).toEqual([["bachelor", "教育學系"], ["master", "教育學系"]]);
    expect(p[0].row).toMatchObject({ external_key: "tw_moe:0001:01111001:B學士:D", field: "Образование и педагогика", academic_year: "2025/26", study_mode: "очная (дневная)" });
    expect(p[0].host).toBe("nccu.edu.tw");
    expect(p[0].row.extra).toMatchObject({ students: 216, teachers: 10, graduates_prev_year: 47 });
  });

  it("итоги вуза и факты; колледж без бакалавриата создать нельзя", () => {
    const t = twTotals(dept, 114);
    expect(t.get("0001")).toMatchObject({ students: 216 + 29 + 81, undergrad: 216, teachers: 33, degreePrograms: 2 });
    const f = twFacts(t.get("0001")!, 114);
    expect(f.map((x) => x.field)).toEqual(["students_total", "students_undergrad", "staff_academic", "programs_count"]);
    expect(f.every((x) => factProblems(x).length === 0)).toBe(true);
    const insts = twInstitutions(dir, t, ["0001", "1283"]);
    expect(insts.find((i) => i.key === "0001")).toMatchObject({ create: true, host: "nccu.edu.tw", lang: "zh", altNames: [] });
    expect(twNameVariants("國立臺灣大學")).toEqual(["國立台灣大學"]);
    expect(insts.find((i) => i.key === "1283")?.create).toBe(false);
  });

  it("плата: последний год, диапазон за семестр, нули пропускаются", () => {
    const fees = twTuitionFacts([
      { 學年度: "113", 學校統計處代碼: "0003", "日間學制學士班學雜費收費基準-醫學系": "39,000" },
      { 學年度: "114", 學校統計處代碼: "0003", "日間學制學士班學雜費收費基準-醫學系": "39,560", "日間學制學士班學雜費收費基準-商學院": "25,610", "日間學制學士班學雜費收費基準-其他": "0" },
    ]);
    const f = fees.get("0003")!;
    expect(f.year).toBe(114);
    expect(f.fact.field).toBe("tuition_note");
    expect(String(f.fact.value)).toMatch(/2025\/26: 25\s610–39\s560 TWD за семестр/);
    expect(f.fact.note).toContain("бизнес (商學院)");
    expect(f.fact.note).not.toContain("прочие");
    expect(factProblems(f.fact)).toEqual([]);
  });
});

describe("Япония", () => {
  const sheet = (labels: string[], rows: string[][]) => [["年度", "学校コード", "大きな見出し"], [], labels, ...rows];

  it("jpRecords находит строку машинных подписей и строки данных", () => {
    const recs = jpRecords(sheet(["年度", "学校コード", "学校名", "計_男"], [["2026", "F101110100010", "北海道大学", "5"], ["注", "", "", ""]]));
    expect(recs).toEqual([{ 年度: "2026", 学校コード: "F101110100010", 学校名: "北海道大学", 計_男: "5" }]);
  });

  it("код MEXT: вид и учредитель", () => {
    expect(jpCodeInfo("F101110100010")).toEqual({ kind: "university", control: "national" });
    expect(jpCodeInfo("F101210100134")).toEqual({ kind: "university", control: "public" });
    expect(jpCodeInfo("F224210107219")).toEqual({ kind: "junior_college", control: "public" });
  });

  const code = "F101110100010";
  const A: Record<string, string>[] = [{ 学校コード: code, 学校名: "北海道大学", 博士_男: "10", 博士_女: "5", 修士_男: "20", 修士_女: "", 専門_男: "", 専門_女: "", 本科_男: "60", 本科_女: "5" }];
  const B: Record<string, string>[] = [{ 学校コード: code, 学校名: "北海道大学", 学部名: "水産", 計_計: "8" }, { 学校コード: code, 学校名: "北海道大学", 学部名: "計", 計_計: "300" }];
  const F: Record<string, string>[] = [
    { 学校コード: code, 学校名: "北海道大学", 種類: "国費留学生", 国籍名: "タイ", 計_男: "2", 計_女: "2" },
    { 学校コード: code, 学校名: "北海道大学", 種類: "国費留学生", 国籍名: "計", 計_男: "3", 計_女: "2" },
    { 学校コード: code, 学校名: "北海道大学", 種類: "私費留学生", 国籍名: "計", 計_男: "4", 計_女: "1" },
    { 学校コード: code, 学校名: "北海道大学", 種類: "留学生以外の外国人学生", 国籍名: "計", 計_男: "9", 計_女: "9" },
  ];
  const D: Record<string, string>[] = [
    { 学校コード: code, 大学名: "北海道大学", 学部番号: "1A01", 所在地: "57", 昼夜別: "1", 課程別: "", 学部名: "文学部", 学科: "人文科学", 符号: "B902", "1年_男": "", "1年_女": "", "2年_男": "10", "2年_女": "5", 計_男: "30", 計_女: "10", 志願者_男: "40", 志願者_女: "20", 入学者_男: "8", 入学者_女: "2" },
    { 学校コード: code, 大学名: "北海道大学", 学部番号: "1A01", 所在地: "57", 昼夜別: "1", 課程別: "", 学部名: "文学部", 学科: "計", 符号: "9999", 志願者_男: "40", 志願者_女: "20" },
    { 学校コード: code, 大学名: "北海道大学", 学部番号: "1A02", 所在地: "57", 昼夜別: "1", 課程別: "", 学部名: "旧学部", 学科: "旧学科", 符号: "B999", "3年_男": "3", 計_男: "3" },
  ];

  it("итоги вуза: студенты программ, преподаватели из строки «計», только 留学生, заявления без строк «計»", () => {
    const s = jpSchools({ A, B, D, F }).get(code)!;
    expect(s).toMatchObject({ students: 100, undergrad: 65, staff: 300, intl: 10, applicants: 60 });
    const f = jpFacts(s, 2026);
    expect(f.find((x) => x.field === "intl_share")?.value).toBe(0.1);
    expect(f.find((x) => x.field === "institution_type")?.value).toBe("Национальный университет (国立大学)");
    expect(f.every((x) => factProblems(x).length === 0 && x.as_of === "2026-05-01")).toBe(true);
  });

  it("бакалавриат: только отделения с приёмом последних лет", () => {
    const p = jpUndergrad(D, 2026);
    expect(p).toHaveLength(1);
    expect(p[0].row).toMatchObject({ name: "文学部 人文科学", degree_level: "bachelor", academic_year: "2026/27", external_key: `niad:${code}:1A01:57:1:B902` });
    expect(p[0].row.extra).toMatchObject({ students: 40, applicants: 60, admitted: 10 });
  });

  it("магистратура и докторантура: уровень по 課程別, выпускники зарубежных вузов, студенты из 9-H", () => {
    const base = { 学校コード: code, 大学名: "北海道大学", 研究科番号: "1A58", 所在地: "57", 昼夜別: "1", 研究科名: "文学院", 専攻: "人文学", 符号: "B936" };
    const intake: Record<string, string>[] = [
      { ...base, 課程別: "1", 志願_計_男: "87", 志願_計_女: "91", 入学_計_男: "47", 入学_計_女: "46", 志願_外国_男: "26", 志願_外国_女: "38", 入学_外国_男: "10", 入学_外国_女: "14" },
      { ...base, 課程別: "3", 志願_計_男: "5", 入学_計_男: "4" },
      { ...base, 課程別: "1", 専攻: "計", 符号: "9999", 志願_計_男: "87" },
    ];
    const p = jpGraduate(intake, [{ ...base, 課程別: "1", 計_計: "185" }], 2026);
    expect(p.map((x) => x.row.degree_level)).toEqual(["master", "phd"]);
    expect(p[0].row.extra).toMatchObject({ students: 185, applicants: 178, admitted: 93, applicants_foreign_degree: 64, admitted_foreign_degree: 24 });
  });
});

describe("Индонезия", () => {
  it("год основания из серийной даты Excel и текста", () => {
    expect(idYear("37883")).toBe(2003);
    expect(idYear("2021-04-09")).toBe(2021);
    expect(idYear("")).toBeNull();
  });

  const pt = idInstitution({ npsn: "001007  ", nama_pt: "Universitas Padjadjaran", kelompok: "Negeri", nm_bp: "Universitas", Kabupaten_pt: "Kab. Sumedang", website: "www.unpad.ac.id", tgl_berdiri_pt: "21142" })!;
  const st = idInstitution({ npsn: "131018", nama_pt: "Sekolah Tinggi X", kelompok: "Swasta", nm_bp: "Sekolah Tinggi", website: "stx.ac.id" })!;
  const pts = new Map<string, IdPt>([[pt.npsn, pt], [st.npsn, st]]);
  const prodi: Record<string, string>[] = [
    { npsn: "001007  ", kode_prodi: "70201", nm_prodi: "Ilmu Komunikasi", nm_jenj_didik: "S1", nm_kel_bidang: "Sosial", a_stem: "NON STEM" },
    { npsn: "001007", kode_prodi: "11101", nm_prodi: "Kedokteran", nm_jenj_didik: "Profesi", nm_kel_bidang: "Kesehatan" },
    { npsn: "001007", kode_prodi: "55101", nm_prodi: "Informatika", nm_jenj_didik: "S2 Terapan", nm_kel_bidang: "Teknik", a_stem: "STEM" },
    { npsn: "131018", kode_prodi: "61201", nm_prodi: "Manajemen", nm_jenj_didik: "S1", nm_kel_bidang: "Ekonomi" },
  ];

  it("вуз, программы S1/S2 Terapan (профессиональные — нет), поле по-русски", () => {
    expect(pt).toMatchObject({ npsn: "001007", city: "Sumedang", host: "unpad.ac.id", founded: 1957 });
    const p = idPrograms(prodi, pts);
    expect(p.map((x) => x.row.external_key)).toEqual(["pddikti:001007:70201:S1", "pddikti:001007:55101:S2Terapan", "pddikti:131018:61201:S1"]);
    expect(p[0].row).toMatchObject({ degree_level: "bachelor", field: "Социальные науки", academic_year: "2024/25" });
    expect(p[1].row).toMatchObject({ degree_level: "master", extra: { stem: true } });
  });

  it("факты и правило создания: только университеты и институты с сайтом", () => {
    const counts = idProgramCounts(prodi);
    expect(counts.get("001007")).toEqual({ all: 3, degree: 2 });
    const f = idFacts(pt, counts.get("001007"), "Unggul");
    expect(f.map((x) => [x.field, x.value])).toEqual([
      ["institution_type", "Государственный вуз (PTN), университет (Universitas)"],
      ["founded", 1957],
      ["programs_count", 3],
      ["qa_result", "BAN-PT: Unggul"],
    ]);
    expect(f.every((x) => factProblems(x).length === 0)).toBe(true);
    const insts = idInstitutions(pts, counts);
    expect(insts.find((i) => i.key === "001007")?.create).toBe(true);
    expect(insts.find((i) => i.key === "131018")?.create).toBe(false);
  });
});

describe("Таиланд", () => {
  const cur: Record<string, string>[] = [
    { CURR_ID: "1", CURR_NAME: "หลักสูตรวิทยาศาสตรบัณฑิต สาขาวิชาเกษตรศาสตร์", UNIV_MASTER_NAME: "มหาวิทยาลัยเชียงใหม่", LEVEL_DESC: "ปริญญาตรี", ISCED_2013: "08-081-0810" },
    { CURR_ID: "2", CURR_NAME: "หลักสูตรบริหารธุรกิจบัณฑิต (หลักสูตรนานาชาติ)", UNIV_MASTER_NAME: "มหาวิทยาลัยเชียงใหม่", LEVEL_DESC: "ปริญญาโท", ISCED_2013: "04-041-0413" },
    { CURR_ID: "3", CURR_NAME: "ประกาศนียบัตร", UNIV_MASTER_NAME: "มหาวิทยาลัยเชียงใหม่", LEVEL_DESC: "อนุปริญญา", ISCED_2013: "04-041-0413" },
    { CURR_ID: "4", CURR_NAME: "หลักสูตร มหาวิทยาลัยเอเชียน", UNIV_MASTER_NAME: "", LEVEL_DESC: "ปริญญาตรี", ISCED_2013: "04-041-0413" },
  ];

  it("программы: уровни, ISCED, международные", () => {
    const p = thPrograms(cur, "2025");
    expect(p.map((x) => x.row.external_key)).toEqual(["th_mhesi:1", "th_mhesi:2"]);
    expect(p[0].row).toMatchObject({ degree_level: "bachelor", field: "Сельское, лесное, рыбное хозяйство и ветеринария" });
    expect(p[1].row.extra).toMatchObject({ international: true });
    expect(isInternational("abc")).toBe(false);
    expect(beYear(2568)).toBe(2025);
  });

  it("итоги вуза: последний год студентов и иностранцев", () => {
    const std: Record<string, string>[] = [
      { ACADEMIC_YEAR: "2567", UNIV_TYPE_NAME: "มหาวิทยาลัยรัฐในกำกับ", UNIV_MASTERNAME_TH: "มหาวิทยาลัยเชียงใหม่", LEV_NAME_ENG: "ป.ตรี", "ALL STD": "100" },
      { ACADEMIC_YEAR: "2567", UNIV_TYPE_NAME: "มหาวิทยาลัยรัฐในกำกับ", UNIV_MASTERNAME_TH: "มหาวิทยาลัยเชียงใหม่", LEV_NAME_ENG: "ป.โท", "ALL STD": "20" },
    ];
    const foreign: Record<string, string>[] = [
      { ACADEMIC_YEAR: "2567", UNIV_MASTERNAME_TH: "มหาวิทยาลัยเชียงใหม่", All_FOREIGN_STD: "50" },
      { ACADEMIC_YEAR: "2568", UNIV_MASTERNAME_TH: "มหาวิทยาลัยเชียงใหม่", All_FOREIGN_STD: "7" },
      { ACADEMIC_YEAR: "2568", UNIV_MASTERNAME_TH: "มหาวิทยาลัยเชียงใหม่", All_FOREIGN_STD: "3" },
    ];
    const s = thSchools(std, foreign, thPrograms(cur, "2025")).get("มหาวิทยาลัยเชียงใหม่")!;
    expect(s).toMatchObject({ students: 120, undergrad: 100, intl: 10, intlYear: 2568, programs: 2 });
    const f = thFacts(s, { students: "2-й семестр" });
    expect(f.map((x) => [x.field, x.value, x.as_of])).toEqual([
      ["institution_type", "Государственный автономный университет (มหาวิทยาลัยในกำกับของรัฐ)", "2024/25"],
      ["students_total", 120, "2024/25"],
      ["students_undergrad", 100, "2024/25"],
      ["students_intl", 10, "2025/26"],
      ["programs_count", 2, "2025"],
    ]);
    expect(f.every((x) => factProblems(x).length === 0)).toBe(true);
  });

  it("написания «ราชภัฏ» и «ราชภัฎ» сопоставляются", () => {
    expect(thNameVariants("มหาวิทยาลัยราชภัฏมหาสารคาม")).toEqual(["มหาวิทยาลัยราชภัฎมหาสารคาม"]);
    expect(thNameVariants("มหาวิทยาลัยเชียงใหม่")).toEqual([]);
  });
});
