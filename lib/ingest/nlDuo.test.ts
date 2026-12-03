import { describe, expect, it } from "vitest";
import { duoBrinMaps, duoCity, duoInstitution, duoLanguages, duoLevel, duoPrograms, duoStudents, iscedField, monthsOfEcts, type DuoInst } from "./nlDuo";

const today = "2026-12-03";

describe("DUO (Нидерланды)", () => {
  it("вуз из адресов HO: BRIN, город без кода провинции, сайт, wo/hbo", () => {
    const i = duoInstitution({ "SOORT HO": "hbo", INSTELLINGSCODE: "31fr", INSTELLINGSNAAM: "NHL Stenden Hogeschool", PLAATSNAAM: "LEEUWARDEN", INTERNETADRES: "www.nhl.nl" })!;
    expect(i).toEqual({ brin: "31FR", name: "NHL Stenden Hogeschool", city: "Leeuwarden", host: "nhl.nl", track: "hbo" });
    expect(duoCity("'S-GRAVENHAGE")).toBe("'s-Gravenhage");
    expect(duoCity("VELP GLD")).toBe("Velp");
    expect(duoCity("BERGEN OP ZOOM")).toBe("Bergen Op Zoom");
    expect(duoInstitution({ INSTELLINGSCODE: "", INSTELLINGSNAAM: "X" })).toBeNull();
  });

  it("BRIN по связям RIO: только действующие и только коды вузов HO; два разных BRIN — не угадываем", () => {
    const m = duoBrinMaps(
      [
        { ONDERWIJSAANBIEDERID: "112A764", OIE_CODE: "21PD", EINDDATUM: "" },
        { ONDERWIJSAANBIEDERID: "111A119", OIE_CODE: "25DW", EINDDATUM: "" },
        { ONDERWIJSAANBIEDERID: "111A119", OIE_CODE: "NLQF0089", EINDDATUM: "" }, // не вуз HO
        { ONDERWIJSAANBIEDERID: "100A686", OIE_CODE: "21CS", EINDDATUM: "2024-08-01" }, // закрыта
        { ONDERWIJSAANBIEDERID: "200A001", OIE_CODE: "21PD", EINDDATUM: "" },
        { ONDERWIJSAANBIEDERID: "200A001", OIE_CODE: "25DW", EINDDATUM: "" },
      ],
      [
        { ONDERWIJSBESTUURID: "107B449", ONDERWIJSAANBIEDERID: "112A764", EINDDATUM: "" },
        { ONDERWIJSBESTUURID: "107B553", ONDERWIJSAANBIEDERID: "111A119", EINDDATUM: "" },
        { ONDERWIJSBESTUURID: "107B553", ONDERWIJSAANBIEDERID: "112A764", EINDDATUM: "2020-01-01" },
      ],
      new Set(["21PD", "25DW", "21CS"]),
      today,
    );
    expect(m.aanbieder.get("112A764")).toBe("21PD");
    expect(m.aanbieder.get("111A119")).toBe("25DW");
    expect(m.aanbieder.has("100A686")).toBe(false);
    expect(m.aanbieder.has("200A001")).toBe(false);
    expect(m.bestuur.get("107B449")).toBe("21PD");
    expect(m.bestuur.get("107B553")).toBe("25DW");
  });

  it("студенты: последний учебный год, сумма по городам — на программу и на вуз", () => {
    const s = duoStudents([
      { STUDIEJAAR: "2024", INSTELLINGSCODE_ACTUEEL: "21PC", OPLEIDINGSCODE_ACTUEEL: "50700", AANTAL_INGESCHREVENEN: "900" },
      { STUDIEJAAR: "2025", INSTELLINGSCODE_ACTUEEL: "21PC", OPLEIDINGSCODE_ACTUEEL: "50700", AANTAL_INGESCHREVENEN: "51" },
      { STUDIEJAAR: "2025", INSTELLINGSCODE_ACTUEEL: "21PC", OPLEIDINGSCODE_ACTUEEL: "50700", AANTAL_INGESCHREVENEN: "449" },
      { STUDIEJAAR: "2025", INSTELLINGSCODE_ACTUEEL: "21PC", OPLEIDINGSCODE_ACTUEEL: "66461", AANTAL_INGESCHREVENEN: "4" },
      { STUDIEJAAR: "2025", INSTELLINGSCODE_ACTUEEL: "25BE", OPLEIDINGSCODE_ACTUEEL: "34267", AANTAL_INGESCHREVENEN: "" },
    ]);
    expect(s.year).toBe(2025);
    expect(s.byProgram.get("21PC:50700")).toBe(500);
    expect(s.byInst.get("21PC")).toBe(504);
    expect(s.byInst.has("25BE")).toBe(false);
  });

  it("уровни, языки, направления ISCED-F, длительность по ECTS", () => {
    expect(duoLevel("WO-BA")).toBe("bachelor");
    expect(duoLevel("HBO-MA")).toBe("master");
    expect(duoLevel("HBO-AD")).toBe("other");
    expect(duoLevel("WO-PM")).toBeNull();
    expect(duoLevel("HBO-O")).toBeNull();
    expect(duoLanguages("ENG,NLD")).toEqual(["en", "nl"]);
    expect(duoLanguages("DEU")).toEqual(["de"]);
    expect(duoLanguages("")).toEqual([]);
    expect(iscedField("073201")).toBe("Архитектура и строительство");
    expect(iscedField("061301")).toBe("Информатика и IT");
    expect(iscedField("028801")).toBe("Искусство и гуманитарные науки");
    expect(iscedField("")).toBeNull();
    expect(monthsOfEcts(240)).toBe(48);
    expect(monthsOfEcts(90)).toBe(18);
    expect(monthsOfEcts(null)).toBeNull();
  });

  describe("программы", () => {
    const insts = new Map<string, DuoInst>([
      ["21PD", { brin: "21PD", name: "Universiteit Utrecht", city: "Utrecht", host: "uu.nl", track: "wo" }],
      ["27PZ", { brin: "27PZ", name: "Hogeschool Inholland", city: "Rotterdam", host: "inholland.nl", track: "hbo" }],
      ["23KJ", { brin: "23KJ", name: "Hogeschool der Kunsten Den Haag", city: "'s-Gravenhage", host: "koncon.nl", track: "hbo" }],
    ]);
    const brin = { aanbieder: new Map([["112A764", "21PD"], ["110A404", "27PZ"], ["114A499", "23KJ"]]), bestuur: new Map([["107B449", "21PD"], ["101B423", "27PZ"]]) };
    const students = { year: 2025, byProgram: new Map([["21PD:60384", 120], ["27PZ:34116", 800]]), byInst: new Map<string, number>() };
    const ctx = { insts, brin, students, today, providers: new Set(["114A499"]) };
    const base = { ONDERWIJSBESTUURID: "107B449", SOORT: "OPLEIDING", ERKENNER: "NVAO", EINDDATUM: "", AANGEBODEN_OPLEIDING_EINDDATUM: "", LAATSTE_INSTROOMDATUM: "" };
    const uuMaster = {
      ...base, ONDERWIJSAANBIEDERID: "112A764", ONDERWIJSAANBIEDER_NAAM: "Universiteit Utrecht", OPLEIDINGSEENHEIDCODE: "1001O6716", ERKENDEOPLEIDINGSCODE: "60384",
      NAAM_LANG: "Methodology and Statistics (research)", INTERNATIONALE_NAAM: "Methodology and Statistics", NIVEAU: "WO-MA", STUDIELAST: "120", ISCED_RUBRIEK: "031401",
      RUBRIEKOMSCHRIJVING: "sociale wetenschappen", EIGENNAAM: "Methodology, Statistics and Data Science", EIGENNAAM_ENGELS: "Methodology, Statistics and Data Science",
      VORM: "VOLTIJD", VOERTAAL: "ENG", AANGEBODEN_OPLEIDINGCODE: "0c3c8996", AANGEBODEN_OPLEIDING_BEGINDATUM: "2013-09-01", EERSTE_INSTROOMDATUM: "2022-09-01",
      STUDIEKEUZECHECK: "GEEN_STUDIEKEUZE_CHECK", ONDERWIJSLOCATIEPLAATS: "Utrecht", WEBSITE: "https://www.uu.nl/masters/mstat",
    };

    it("предложение вуза: английское название для англоязычной, город, язык, длительность, студенты CROHO", () => {
      const { recs } = duoPrograms([uuMaster], ctx);
      expect(recs).toHaveLength(1);
      const r = recs[0];
      expect(r.instKey).toBe("21PD");
      expect(r.host).toBe("uu.nl");
      expect(r.row).toMatchObject({
        external_key: "nl_duo:0c3c8996", source_id: "nl_duo", country_code: "NL", city: "Utrecht", name: "Methodology, Statistics and Data Science",
        degree_level: "master", field: "Социальные и поведенческие науки", languages: ["en"], duration_months: 24, study_mode: "очная",
        official_url: "https://www.uu.nl/masters/mstat", tuition_min: null, currency: null,
      });
      expect(r.row.extra).toMatchObject({ croho: "60384", brin: "21PD", track: "wo", ects: 120, isced: "031401", offer_registered: true, students: 120, students_year: 2025, accreditation: "NVAO" });
    });

    it("заочные и дуальные, постмагистерские, закрытый набор — не берём", () => {
      const { recs, skipped } = duoPrograms([
        { ...uuMaster, AANGEBODEN_OPLEIDINGCODE: "a", VORM: "DEELTIJD" },
        { ...uuMaster, AANGEBODEN_OPLEIDINGCODE: "b", VORM: "DUAAL" },
        { ...uuMaster, AANGEBODEN_OPLEIDINGCODE: "c", NIVEAU: "WO-PM" },
        { ...uuMaster, AANGEBODEN_OPLEIDINGCODE: "d", LAATSTE_INSTROOMDATUM: "2025-09-01" },
        { ...uuMaster, AANGEBODEN_OPLEIDINGCODE: "e", EINDDATUM: "2026-08-31" },
      ], ctx);
      expect(recs).toHaveLength(0);
      expect(skipped).toMatchObject({ part_time: 2, level: 1, closed: 2 });
    });

    it("программа CROHO без предложения — одной строкой на вуз; если предложение есть — не дублируем; варианты без предложения — нет", () => {
      const bare = { ...base, ONDERWIJSAANBIEDERID: "", ERKENDEOPLEIDINGSCODE: "60384", NAAM_LANG: "Methodology and Statistics (research)", NIVEAU: "WO-MA", STUDIELAST: "120", ISCED_RUBRIEK: "031401" };
      const other = { ...bare, ERKENDEOPLEIDINGSCODE: "50700", NAAM_LANG: "Rechtsgeleerdheid", INTERNATIONALE_NAAM: "Law", NIVEAU: "WO-BA", STUDIELAST: "180", ISCED_RUBRIEK: "042101" };
      const variant = { ...bare, SOORT: "VARIANT", ERKENDEOPLEIDINGSCODE: "", VARIANT_VAN: "50700" };
      const { recs, skipped } = duoPrograms([uuMaster, bare, other, { ...other }, variant], ctx);
      expect(recs.map((r) => r.row.external_key).sort()).toEqual(["nl_duo:0c3c8996", "nl_duo:croho:21PD:50700"]);
      const law = recs.find((r) => r.row.external_key === "nl_duo:croho:21PD:50700")!.row;
      expect(law).toMatchObject({ name: "Rechtsgeleerdheid", city: null, languages: [], study_mode: null, duration_months: 36, field: "Право", degree_level: "bachelor" });
      expect(law.extra).toMatchObject({ offer_registered: false, name_en: "Law" });
      expect(skipped).toMatchObject({ duplicate_of_offer: 1, duplicate: 1, variant_without_offer: 1 });
    });

    it("вариант с предложением: направление берётся у программы CROHO; повтор того же предложения на другой год — одна строка", () => {
      const parent = { ...base, ONDERWIJSBESTUURID: "101B423", ONDERWIJSAANBIEDERID: "", ERKENDEOPLEIDINGSCODE: "34116", NAAM_LANG: "Social Work", NIVEAU: "HBO-BA", STUDIELAST: "240", ISCED_RUBRIEK: "092301", RUBRIEKOMSCHRIJVING: "maatschappelijk werk" };
      const v = {
        ...base, ONDERWIJSBESTUURID: "101B423", ONDERWIJSAANBIEDERID: "110A404", SOORT: "VARIANT", OPLEIDINGSEENHEIDCODE: "1015O8540", VARIANT_VAN: "34116", NAAM_LANG: "B Social Work VT",
        INTERNATIONALE_NAAM: "Social Work", NIVEAU: "HBO-BA", STUDIELAST: "240", EIGENNAAM: "Bachelor Social Work", VORM: "VOLTIJD", VOERTAAL: "NLD",
        AANGEBODEN_OPLEIDINGCODE: "81d30e80", AANGEBODEN_OPLEIDING_BEGINDATUM: "2026-09-01", AANGEBODEN_OPLEIDING_EINDDATUM: "2027-08-31", ONDERWIJSLOCATIEPLAATS: "Amsterdam",
        STUDIEKEUZECHECK: "STUDIEKEUZE_CHECK_VERPLICHT",
      };
      const next = { ...v, AANGEBODEN_OPLEIDINGCODE: "00aa", AANGEBODEN_OPLEIDING_BEGINDATUM: "2027-09-01", AANGEBODEN_OPLEIDING_EINDDATUM: "2028-08-31" };
      const { recs, skipped } = duoPrograms([next, parent, v], ctx);
      expect(recs).toHaveLength(1);
      expect(recs[0].row).toMatchObject({ external_key: "nl_duo:81d30e80", name: "Bachelor Social Work", languages: ["nl"], field: "Социальная работа", city: "Amsterdam", duration_months: 48 });
      expect(recs[0].row.extra).toMatchObject({ croho: "34116", variant_of: "34116", study_choice_check: "обязательна", students: 800, name_en: "Social Work" });
      expect(skipped).toMatchObject({ duplicate: 1, duplicate_of_offer: 1 });
    });

    it("поставщик с отдельным вузом в ROR: ключ вуза — ID поставщика, название — поставщика", () => {
      const kabk = { ...uuMaster, ONDERWIJSAANBIEDERID: "114A499", ONDERWIJSAANBIEDER_NAAM: "Koninklijke Academie van Beeldende Kunsten", AANGEBODEN_OPLEIDINGCODE: "k1", NIVEAU: "HBO-BA", STUDIELAST: "240", ERKENDEOPLEIDINGSCODE: "39110" };
      const { recs } = duoPrograms([kabk], ctx);
      expect(recs[0].instKey).toBe("114A499");
      expect(recs[0].host).toBeNull();
      expect(recs[0].row.institution_name).toBe("Koninklijke Academie van Beeldende Kunsten");
      expect(recs[0].row.extra).toMatchObject({ brin: "23KJ", provider: "114A499" });
    });
  });
});
