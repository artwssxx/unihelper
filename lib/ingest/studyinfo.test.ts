import { describe, expect, it } from "vitest";
import { nameOf, siInstitution, siLangs, siPrograms, siStart, siTuition } from "./studyinfo";

const oppilaitos = {
  oid: "1.2.246.562.10.1",
  nimi: { fi: "Tampereen yliopisto", sv: "Tammerfors universitet", en: "Tampere University" },
  kotipaikka: { nimi: { fi: "Tampere" } },
  oppilaitos: { metadata: { wwwSivu: { url: { en: "https://www.tuni.fi/en/tau" } } } },
};

const toteutus = (over: Record<string, unknown> = {}, opetus: Record<string, unknown> = {}) => ({
  oid: "1.2.246.562.17.1",
  tila: "julkaistu",
  oppilaitokset: ["1.2.246.562.10.1"],
  nimi: { en: "Computing, Master of Science (2 yrs), autumn 2027" },
  tarjoajat: [{ paikkakunta: { nimi: { fi: "Tampere" } } }],
  metadata: {
    opetus: {
      opetuskieli: [{ koodiUri: "oppilaitoksenopetuskieli_4#2" }],
      opetustapa: [{ koodiUri: "opetuspaikkakk_1#1" }],
      maksut: [{ maksullisuustyyppi: "lukuvuosimaksu", maksunMaara: 12000 }],
      koulutuksenAlkamiskausi: { koulutuksenAlkamisvuosi: "2027", koulutuksenAlkamiskausi: { koodiUri: "kausi_s#1" } },
      suunniteltuKestoVuodet: 2,
      suunniteltuKestoKuukaudet: 0,
      onkoApuraha: true,
      apuraha: { min: 0, max: 50, yksikko: "prosentti" },
      ...opetus,
    },
  },
  ...over,
});

const koulutus = (toteutukset: unknown[]) => ({
  oid: "1.2.246.562.13.1",
  tila: "julkaistu",
  nimi: { en: "Computing, Master of Science (2 yrs)", fi: "Tietojenkäsittely" },
  metadata: { opintojenLaajuusNumero: 120, koulutusala: [{ koodiUri: "kansallinenkoulutusluokitus2016koulutusalataso2_061#1" }], tutkintonimike: [{ nimi: { en: "Master of Science" } }] },
  toteutukset,
});

describe("Opintopolku: справочники", () => {
  it("название: английское, иначе финское", () => {
    expect(nameOf({ fi: "Helsingin yliopisto", en: "University of Helsinki" })).toBe("University of Helsinki");
    expect(nameOf({ fi: "Helsingin yliopisto" })).toBe("Helsingin yliopisto");
  });
  it("языки обучения: 3 — финский и шведский", () => {
    expect(siLangs([{ koodiUri: "oppilaitoksenopetuskieli_4#2" }, { koodiUri: "oppilaitoksenopetuskieli_3#1" }])).toEqual(["en", "fi", "sv"]);
  });
  it("плата для не-ЕС — только lukuvuosimaksu", () => {
    expect(siTuition({ maksut: [{ maksullisuustyyppi: "lukuvuosimaksu", maksunMaara: 10000 }] })).toBe(10000);
    expect(siTuition({ maksut: [{ maksullisuustyyppi: "maksullinen", maksunMaara: 500 }] })).toBeNull();
  });
  it("весенний набор относится к учебному году, начавшемуся осенью", () => {
    expect(siStart({ koulutuksenAlkamiskausi: { koulutuksenAlkamisvuosi: "2027", koulutuksenAlkamiskausi: { koodiUri: "kausi_s#1" } } }).academicYear).toBe("2027/28");
    expect(siStart({ koulutuksenAlkamiskausi: { koulutuksenAlkamisvuosi: "2027", koulutuksenAlkamiskausi: { koodiUri: "kausi_k#1" } } }).academicYear).toBe("2026/27");
    expect(siStart({}).academicYear).toBeNull();
  });
});

describe("Opintopolku: программа → строки", () => {
  const insts = new Map([[oppilaitos.oid, siInstitution(oppilaitos)!]]);
  it("вуз: сайт и названия на других языках", () => {
    expect(insts.get(oppilaitos.oid)).toMatchObject({ name: "Tampere University", host: "tuni.fi", city: "Tampere", names: ["Tampereen yliopisto", "Tammerfors universitet"] });
  });
  it("одна строка на вуз по самой поздней реализации на английском", () => {
    const old = toteutus({ oid: "1.2.246.562.17.0" }, { koulutuksenAlkamiskausi: { koulutuksenAlkamisvuosi: "2026", koulutuksenAlkamiskausi: { koodiUri: "kausi_s#1" } } });
    const fi = toteutus({ oid: "1.2.246.562.17.9" }, { opetuskieli: [{ koodiUri: "oppilaitoksenopetuskieli_1#1" }], koulutuksenAlkamiskausi: { koulutuksenAlkamisvuosi: "2028" } });
    const rows = siPrograms(koulutus([old, toteutus(), fi]), "maisteri", insts);
    expect(rows).toHaveLength(1);
    expect(rows[0].row).toMatchObject({
      external_key: "studyinfo:1.2.246.562.13.1:1.2.246.562.10.1",
      degree_level: "master",
      name: "Computing, Master of Science (2 yrs)",
      languages: ["en"],
      duration_months: 24,
      study_mode: "очно",
      field: "Информатика и IT",
      tuition_min: 12000,
      currency: "EUR",
      academic_year: "2027/28",
      official_url: "https://opintopolku.fi/konfo/en/toteutus/1.2.246.562.17.1",
    });
    expect(rows[0].row.extra).toMatchObject({ scholarship_percent: { min: 0, max: 50 }, ects: 120 });
  });
  it("бакалавриат с магистратурой — bachelor с пометкой; неизвестный вуз и черновики не берём", () => {
    expect(siPrograms(koulutus([toteutus()]), "kandi-ja-maisteri", insts)[0].row).toMatchObject({ degree_level: "bachelor", extra: { combined_master: true } });
    expect(siPrograms(koulutus([toteutus({ oppilaitokset: ["x"] })]), "maisteri", insts)).toEqual([]);
    expect(siPrograms(koulutus([toteutus({ tila: "tallennettu" })]), "maisteri", insts)).toEqual([]);
  });
});
