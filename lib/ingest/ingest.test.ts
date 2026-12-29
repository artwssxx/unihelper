import { describe, expect, it } from "vitest";
import { buildIndex, matchInstitution, resolveDuplicates } from "./match";
import { baseDomain, hostOf, normName, num } from "./normalize";
import { rorToInstitution, type RorRecord } from "./ror";
import { scholarshipFileSchema, scholarshipProblems, scholarshipRows } from "./scholarship";
import { scorecardRow } from "./scorecard";
import { csvRecords, parseCsv, splitJsonArray } from "./stream";

const collect = async <T>(g: AsyncIterable<T>) => {
  const out: T[] = [];
  for await (const x of g) out.push(x);
  return out;
};
/** Режем строку на куски по n символов — граница может прийтись куда угодно. */
const pieces = (s: string, n: number) => Array.from({ length: Math.ceil(s.length / n) }, (_, i) => s.slice(i * n, i * n + n));

describe("потоковый разбор", () => {
  const json = '[\n {"a": 1, "s": "x}\\"{["},\n {"b": {"c": [1, {"d": 2}]}}, {"e": "]"}\n]';
  it("JSON-массив: объекты целиком при любой нарезке", async () => {
    for (const n of [1, 2, 3, 7, 1000]) {
      const objs = (await collect(splitJsonArray(pieces(json, n)))).map((x) => JSON.parse(x));
      expect(objs).toEqual([{ a: 1, s: 'x}"{[' }, { b: { c: [1, { d: 2 }] } }, { e: "]" }]);
    }
  });

  const csv = 'id,name,note\r\n1,"Smith, John","say ""hi"""\r\n2,Ann,"line1\nline2"\n3,,\n';
  it("CSV: кавычки, запятые и переносы внутри поля, CRLF", async () => {
    for (const n of [1, 2, 5, 1000]) {
      expect(await collect(parseCsv(pieces(csv, n)))).toEqual([
        ["id", "name", "note"], ["1", "Smith, John", 'say "hi"'], ["2", "Ann", "line1\nline2"], ["3", "", ""],
      ]);
    }
    expect(await collect(csvRecords([csv], ["name", "id"]))).toEqual([{ name: "Smith, John", id: "1" }, { name: "Ann", id: "2" }, { name: "", id: "3" }]);
  });
});

describe("нормализация", () => {
  it("домены и названия", () => {
    expect(hostOf("https://www.MIT.edu/admissions?x=1")).toBe("mit.edu");
    expect(hostOf("www.harvard.edu/")).toBe("harvard.edu");
    expect(hostOf("not a url")).toBeNull();
    expect(baseDomain("admissions.cs.harvard.edu")).toBe("harvard.edu");
    expect(baseDomain("www.ox.ac.uk")).toBe("ox.ac.uk");
    expect(normName("The University of Texas at Austin")).toBe("university of texas at austin");
    expect(normName("Eötvös Loránd University")).toBe("eotvos lorand university");
    expect(normName("Texas A&M University")).toBe("texas a and m university");
    expect(num("PrivacySuppressed")).toBeNull();
    expect(num("NULL")).toBeNull();
    expect(num("0.0365")).toBe(0.0365);
  });
});

describe("ROR → институт", () => {
  const rec: RorRecord = {
    id: "https://ror.org/03vek6s52",
    names: [
      { value: "Harvard University", types: ["ror_display", "label"], lang: "en" },
      { value: "Universidad de Harvard", types: ["label"], lang: "es" },
      { value: "Harvard", types: ["alias"], lang: null },
    ],
    types: ["education", "funder"],
    status: "active",
    established: 1636,
    domains: ["harvard.edu"],
    links: [{ type: "website", value: "https://www.harvard.edu" }, { type: "wikipedia", value: "https://en.wikipedia.org/wiki/Harvard_University" }],
    locations: [{ geonames_id: 4931972, geonames_details: { country_code: "us", name: "Cambridge" } }],
    relationships: [{ type: "child", id: "https://ror.org/xxx" }],
    external_ids: [{ type: "wikidata", all: ["Q13371"], preferred: "Q13371" }, { type: "grid", all: ["grid.38142.3c"], preferred: null }],
  };
  it("берёт название, страну, домены, синонимы и внешние ID", () => {
    const n = rorToInstitution(rec)!;
    expect(n.row).toMatchObject({ ror_id: "03vek6s52", name: "Harvard University", country_code: "US", city: "Cambridge", domains: ["harvard.edu"], parent_ror: null, source_id: "ror" });
    expect(n.aliases).toEqual([{ alias: "Universidad de Harvard", lang: "es", kind: "label" }, { alias: "Harvard", lang: null, kind: "alias" }]);
    expect(n.ids).toEqual([{ namespace: "wikidata", value: "Q13371" }, { namespace: "grid", value: "grid.38142.3c" }]);
  });
  it("пропускает не-образовательные и неактивные", () => {
    expect(rorToInstitution({ ...rec, types: ["company"] })).toBeNull();
    expect(rorToInstitution({ ...rec, status: "withdrawn" })).toBeNull();
  });
});

describe("College Scorecard → статистика и стоимость", () => {
  const row = {
    UNITID: "166027", OPEID: "00215500", INSTNM: "Harvard University", CITY: "Cambridge", STABBR: "MA", INSTURL: "www.harvard.edu/",
    CONTROL: "2", PREDDEG: "3", HIGHDEG: "4", ICLEVEL: "1", CURROPER: "1", DISTANCEONLY: "0",
    ADM_RATE: "0.0365", SATVR25: "740", SATVR75: "780", SATMT25: "760", SATMT75: "800", SAT_AVG: "1550", ACTCM25: "34", ACTCM75: "36",
    UGDS: "7000", UGDS_NRA: "0.1459", COSTT4_A: "89279", TUITIONFEE_IN: "64796", TUITIONFEE_OUT: "64796", NPT4_PUB: "NULL", NPT4_PRIV: "19148",
    C150_4: "0.97", RET_FT4: "0.98", MD_EARN_WNE_P10: "PrivacySuppressed", STUFACR: "7",
  };
  it("приём, SAT (сумма секций — приблизительно), стоимость с подписями", () => {
    const r = scorecardRow(row)!;
    expect(r.host).toBe("harvard.edu");
    expect(r.control).toBe("private_nonprofit");
    expect(r.stats).toMatchObject({ acceptance_rate: 0.0365, sat_25: 1500, sat_75: 1580, act_25: 34, act_75: 36, enrolled: 7000 });
    expect(r.stats.extra).toMatchObject({ sat_composite_approx: true, intl_share: 0.1459, median_earnings_10y: null });
    expect(r.costs.map((c) => [c.cost_type, c.applicant_category, c.amount])).toEqual([
      ["tuition", "out_of_state", 64796], ["total", "all", 89279], ["net_price", "us_federal_aid", 19148],
    ]);
  });
  it("доля принятых 0 — пропуск в отчёте, а не цифра", () => {
    expect(scorecardRow({ ...row, ADM_RATE: "0" })!.stats.acceptance_rate).toBeNull();
    expect(scorecardRow({ ...row, ADM_RATE: "1" })!.stats.acceptance_rate).toBe(1);
  });
  it("закрытые, 2-летние и только дистанционные — пропускаем", () => {
    expect(scorecardRow({ ...row, CURROPER: "0" })).toBeNull();
    expect(scorecardRow({ ...row, ICLEVEL: "2" })).toBeNull();
    expect(scorecardRow({ ...row, DISTANCEONLY: "1" })).toBeNull();
  });
});


describe("сопоставление с каталогом", () => {
  const idx = buildIndex(
    [
      { id: "psu", name: "Pennsylvania State University", city: "University Park", website: "https://www.psu.edu", domains: ["psu.edu"] },
      { id: "mit", name: "Massachusetts Institute of Technology", city: "Cambridge", website: "https://web.mit.edu", domains: ["mit.edu"] },
      { id: "a1", name: "Saint Mary's College", city: "Notre Dame", website: null, domains: ["saintmarys.edu"] },
      { id: "a2", name: "Saint Mary's College", city: "Moraga", website: null, domains: ["stmarys-ca.edu"] },
    ],
    [{ institution_id: "mit", alias: "MIT" }],
  );
  it("домен, затем название; кампус с общим доменом не прилипает к головному вузу", () => {
    expect(matchInstitution(idx, { host: "mit.edu", name: "Massachusetts Institute of Technology", city: "Cambridge" })).toEqual({ id: "mit", by: "host" });
    expect(matchInstitution(idx, { host: "altoona.psu.edu", name: "Pennsylvania State University-Penn State Altoona", city: "Altoona" })).toBeNull();
    expect(matchInstitution(idx, { host: "web.psu.edu", name: "Pennsylvania State University", city: "x" })).toEqual({ id: "psu", by: "domain" });
    expect(matchInstitution(idx, { host: null, name: "MIT", city: null })).toEqual({ id: "mit", by: "name" });
    // Два одноимённых — по городу.
    expect(matchInstitution(idx, { host: null, name: "Saint Mary's College", city: "Moraga" })).toEqual({ id: "a2", by: "name" });
    expect(matchInstitution(idx, { host: null, name: "Saint Mary's College", city: "Elsewhere" })).toBeNull();
  });
  it("несколько записей на один вуз: остаётся совпадающая по названию, остальные — отдельно", () => {
    const r = resolveDuplicates(idx, [
      { rec: { name: "Penn State World Campus", size: 9000 }, id: "psu" },
      { rec: { name: "Pennsylvania State University", size: 40000 }, id: "psu" },
      { rec: { name: "MIT", size: 4000 }, id: "mit" },
    ]);
    expect(r.kept.map((k) => k.rec.name).sort()).toEqual(["MIT", "Pennsylvania State University"]);
    expect(r.dropped.map((d) => d.name)).toEqual(["Penn State World Campus"]);
  });
});

describe("стипендии из официальных страниц", () => {
  const base = {
    id: "test_grant", provider: "Gov", name: "Test Grant", host_country: "HU", degree_levels: ["bachelor"],
    official_url: "https://example.gov/grant", apply_url: null, summary: "Тест.", eligible_nationalities: "граждане стран-партнёров",
    uz_eligible: "yes", tuition_coverage: "full", living_coverage: "partial", travel_coverage: "unknown", amount_text: "43 700 HUF в месяц",
    renewal: null, application_process: null, requirements: null,
    deadlines: [{ cycle: "2027/28", deadline_type: "application", opens_at: "2026-11-01", closes_at: "2027-01-15", date_precision: "day", status: "confirmed", applicant_category: null, note: null, source_url: null }],
    evidence: [
      { field: "uz_eligible", source_url: "https://example.gov/countries", value: "yes", excerpt: "Uzbekistan", retrieved_at: "2026-12-03T00:00:00Z" },
      { field: "amount_text", source_url: "https://example.gov/grant", value: "43 700 HUF", excerpt: "HUF 43,700 per month", retrieved_at: null },
      { field: "coverage", source_url: "https://example.gov/grant", value: "full/partial", excerpt: "tuition-free", retrieved_at: null },
      { field: "deadlines", source_url: "https://example.gov/grant", value: "2027-01-15", excerpt: "15 January 2027", retrieved_at: null },
    ],
    verification_status: "verified", review_status: "pending", verified_at: "2026-12-03T00:00:00Z",
  };
  it("валидная запись проходит; строки получают источник и категорию по умолчанию", () => {
    const p = scholarshipFileSchema.parse(base);
    expect(scholarshipProblems(p)).toEqual([]);
    const rows = scholarshipRows(p, "official_pages");
    expect(rows.row.source_id).toBe("official_pages");
    expect(rows.deadlines[0]).toMatchObject({ applicant_category: "international", source_url: "https://example.gov/grant", status: "confirmed" });
    expect(rows.evidence).toHaveLength(4);
  });
  it("сумма и сроки без доказательства — проблема, неизвестное — не требует", () => {
    const p = scholarshipFileSchema.parse({ ...base, evidence: [] });
    expect(scholarshipProblems(p)).toEqual(["amount_text без доказательства", "uz_eligible без доказательства", "tuition_coverage без доказательства", "living_coverage без доказательства", "сроки без доказательства"]);
    const unknown = scholarshipFileSchema.parse({ ...base, evidence: [], amount_text: null, uz_eligible: "unknown", tuition_coverage: "unknown", living_coverage: "unknown", deadlines: [] });
    expect(scholarshipProblems(unknown)).toEqual([]);
    expect(scholarshipFileSchema.safeParse({ ...base, uz_eligible: "maybe" }).success).toBe(false);
  });
});
