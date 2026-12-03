import { describe, expect, it } from "vitest";
import {
  NO_DBH_HOST, langText, noAcademicStaff, noField, noInstitutions, noLatestAutumn, noPlaces, noPrograms, pickOffering, ptEnglish, ptLevel,
  ptPrograms, ptRecords, ptTotals, seAcademicYear, seCity, seLevel, sePrograms, seProvider, titleCity,
  type DbhRow, type NoInst, type SusaEvent, type SusaInfo,
} from "./europeNational";
import { hostOf } from "./normalize";

// ── Швеция ──────────────────────────────────────────────────────────────────

const str = (sv: string, en?: string) => ({ strings: [{ lang: "swe", value: sv }, ...(en ? [{ lang: "eng", value: en }] : [])] });
const info = (id: string, code: string, o: Partial<SusaInfo["content"]> = {}): SusaInfo => ({
  id,
  content: {
    code, title: str("Masterprogram i AI", "Master's Programme in AI"), credits: { credits: 120 }, configuration: { code: "program" },
    resultIsDegree: true, educationLevels: [{ code: "avancerad" }], degrees: [str("Masterexamen")], ...o,
  },
});
const event = (id: string, edu: string, o: { prov?: string; last?: string; year?: string; sem?: string; lang?: string[]; intl?: boolean; fee?: { first: number; total: number } | null; cancelled?: boolean } = {}): SusaEvent => ({
  id,
  content: {
    education: edu,
    providers: [o.prov ?? "p.uoh.bth"],
    url: { urls: [{ lang: "eng", value: "https://www.bth.se/english/X" }] },
    isCancelled: o.cancelled ?? false,
    languageOfInstructions: o.lang ?? ["eng"],
    paceOfStudy: { percentage: 100 },
    application: { code: "90628", last: o.last ?? "2027-01-15" },
    locations: [{ studyLocation: str("Campus Karlskrona") }],
    extensions: [{
      tuitionFee: o.fee === null ? { value: false } : { value: true, ...(o.fee ?? { first: 70000, total: 280000 }) },
      startPeriod: { period: { year: o.year ?? "2027", semester: o.sem ?? "HT" } },
      applicationDetails: { visibleToInternationalApplicants: o.intl ?? true },
    }],
  },
});
const providers = new Map([
  ["p.uoh.bth", { id: "p.uoh.bth", nameSv: "Blekinge tekniska högskola", nameEn: "Blekinge Institute of Technology", host: "bth.se", city: "Karlskrona" }],
]);

describe("Швеция: Susa-navet", () => {
  it("уровни: подготовительный год, интегрированная магистратура, магистр без отметки о степени", () => {
    expect(seLevel("förutbildning", 60, false)).toEqual({ level: "foundation", integrated: false });
    expect(seLevel("grund", 180, true)).toEqual({ level: "bachelor", integrated: false });
    expect(seLevel("grund", 120, true)).toEqual({ level: "other", integrated: false });
    expect(seLevel("grundavancerad", 300, true)).toEqual({ level: "bachelor", integrated: true });
    expect(seLevel("avancerad", 120, true).level).toBe("master");
    expect(seLevel("avancerad", 120, false, "Entrepreneurship (master's programme)").level).toBe("master");
    expect(seLevel("avancerad", 60, false, "Påbyggnadsutbildning").level).toBe("other");
  });

  it("учебный год по семестру старта, город из места учёбы", () => {
    expect(seAcademicYear("2027", "HT")).toBe("2027/28");
    expect(seAcademicYear("2027", "VT")).toBe("2026/27");
    expect(seAcademicYear(undefined, "HT")).toBeNull();
    expect(seCity("Campus Karlskrona")).toBe("Karlskrona");
    expect(seCity("Uppsala")).toBe("Uppsala");
    expect(seCity("Distans")).toBeNull();
    expect(seCity("Campus Helsingborg och Lund")).toBeNull();
    expect(titleCity("GÖTEBORG")).toBe("Göteborg");
    expect(titleCity("08-608 40 00")).toBeNull();
  });

  it("организатор: только вузы (p.uoh.*), сайт → хост", () => {
    const p = { id: "p.uoh.hs", content: { name: str("Högskolan i Skövde", "University of Skövde"), url: { urls: [{ lang: "swe", value: "https://www.his.se/" }] }, visitAddresses: [{ town: "SKÖVDE" }] } };
    expect(seProvider(p, hostOf)).toEqual({ id: "p.uoh.hs", nameSv: "Högskolan i Skövde", nameEn: "University of Skövde", host: "his.se", city: "Skövde" });
    expect(seProvider({ ...p, id: "p.pu.e3.boras" }, hostOf)).toBeNull();
    expect(langText(str("a", "b"), "eng")).toBe("b");
  });

  it("представительное предложение: ближайший открытый международный приём", () => {
    const i = info("i1", "AI");
    const offers = [
      { info: i, ev: event("e1", "i1", { last: "2026-04-15", year: "2026" }) },
      { info: i, ev: event("e2", "i1", { last: "2027-04-15", intl: false }) },
      { info: i, ev: event("e3", "i1", { last: "2027-01-15" }) },
    ];
    expect(pickOffering(offers, "2026-12-03").ev.id).toBe("e3");
    expect(pickOffering(offers.slice(0, 1), "2026-12-03").ev.id).toBe("e1");
  });

  it("программы: одна строка на вуз + код, плата в год = вся программа / (hp / 60), курсы и закрытые не берём", () => {
    const infos = [
      info("i1", "DVAAN"), info("i2", "DVAAO"),
      info("i3", "KURS", { configuration: { code: "kurs" } }),
      info("i4", "OLD", { title: str("Gammalt program", "Old Programme") }),
      info("i5", "BAS", { educationLevels: [{ code: "förutbildning" }], resultIsDegree: false, credits: { credits: 60 }, title: str("Basår") }),
    ];
    const events = [
      event("e1", "i1", { year: "2026", last: "2026-01-15", lang: ["swe"] }),
      event("e2", "i2", { year: "2027", last: "2027-01-15" }),
      event("e3", "i3"),
      event("e4", "i4", { year: "2022", last: "2022-01-15" }),
      event("e5", "i5", { fee: null, lang: ["swe"] }),
      event("e6", "i1", { prov: "p.pu.e3.boras" }),
      event("e7", "i2", { cancelled: true }),
    ];
    const { recs, skipped } = sePrograms(infos, events, providers, "2026-12-03");
    // Коды наборов разных лет (DVAAN, DVAAO) с тем же названием и объёмом — одна программа.
    expect(recs.map((r) => r.row.external_key).sort()).toEqual(["se_susa_navet:bth:BAS", "se_susa_navet:bth:DVAAO"]);
    expect(skipped).toMatchObject({ not_program: 1, no_provider: 1, cancelled: 1, stale: 1 });
    const m = recs.find((r) => r.row.external_key.endsWith("DVAAO"))!.row;
    expect(m).toMatchObject({
      name: "Master's Programme in AI", degree_level: "master", languages: ["en", "sv"], duration_months: 24, tuition_min: 140000, tuition_max: 140000,
      currency: "SEK", academic_year: "2027/28", city: "Karlskrona", official_url: "https://www.bth.se/english/X",
    });
    expect(m.tuition_note).toMatch(/120 hp — 280\s000 SEK, первый взнос 70\s000 SEK/);
    expect(m.extra).toMatchObject({ program_code: "DVAAO", program_codes: ["DVAAN", "DVAAO"], application_deadline: "2027-01-15", tuition_total: 280000, tuition_first_installment: 70000, name_sv: "Masterprogram i AI", offerings: 2 });
    const b = recs.find((r) => r.row.external_key.endsWith("BAS"))!.row;
    expect(b).toMatchObject({ degree_level: "foundation", tuition_min: null, currency: null, tuition_note: null, name: "Basår" });
  });
});

// ── Норвегия ────────────────────────────────────────────────────────────────

describe("Норвегия: DBH", () => {
  it("вузы: действующие типы 02/11/12/82/83 и UNIS, без органов и союзов", () => {
    const rows: DbhRow[] = [
      { Institusjonskode: "1150", Institusjonsnavn: "Norges teknisk-naturvitenskapelige universitet", Kortnavn: "NTNU", Institusjonstypekode: "11", "Gyldig til": "99999" },
      { Institusjonskode: "0211", Institusjonsnavn: "Høgskolen i Bodø", Institusjonstypekode: "02", "Gyldig til": "20103" },
      { Institusjonskode: "9219", Institusjonsnavn: "NOKUT", Institusjonstypekode: "92", "Gyldig til": "99999" },
      { Institusjonskode: "9205", Institusjonsnavn: "Universitetssenteret på Svalbard", Kortnavn: "UNIS", Institusjonstypekode: "92", "Gyldig til": "99999" },
      { Institusjonskode: "1174", Institusjonsnavn: "Nord universitet", Kortnavn: "NU", Institusjonstypekode: "11", "Gyldig til": "99999" },
      { Institusjonskode: "-1", Institusjonsnavn: "Institusjon ikke angitt", "Gyldig til": "99999" },
    ];
    expect(noInstitutions(rows).map((i) => [i.code, i.short, i.host])).toEqual([["1150", "NTNU", null], ["9205", "UNIS", null], ["1174", "NU", NO_DBH_HOST["1174"]]]);
  });

  it("студенты: последний осенний семестр; преподаватели: ставки UN1/UN3/UN4 без стипендиатов", () => {
    const st: DbhRow[] = [
      { Institusjonskode: "1110", "Årstall": "2026", Semester: "1", "Antall totalt": "25960" },
      { Institusjonskode: "1110", "Årstall": "2026", Semester: "3", "Antall totalt": "28486" },
      { Institusjonskode: "1110", "Årstall": "2025", Semester: "3", "Antall totalt": "27909" },
    ];
    expect(noLatestAutumn(st)).toEqual({ year: 2026, byInst: new Map([["1110", 28486]]) });
    const cat = new Map([["1013", "UN1"], ["1017", "UN2"], ["1474", "UN3"], ["1064", "AD2"]]);
    const staff: DbhRow[] = [
      { Institusjonskode: "1150", "Årstall": "2026", Stillingskode: "1013", "Antall årsverk": 100.6 },
      { Institusjonskode: "1150", "Årstall": "2026", Stillingskode: "1017", "Antall årsverk": 500 },
      { Institusjonskode: "1150", "Årstall": "2026", Stillingskode: "1474", "Antall årsverk": 10.2 },
      { Institusjonskode: "1150", "Årstall": "2026", Stillingskode: "1064", "Antall årsverk": 300 },
      { Institusjonskode: "1150", "Årstall": "2025", Stillingskode: "1013", "Antall årsverk": 90 },
    ];
    expect(noAcademicStaff(staff, cat)).toEqual({ year: 2026, byInst: new Map([["1150", 111]]) });
  });

  it("места и баллы: последний год мест, балл — последний ненулевой; 0 = приняты все", () => {
    const rows: DbhRow[] = [
      { Institusjonskode: "1150", "Årstall": "2026", Semester: "3", Studieprogramkode: "BIT", Opptakstype: "N", "Poenggrense ordinær kvote": "52.30", "Poenggrense primærkvote": "50.10", "Antall studieplasser": 120 },
      { Institusjonskode: "1150", "Årstall": "2025", Semester: "3", Studieprogramkode: "BIT", Opptakstype: "N", "Poenggrense ordinær kvote": "51.00", "Antall studieplasser": 110 },
      { Institusjonskode: "1150", "Årstall": "2026", Semester: "3", Studieprogramkode: "BIO", Opptakstype: "N", "Poenggrense ordinær kvote": "0.00", "Antall studieplasser": 20 },
      { Institusjonskode: "1150", "Årstall": "2026", Semester: "3", Studieprogramkode: "MSC", Opptakstype: "L", "Antall studieplasser": 30 },
    ];
    const p = noPlaces(rows);
    expect(p.get("1150|BIT")).toMatchObject({ year: 2026, places: 120, cutoff: 52.3, cutoffPrimary: 50.1, cutoffYear: 2026, national: true });
    expect(p.get("1150|BIO")).toMatchObject({ places: 20, cutoff: null, allAdmitted: true });
    expect(p.get("1150|MSC")).toMatchObject({ places: 30, cutoff: null, national: false });
  });

  it("программы: уровни, действующие, без повышения квалификации; язык, область NUS, длительность", () => {
    const insts = new Map<string, NoInst>([["1150", { code: "1150", name: "NTNU", short: "NTNU", type: "11", host: null }]]);
    const base = { Institusjonskode: "1150", "Årstall": "2026", Semester: "3", "Videreutd.": "0", "Tilbys til": "99999", Studiepoeng: "120.00", "Andel av heltid": "1.00", "Underv.språk": "ENG", Organisering_kode: "4" };
    const rows: DbhRow[] = [
      { ...base, Studieprogramkode: "MSIT", Studieprogramnavn: "Information Technology - Master's Programme", Nivåkode: "M2", "NUS-kode": "755101" },
      { ...base, Studieprogramkode: "MTIØT", Studieprogramnavn: "Industriell økonomi - masterstudium (5-årig)", Nivåkode: "M5", Studiepoeng: "300.00", "Underv.språk": "NOR" },
      { ...base, Studieprogramkode: "OLD", Studieprogramnavn: "Old", Nivåkode: "B3", "Tilbys til": "20261" },
      { ...base, Studieprogramkode: "EVU", Studieprogramnavn: "Videreutdanning", Nivåkode: "M2", "Videreutd.": "1" },
      { ...base, Studieprogramkode: "EMNE", Studieprogramnavn: "Enkeltemner", Nivåkode: "LN" },
      { ...base, Studieprogramkode: "DELT", Studieprogramnavn: "Deltid", Nivåkode: "B3", Studiepoeng: "180.00", "Andel av heltid": "0.50", Organisering_kode: "5" },
    ];
    const places = new Map([["1150|MSIT", { year: 2026, places: 40, cutoff: null, cutoffPrimary: null, cutoffYear: null, allAdmitted: false, national: false }]]);
    const { recs, skipped } = noPrograms(rows, insts, 2026, places);
    expect(recs.map((r) => r.row.external_key)).toEqual(["no_dbh:1150:MSIT", "no_dbh:1150:MTIØT", "no_dbh:1150:DELT"]);
    expect(skipped).toMatchObject({ ended: 1, further_ed: 1, level: 1 });
    expect(recs[0].row).toMatchObject({ degree_level: "master", languages: ["en"], field: "Естественные и технические науки", duration_months: 24, study_mode: "очно", academic_year: "2026/27" });
    expect(recs[0].row.extra).toMatchObject({ quota_total: 40, credits_ects: 120 });
    expect(recs[0].row.extra.cutoff_score).toBeUndefined();
    expect(recs[1].row).toMatchObject({ degree_level: "bachelor", languages: ["no"] });
    expect(recs[1].row.extra.integrated_master).toBe(true);
    expect(recs[2].row).toMatchObject({ duration_months: 72, study_mode: "онлайн и очные сессии, неполная нагрузка 50%" });
    expect(noField("669904")).toBe("Здравоохранение, социальная работа и спорт");
    expect(noField("x")).toBeNull();
  });
});

// ── Португалия ──────────────────────────────────────────────────────────────

describe("Португалия: Infocursos", () => {
  const head = ["Estabelecimento", "CodigoEstabelecimento", "UnidadeOrganica", "CodigoUnidadeOrganica", "Natureza", "TipoEnsino", "NomeCurso", "CodigoCurso", "Grau"];
  const sheet = (cols: string[], rows: string[][]) => [["PORTAL INFOCURSOS"], ["6) Distribuição"], [...head, ...cols], ...rows, ["Fonte: RAIDES24"]];
  const uni = ["Universidade dos Açores", "0100", "Faculdade de Ciências", "0160", "Público", "Universitário"];
  const nat = ptRecords(sheet(["NumeroInscritos", "NumeroPortugueses", "NumeroEstrangeiros", "AnoLetivo"], [
    [...uni, "Ciências do Oceano (ensino em inglês)", "A017", "Licenciatura 1.º ciclo", "40", "30", "10", "2024/25"],
    [...uni, "Medicina", "9813", "Mestrado Integrado", "300", "290", "10", "2024/25"],
    [...uni, "Biologia", "M100", "Mestrado 2.º ciclo", "", "", "", "2024/25"],
    [...uni, "Farmácia (Preparatórios)", "8031", "Preparatórios de Mestrado Integrado", "4", "4", "0", "2024/25"],
    [...uni, "Turismo", "T001", "CTeSP", "20", "20", "0", "2024/25"],
  ]));

  it("лист → записи без сносок; уровни; английский — только по названию", () => {
    expect(nat).toHaveLength(5);
    expect(ptLevel("Licenciatura 1.º ciclo")).toEqual({ level: "bachelor", integrated: false });
    expect(ptLevel("Mestrado Integrado")).toEqual({ level: "bachelor", integrated: true });
    expect(ptLevel("Mestrado 2.º ciclo")).toEqual({ level: "master", integrated: false });
    expect(ptLevel("CTeSP")?.level).toBe("other");
    expect(ptLevel("Preparatórios de Licenciatura 1.º ciclo")).toBeNull();
    expect(ptEnglish("Ciências do Oceano (ensino em inglês)")).toBe(true);
    expect(ptEnglish("Inglês e Alemão")).toBe(false);
  });

  it("программы со студентами, сроком и баллом поступивших; итоги по вузу", () => {
    const completion = ptRecords(sheet(["PercentagemConclusaoTempoEsperado", "DuracaoCurso", "AnoInscritosPrimeiroAnoPrimeiraVez"], [[...uni, "Medicina", "9813", "Mestrado Integrado", "80", "6", "2018/2019"]]));
    const entry = ptRecords(sheet(["PercentilMedio2024", "NotaIngressoMedia2024", "NumeroMatriculadosCNA2024", "PercentilMedio2025", "NotaIngressoMedia2025", "NumeroMatriculadosCNA2025"], [
      [...uni, "Medicina", "9813", "Mestrado Integrado", "0.9", "18.1", "50", "0.92", "18.4", "52"],
      [...uni, "Ciências do Oceano (ensino em inglês)", "A017", "Licenciatura 1.º ciclo", "0.4", "13.1", "10", "", "", ""],
    ]));
    const { recs, year, skipped } = ptPrograms({ nationality: nat, completion, entry, unemployment: [] });
    expect(year).toBe("2024/25");
    expect(skipped.level).toBe(1);
    expect(recs.map((r) => [r.row.external_key, r.row.degree_level])).toEqual([
      ["pt_infocursos:0100-0160-A017", "bachelor"], ["pt_infocursos:0100-0160-9813", "bachelor"], ["pt_infocursos:0100-0160-M100", "master"], ["pt_infocursos:0100-0160-T001", "other"],
    ]);
    expect(recs[0].row.languages).toEqual(["en"]);
    expect(recs[0].row.extra).toMatchObject({ students_enrolled: 40, students_foreign: 10, avg_entry_grade: 13.1, entry_year: 2024 });
    expect(recs[1].row).toMatchObject({ duration_months: 72, academic_year: "2024/25" });
    expect(recs[1].row.extra).toMatchObject({ integrated_master: true, avg_entry_grade: 18.4, entry_year: 2025, cna_enrolled: 52, completion_on_time: 0.8, unit: "Faculdade de Ciências" });
    expect(ptTotals(nat).get("0100")).toEqual({ total: 360, foreign: 20, courses: 3, year: "2024/25" });
  });
});
