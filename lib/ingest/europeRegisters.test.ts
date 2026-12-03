import { describe, expect, it } from "vitest";
import {
  dedupeQdr, durationMonths, eterCountry, eterFacts, eterMerge, eterNames, eterTypeRu, langOf, qaFact, qaRecords, qaSummaries, qdrDegree,
  qdrPrograms, qdrProgramRec, qdrQualifications, rorShort, splitFaculty, type EterRow,
} from "./europeRegisters";
import { parseTurtle } from "./europeRegistersTtl";
import { factProblems } from "./factDraft";

// ── ETER ───────────────────────────────────────────────────────────────────

const row = (year: number, extra: Record<string, unknown>): EterRow => {
  const r: EterRow = {
    "BAS.ETERID": { v: "MT0001" }, "BAS.REFYEAR": { v: year }, "BAS.COUNTRY": { v: "MT" }, "BAS.RORID": { v: "https://ror.org/03a62bv60" },
    "BAS.INSTNAME": { v: "University of Malta (L'Universita` ta` Malta)" }, "BAS.INSTNAMEENGL": { v: "University of Malta" },
    "BAS.LEGALSTAT": { v: 0 }, "BAS.INSTCATENGL": { v: "University" }, "BAS.INSTCATSTAND": { v: 1 }, "BAS.FOUNDYEAR": { v: 1769 },
    "BAS.WEBSITE": { v: "http://www.um.edu.mt" }, "GEO.CITY": { v: "Msida" }, "EQAR.ID": { v: "DEQARINST1712" },
  };
  for (const [k, v] of Object.entries(extra)) r[k] = v as EterRow[string];
  return r;
};

describe("ETER", () => {
  const rows = [
    row(2022, { "STUD.TOTALISCED5_7": { v: 10000 }, "STUD.ISCED5_7FOR": { v: 1200 }, "PERS.TOTACAHC": { v: 1400 }, "STUD.ISCED6TOTAL": { v: 5400 } }),
    row(2023, {
      "STUD.TOTALISCED5_7": { v: 10200 }, "STUD.FLAGTOTALISCED5_7": { v: ["rd", "rd"] }, "STUD.ISCED5_7FOR": { v: 1325 },
      "PERS.TOTACAHC": { c: "m" }, "STUD.ISCED6TOTAL": { v: 5490 }, "STUD.FLAGISCED6TOTAL": { v: ["ic"] },
    }),
    { "BAS.ETERID": { v: "XX0001" }, "BAS.REFYEAR": { v: 2023 }, "BAS.COUNTRY": { v: "??" } },
  ];
  const [h] = eterMerge(rows);

  it("последний год со значением по каждому показателю, сведения — из последнего года", () => {
    expect(eterMerge(rows)).toHaveLength(1);
    expect(h).toMatchObject({ eterId: "MT0001", country: "MT", ror: "03a62bv60", deqar: "DEQARINST1712", name: "University of Malta", host: "um.edu.mt", year: 2023 });
    expect(h.students).toEqual({ v: 10200, year: 2023, flags: ["rd"] });
    expect(h.staff).toEqual({ v: 1400, year: 2022, flags: [] });
  });

  it("факты: студенты, доля иностранцев (один год), персонал, год основания, тип", () => {
    const facts = eterFacts(h, 2026);
    const by = Object.fromEntries(facts.map((f) => [f.field, f]));
    expect(by.students_total).toMatchObject({ value: 10200, as_of: "2023/24" });
    expect(by.students_total.note).toMatch(/числа округлены/);
    expect(by.students_intl.value).toBe(1325);
    expect(by.intl_share.value).toBe(0.13);
    expect(by.staff_academic).toMatchObject({ value: 1400, as_of: "2022/23" });
    expect(by.founded.value).toBe(1769);
    expect(by.institution_type.value).toBe("Университет, государственный");
    // Флаг «ic» (противоречиво) — факт пишется как непроверенный.
    expect(by.students_undergrad.verification_status).toBe("unverified");
    for (const f of facts) expect(factProblems(f)).toEqual([]);
  });

  it("доля иностранцев не считается из разных лет", () => {
    const [x] = eterMerge([row(2022, { "STUD.ISCED5_7FOR": { v: 100 } }), row(2023, { "STUD.TOTALISCED5_7": { v: 1000 } })]);
    expect(eterFacts(x, 2026).map((f) => f.field)).not.toContain("intl_share");
  });

  it("коды и названия", () => {
    expect(eterCountry("UK")).toBe("GB");
    expect(eterCountry("EL")).toBe("GR");
    expect(eterCountry("xx1")).toBeNull();
    expect(rorShort("https://ror.org/03A62BV60")).toBe("03a62bv60");
    expect(rorShort("not a ror")).toBeNull();
    expect(eterTypeRu(2, 2)).toBe("Университет прикладных наук, частный, финансируется государством");
    expect(eterTypeRu(null, null)).toBeNull();
    expect(eterNames(h)).toEqual(["University of Malta", "University of Malta (L'Universita` ta` Malta)"]);
  });
});

// ── DEQAR в QDR ────────────────────────────────────────────────────────────

const QA = `@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix elm: <http://data.europa.eu/snb/model/elm/> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix adms: <http://www.w3.org/ns/adms#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix rov: <http://www.w3.org/ns/regorg#> .
@prefix foaf: <http://xmlns.com/foaf/0.1/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

<urn:acc1> rdf:type elm:Accreditation; elm:accreditingAgent <urn:agency>; elm:decision <https://data.deqar.eu/decision/positive>;
  elm:landingPage <urn:lp1>; elm:organisation <urn:org>; elm:status "released"; dct:issued "2021-03-15T00:00:00"^^xsd:dateTime;
  elm:expiryDate "2027-03-14T00:00:00"^^xsd:dateTime; elm:reviewDate "2027-03-14T00:00:00"^^xsd:dateTime;
  dct:title "Institutional accreditation"@en; dct:type <http://data.europa.eu/snb/accreditation/003293d2ce> .
<urn:acc0> rdf:type elm:Accreditation; elm:accreditingAgent <urn:agency>; elm:landingPage <urn:lp0>; elm:organisation <urn:org>;
  elm:status "released"; dct:issued "2014-01-01T00:00:00"^^xsd:dateTime; dct:title "Institutional evaluation"@en;
  dct:type <http://data.europa.eu/snb/accreditation/003293d2ce> .
<urn:acc2> rdf:type elm:Accreditation; elm:accreditingAgent <urn:agency>; elm:decision <https://data.deqar.eu/decision/negative>;
  elm:landingPage <urn:lp2>; elm:organisation <urn:org>; elm:status "released"; dct:issued "2024-05-01T00:00:00"^^xsd:dateTime;
  dct:title "Programme accreditation"@en; dct:type <http://data.europa.eu/snb/accreditation/e57dddfcf3> .
<urn:acc3> rdf:type elm:Accreditation; elm:organisation <urn:org>; elm:status "Not published anymore";
  dct:type <http://data.europa.eu/snb/accreditation/e57dddfcf3> .
<urn:lp1> rdf:type elm:WebResource; elm:contentUrl "https://data.deqar.eu/report/1"^^xsd:anyURI .
<urn:lp0> rdf:type elm:WebResource; elm:contentUrl "https://data.deqar.eu/report/0"^^xsd:anyURI .
<urn:lp2> rdf:type elm:WebResource; elm:contentUrl "https://data.deqar.eu/report/2"^^xsd:anyURI .
<urn:agency> rdf:type elm:Organisation; rov:legalName "AQ Austria"@en .
<urn:org> rdf:type elm:Organisation; rov:legalName "Universität Wien"@de, "University of Vienna"@en;
  adms:identifier <urn:id1>, <urn:id2>, <urn:id3>; foaf:homepage <urn:home>; elm:location <urn:loc>;
  elm:additionalNote <urn:note> .
<urn:id1> skos:notation "DEQARINST0001"; adms:schemeAgency "DEQAR"@en .
<urn:id2> skos:notation "https://data.deqar.eu/institution/1"; adms:schemeAgency "DEQAR"@en .
<urn:id3> skos:notation "AT0001"; adms:schemeAgency "ETER"@en .
<urn:home> elm:contentUrl "https://www.univie.ac.at/"^^xsd:anyURI .
<urn:loc> elm:spatialCode <http://publications.europa.eu/resource/authority/country/AUT> .
<urn:note> elm:noteLiteral "Uni Wien"@de; dct:subject <https://data.deqar.eu/subject/#institution-alternative-name> .
`;

describe("DEQAR", () => {
  const recs = qaRecords(parseTurtle(QA));

  it("только опубликованные; вуз с ID DEQAR/ETER, сайтом и страной", () => {
    expect(recs).toHaveLength(3);
    expect(recs[0].orgs[0]).toEqual({
      deqarId: "DEQARINST0001", deqarUrl: "https://data.deqar.eu/institution/1", eterId: "AT0001", name: "University of Vienna",
      altNames: ["Universität Wien", "Uni Wien"], host: "univie.ac.at", country: "AT",
    });
  });

  it("сводка: последняя институциональная оценка, отчёты не задваиваются между наборами", () => {
    const acc = qaSummaries(recs);
    qaSummaries(recs, acc); // тот же набор ещё раз (AMS повторяет отчёты «European Union»)
    const s = acc.map.get("DEQARINST0001")!;
    expect(s.inst?.reportUrl).toBe("https://data.deqar.eu/report/1");
    expect(s.programmes).toBe(1);
    expect(s.programmesPositive).toBe(0);
  });

  it("текст qa_result: агентство, решение, срок; пометка «срок истёк»", () => {
    const s = qaSummaries(recs).map.get("DEQARINST0001")!;
    const f = qaFact(s, "2026-12-03")!;
    expect(f.value).toBe("Институциональная оценка «Institutional accreditation» — AQ Austria; решение: положительное; действует с 15.03.2021 по 14.03.2027. Программных оценок в DEQAR: 1");
    expect(f.source_url).toBe("https://data.deqar.eu/institution/1");
    expect(f.as_of).toBe("2021-03-15");
    expect(factProblems(f)).toEqual([]);
    expect(String(qaFact(s, "2028-01-01")!.value)).toMatch(/\(срок истёк\)/);
  });

  it("без институциональной оценки — сводка по программам", () => {
    const only = qaSummaries(recs.filter((r) => r.level === "programme")).map.get("DEQARINST0001")!;
    expect(qaFact(only, "2026-12-03")!.value).toBe("Внешняя оценка программ: 1 в DEQAR (положительных: 0); последняя — AQ Austria, 01.05.2024, решение: отрицательное. Институциональной оценки в выгрузке нет");
  });
});

// ── Программы QDR ──────────────────────────────────────────────────────────

const QUALS = `@prefix elm: <http://data.europa.eu/snb/model/ontology/> .
@prefix adms: <http://www.w3.org/ns/adms#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix dct: <http://purl.org/dc/terms/> .
<urn:q> a elm:Qualification; elm:EQFLevel <http://data.europa.eu/snb/eqf/6>; elm:ISCEDFCode <http://data.europa.eu/snb/isced-f/0613>;
  dct:title "Bachelor in de informatica"@nl; adms:identifier <urn:qid> .
<urn:qid> skos:notation "VKS-6-1142" .
`;
const LOS = `@prefix elm: <http://data.europa.eu/snb/model/ontology/> .
@prefix adms: <http://www.w3.org/ns/adms#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix foaf: <http://xmlns.com/foaf/0.1/> .
@prefix rov: <http://www.w3.org/ns/regorg#> .
<http://data.europa.eu/snb/data/learningOpportunity/11111111-2222-3333-4444-555555555555> a elm:LearningOpportunity; elm:status "released";
  dct:title "Bachelor in de informatica"@nl; elm:learningAchievementSpecification <urn:ref>; elm:providedBy <urn:org>;
  elm:defaultLanguage <http://publications.europa.eu/resource/authority/language/NLD>; elm:duration "P3Y";
  foaf:homepage <urn:hp> .
<urn:ref> a elm:QualificationReference; adms:identifier <urn:refid> .
<urn:refid> skos:notation "VKS-6-1142" .
<urn:hp> elm:contentUrl "https://europa.eu/europass" .
<urn:org> a elm:Organisation; rov:legalName "Universiteit Gent, Faculty of Sciences"@nl; foaf:homepage <urn:orghp>; adms:identifier <urn:orgid> .
<urn:orghp> elm:contentUrl "http://www.ugent.be" .
<urn:orgid> skos:notation "110114" .
<urn:lo2> a elm:LearningOpportunity; elm:status "released"; dct:title "Postgraduate Certificate in Data"@en;
  elm:learningAchievementSpecification <urn:q2>; elm:providedBy <urn:org> .
<urn:q2> a elm:Qualification; elm:EQFLevel <http://data.europa.eu/snb/eqf/7> .
<urn:lo3> a elm:LearningOpportunity; elm:status "Not published anymore"; dct:title "Master of Arts"@en;
  elm:learningAchievementSpecification <urn:q2>; elm:providedBy <urn:org> .
<urn:lo4> a elm:LearningOpportunity; elm:status "released"; dct:title "Meisterprüfung"@de;
  elm:learningAchievementSpecification <urn:q4>; elm:providedBy <urn:org> .
<urn:q4> a elm:Qualification; elm:EQFLevel <http://data.europa.eu/snb/eqf/4> .
`;

describe("Europass QDR: программы", () => {
  const quals = qdrQualifications(parseTurtle(QUALS));
  const progs = qdrPrograms(parseTurtle(LOS), quals);

  it("EQF по ссылке на квалификацию из другого файла; только опубликованные EQF 6–7", () => {
    expect(quals.get("VKS-6-1142")).toEqual({ eqf: 6, isced: "0613", title: "Bachelor in de informatica" });
    expect(progs.map((p) => p.title)).toEqual(["Bachelor in de informatica", "Postgraduate Certificate in Data"]);
    expect(progs[0]).toMatchObject({
      loId: "11111111-2222-3333-4444-555555555555", eqf: 6, isced: "0613", languages: ["nl"], durationMonths: 36, url: null,
      provider: { name: "Universiteit Gent", host: "ugent.be", ids: ["110114"] }, faculty: "Faculty of Sciences",
    });
  });

  it("запись каталога: уровень, направление ISCED-F; сертификат — не степень", () => {
    const rec = qdrProgramRec(progs[0], { sourceId: "europass_qdr", country: "BE", instKey: "110114", portal: null })!;
    expect(rec.row).toMatchObject({ external_key: "europass_qdr:11111111-2222-3333-4444-555555555555", degree_level: "bachelor", field: "Информационные технологии", country_code: "BE" });
    expect(qdrProgramRec({ ...progs[0], isced: "000" }, { sourceId: "europass_qdr", country: "BE", instKey: "110114", portal: null })!.row.field).toBeNull();
    expect(qdrProgramRec(progs[1], { sourceId: "europass_qdr", country: "BE", instKey: "110114", portal: null })).toBeNull();
    expect(dedupeQdr([rec, { ...rec, row: { ...rec.row, external_key: "x" } }])).toHaveLength(1);
  });

  it("уровень по названию", () => {
    expect(qdrDegree({ title: "Master of Science (Comparative Social Change)", titleLocal: null, eqf: 7 })).toBe("master");
    expect(qdrDegree({ title: "Bachelor of Medicine", titleLocal: null, eqf: 7 })).toBe("bachelor");
    expect(qdrDegree({ title: "Bachelor-na-bachelor in de verpleegkunde", titleLocal: null, eqf: 6 })).toBeNull();
    expect(qdrDegree({ title: "Postgraduate Diploma in Management", titleLocal: null, eqf: 7 })).toBeNull();
    expect(qdrDegree({ title: "Award in Gifted Education", titleLocal: null, eqf: 6 })).toBeNull();
    expect(qdrDegree({ title: "Allgemeine Linguistik", titleLocal: null, eqf: 7 })).toBe("master");
    expect(qdrDegree({ title: "Nursing", titleLocal: null, eqf: 6 })).toBe("bachelor");
    expect(qdrDegree({ title: "MPhil (History and Geography)", titleLocal: null, eqf: 7 }, { 6: true, 7: false })).toBe("master");
    expect(qdrDegree({ title: "M.ED. SCHOOL GUIDANCE COUNSELLING", titleLocal: null, eqf: 7 }, { 6: true, 7: false })).toBe("master");
    expect(qdrDegree({ title: "PG.Cert. Strat & Organ Mgt DO", titleLocal: null, eqf: 7 })).toBeNull();
    expect(qdrDegree({ title: "Meisterprüfung für das Handwerk der FloristInnen", titleLocal: null, eqf: 6 })).toBeNull();
    expect(qdrDegree({ title: "Undergraduate Studies Program of the Department of Psychology", titleLocal: null, eqf: 6 }, { 6: false, 7: false })).toBe("bachelor");
  });

  it("без «бакалавр/магистр» в названии — по EQF, только если набор страны это разрешает", () => {
    // Латвия: EQF 7 без слова «магистр» — ординатура (не магистратура).
    expect(qdrDegree({ title: "Rheumatologist (RSU)", titleLocal: null, eqf: 7 }, { 6: false, 7: false })).toBeNull();
    expect(qdrDegree({ title: "Supervision specialist", titleLocal: null, eqf: 7 }, { 6: true, 7: false })).toBeNull();
    expect(qdrDegree({ title: "Diplomirani ekonomist (VS)", titleLocal: null, eqf: 6 }, { 6: true, 7: false })).toBe("bachelor");
  });

  it("обрезанное английское название заменяется полным местным", () => {
    const g = parseTurtle(`@prefix elm: <http://data.europa.eu/snb/model/ontology/> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix rov: <http://www.w3.org/ns/regorg#> .
<urn:lo> a elm:LearningOpportunity; elm:status "released"; dct:title "Academic bachelor's degree in mathematics for education and ..."@en,
  "Univerzitetni diplomirani profesor matematike"@sl; elm:learningAchievementSpecification <urn:q>; elm:providedBy <urn:o> .
<urn:q> a elm:Qualification; elm:EQFLevel <http://data.europa.eu/snb/eqf/6> .
<urn:o> a elm:Organisation; rov:legalName "University of Maribor"@en .`);
    const [p] = qdrPrograms(g);
    expect(p.title).toBe("Univerzitetni diplomirani profesor matematike");
    expect(p.titleLocal).toBeNull();
  });

  it("продолжительность, язык, факультет", () => {
    expect(durationMonths("P2Y")).toBe(24);
    expect(durationMonths("P3Y6M")).toBe(42);
    expect(durationMonths("P268D")).toBe(9);
    expect(durationMonths("P")).toBeNull();
    expect(durationMonths("P0D")).toBeNull();
    expect(langOf("http://publications.europa.eu/resource/authority/language/ENG")).toBe("en");
    expect(langOf("http://publications.europa.eu/resource/authority/language/XXX")).toBeNull();
    expect(splitFaculty("University of Ljubljana, Faculty of Arts")).toEqual({ base: "University of Ljubljana", faculty: "Faculty of Arts" });
    expect(splitFaculty("Trinity College Dublin, University of Dublin")).toEqual({ base: "Trinity College Dublin, University of Dublin", faculty: null });
  });
});
