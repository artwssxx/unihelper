import { describe, expect, it } from "vitest";
import { factProblems } from "./factDraft";
import {
  aclasRecord, brightkeyCountry, brightkeyUniversity, europeRecord, intlFromText, isRankingRef, nameVariants, pickSourceUrl, planWikidata,
} from "./openInstitutions";

const FILE = "https://github.com/DataBizex/Europe-universities-dataset/blob/main/data/universities_europe.csv";

const row = (over: Record<string, string>) => ({
  external_id: "ie-university-college-dublin", country_code: "ie", name: "University College Dublin", city: "Dublin", website: "https://www.ucd.ie",
  institution_type: "public_university", institution_type_raw: "Public University", students_approx: "38000", students_raw: "over 38,000 students (IUA profile, 2025)",
  teaching_language: "english", rank_qs: "118", rank_us_news: "200", is_active: "True", source_urls: "https://www.iua.ie/x; https://en.wikipedia.org/wiki/UCD",
  verified_on: "2026-09-15", ...over,
});

const SOURCES = [
  { url: "https://www.iua.ie/ouruniversities/ucd/", what: "Irish Universities Association profile: enrolment and identity" },
  { url: "https://www.irishtimes.com/x", what: "QS World University Rankings 2026 position" },
  { url: "https://en.wikipedia.org/wiki/University_College_Dublin", what: "Institution profile: type, campus, founding, subject focus" },
];

describe("European Universities Reference Dataset", () => {
  it("строка с первоисточниками: факты со ссылками по смыслу, без рейтингов", () => {
    const r = europeRecord(row({}), SOURCES, FILE)!;
    expect(r).toMatchObject({ key: "ie-university-college-dublin", country: "IE", host: "ucd.ie", verified: true });
    const by = Object.fromEntries(r.facts.map((f) => [f.field, f]));
    expect(Object.keys(by).sort()).toEqual(["institution_type", "language_of_instruction", "students_total"]);
    expect(by.students_total).toMatchObject({ value: 38000, source_url: SOURCES[0].url, as_of: "2026-09-15", excerpt: "over 38,000 students (IUA profile, 2025)" });
    expect(by.institution_type).toMatchObject({ value: "государственный университет", source_url: SOURCES[2].url });
    expect(by.language_of_instruction.value).toBe("английский");
    for (const f of r.facts) {
      expect(f.verification_status).toBeUndefined();
      expect(factProblems(f)).toEqual([]);
      expect(JSON.stringify(f)).not.toMatch(/118|rank/i);
    }
  });

  it("строка без ссылок: unverified, ссылка на файл набора", () => {
    const r = europeRecord(row({ source_urls: "", verified_on: "", teaching_language: "", students_raw: "about 29,000 students including around 3,000 international" }), [], FILE)!;
    expect(r.verified).toBe(false);
    expect(r.facts.map((f) => f.field).sort()).toEqual(["institution_type", "students_intl", "students_total"]);
    for (const f of r.facts) expect(f).toMatchObject({ verification_status: "unverified", source_url: FILE, as_of: null });
    expect(r.facts.find((f) => f.field === "students_intl")!.value).toBe(3000);
  });

  it("неактивные и неполные строки пропускаются", () => {
    expect(europeRecord(row({ is_active: "False" }), [], FILE)).toBeNull();
    expect(europeRecord(row({ country_code: "" }), [], FILE)).toBeNull();
  });

  it("варианты названия: без пояснения в скобках", () => {
    expect(nameVariants("University College London (UCL)")).toEqual(["University College London (UCL)", "University College London"]);
    expect(nameVariants("Ulster University")).toEqual(["Ulster University"]);
  });

  it("иностранцы — только явное число", () => {
    expect(intlFromText("over 30,000 students, around 6,300 international")).toBe(6300);
    expect(intlFromText("around 12,000 students, roughly one-third international")).toBeNull();
    expect(intlFromText("around 20,000 students")).toBeNull();
  });

  it("ссылки рейтингов не годятся как источник факта", () => {
    expect(isRankingRef({ url: "https://www.universityofgalway.ie/rankings/qs/", what: "" })).toBe(true);
    expect(isRankingRef({ url: "https://www.usnews.com/education/x", what: "profile" })).toBe(true);
    expect(isRankingRef({ url: "https://hea.ie/x", what: "Higher Education Authority reference" })).toBe(false);
    expect(pickSourceUrl([SOURCES[1]], [/type/], ["https://www.irishtimes.com/rank-x", "https://en.wikipedia.org/wiki/X"])).toBe("https://en.wikipedia.org/wiki/X");
  });
});

describe("BrightKey", () => {
  const URL = "https://github.com/brightkey-edu/brightkey-university-dataset/blob/main/data/countries.csv";
  it("страна: виза, как подавать и плата — по-русски, оригинал в цитате, unverified", () => {
    const c = brightkeyCountry({ slug: "uk", name: "United Kingdom", visa_info: "Graduate Route: 2 years post-study work (reducing to 18 months from Jan 2027)", application_system: "UCAS", avg_intl_fee: "£22,000–45,000/year" }, URL, "2026")!;
    expect(c.country).toBe("GB");
    const by = Object.fromEntries(c.facts.map((f) => [f.field, f]));
    expect(by.visa_note.value).toBe("Graduate Route: 2 года работы после учёбы (с января 2027 года — 18 месяцев)");
    expect(by.visa_note.excerpt).toBe("Graduate Route: 2 years post-study work (reducing to 18 months from Jan 2027)");
    expect(by.application_platform.value).toBe("UCAS");
    expect(by.tuition_note.value).toBe("£22 000–45 000 в год");
    for (const f of c.facts) {
      expect(f.verification_status).toBe("unverified");
      expect(f.note).toMatch(/BrightKey \(CC BY 4\.0\), сверь с официальным сайтом/);
      expect(factProblems(f)).toEqual([]);
    }
  });

  it("незнакомый текст остаётся оригиналом; сводная строка «europe» — не страна", () => {
    expect(brightkeyCountry({ slug: "japan", visa_info: "New rule text", application_system: "", avg_intl_fee: "" }, URL, "2026")!.facts[0].value).toBe("New rule text");
    expect(brightkeyCountry({ slug: "europe", visa_info: "Varies" }, URL, "2026")).toBeNull();
  });

  it("вуз: студенты и доля иностранцев, без tier", () => {
    const u = brightkeyUniversity({ slug: "university-of-oxford", name: "University of Oxford", country: "uk", city: "Oxford", students: "27000", intl_student_pct: "46", website: "https://www.ox.ac.uk", network_strength_tier: "S" }, URL, "2026")!;
    expect(u).toMatchObject({ country: "GB", host: "ox.ac.uk" });
    expect(u.facts.map((f) => [f.field, f.value])).toEqual([["students_total", 27000], ["intl_share", 0.46]]);
    expect(JSON.stringify(u)).not.toMatch(/tier|"S"/);
  });
});

describe("ACLAS census", () => {
  it("QID, ROR, домен и страна; score не читаем", () => {
    expect(aclasRecord({ qid: "Q32393", name: "Namangan State University", country: "Uzbekistan", domain: "namdu.uz", website: "http://www.namdu.uz", ror_id: "00k8k8t47", recognition_score: "4" }))
      .toEqual({ qid: "Q32393", name: "Namangan State University", country: "UZ", host: "namdu.uz", ror: "00k8k8t47" });
    expect(aclasRecord({ qid: "x1", name: "A" })).toBeNull();
    expect(aclasRecord({ qid: "Q1", name: "A", country: "People's Republic of China", domain: "", website: "https://www.a.edu.cn/", ror_id: "" })).toMatchObject({ country: "CN", host: "a.edu.cn", ror: null });
  });

  it("QID добавляем только вузу без QID и только свободный", () => {
    const existing = new Map([["Q1", "inst-a"], ["Q2", "inst-b"]]);
    const r = planWikidata(
      [
        { qid: "Q1", instId: "inst-a" }, // уже записан
        { qid: "Q2", instId: "inst-c" }, // QID у другого вуза
        { qid: "Q3", instId: "inst-a" }, // у вуза уже есть другой QID
        { qid: "Q4", instId: "inst-d" }, // новый
        { qid: "Q5", instId: "inst-d" }, // второй QID тому же вузу — нет
      ],
      existing,
    );
    expect(r.add).toEqual([{ institution_id: "inst-d", namespace: "wikidata", value: "Q4" }]);
    expect(r).toMatchObject({ known: 1, taken: 1, otherQid: 2 });
  });
});
