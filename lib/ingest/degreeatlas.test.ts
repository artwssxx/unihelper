import { describe, expect, it } from "vitest";
import { daItems, daProgram, daSources, openLicence, ukLevel } from "./degreeatlas";

describe("DegreeAtlas", () => {
  it("открытые лицензии: CC BY / CC0 / OGL / общественное достояние — да; NC, ND, SA, «все права защищены», неизвестная — нет", () => {
    expect(openLicence("Creative Commons Attribution 4.0 International")).toBe(true);
    expect(openLicence("CC BY 4.0")).toBe(true);
    expect(openLicence("CC0 1.0 Universal")).toBe(true);
    expect(openLicence("Open Government Licence v3.0")).toBe(true);
    expect(openLicence("U.S. Government public domain")).toBe(true);
    expect(openLicence("Licence Ouverte / Open Licence v2.0 (Etalab)")).toBe(true);
    expect(openLicence("CC BY-NC 4.0")).toBe(false);
    expect(openLicence("Creative Commons Attribution-NonCommercial 4.0")).toBe(false);
    expect(openLicence("CC BY-SA 4.0")).toBe(false);
    expect(openLicence("CC BY-ND 4.0")).toBe(false);
    expect(openLicence("All rights reserved")).toBe(false);
    expect(openLicence("opendata.swiss terms of use")).toBe(false);
    expect(openLicence(null)).toBe(false);
  });

  it("блок sources: объект или массив, лицензия строкой или объектом", () => {
    const a = daSources({ sources: { "uk-discover-uni-kis": { dataset: "Discover Uni dataset", publisher: "HESA", licence: "CC BY 4.0", licence_url: "https://creativecommons.org/licenses/by/4.0/", attribution: "Contains data from the Discover Uni dataset. Source: HESA", year: "2026-27" } } });
    expect(a.get("uk-discover-uni-kis")).toMatchObject({ publisher: "HESA", licence: "CC BY 4.0", year: "2026-27" });
    const b = daSources({ sources: [{ id: "au-cricos-register", license: { name: "CC BY 2.5 AU", url: "https://creativecommons.org/licenses/by/2.5/au/" } }] });
    expect(b.get("au-cricos-register")).toMatchObject({ licence: "CC BY 2.5 AU", licence_url: "https://creativecommons.org/licenses/by/2.5/au/" });
    expect(daSources({}).size).toBe(0);
  });

  it("элементы списка программ: id из поля или из адреса страницы, набор строкой или объектом", () => {
    const items = daItems({
      count: 3,
      items: [
        { id: "a10010007774", title: "Computer Science", qualification: "BSc (Hons)", source: "uk-discover-uni-kis", year: "2026-27", page: "/courses/a10010007774/" },
        { title: "Law", credential: "LLB (Hons)", dataset: { id: "uk-discover-uni-kis" }, url: "https://degreeatlas.org/courses/b200/" },
        { title: "без id" },
      ],
    });
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: "a10010007774", qualification: "BSc (Hons)", source: "uk-discover-uni-kis" });
    expect(items[1]).toMatchObject({ id: "b200", qualification: "LLB (Hons)", source: "uk-discover-uni-kis" });
    expect(daItems({ programs: [] })).toEqual([]);
    expect(daItems(null)).toEqual([]);
  });

  it("уровень по квалификации Discover Uni", () => {
    expect(ukLevel("BSc (Hons)")).toEqual({ level: "bachelor", integrated: false });
    expect(ukLevel("LLB (Hons)")?.level).toBe("bachelor");
    expect(ukLevel("MBChB")?.level).toBe("bachelor");
    expect(ukLevel("MA (Hons)")?.level).toBe("bachelor");
    expect(ukLevel("MEng (Hons)")).toEqual({ level: "bachelor", integrated: true });
    expect(ukLevel("MPharm")).toEqual({ level: "bachelor", integrated: true });
    expect(ukLevel("Foundation Degree in Science (FdSc)")?.level).toBe("other");
    expect(ukLevel("HND")?.level).toBe("other");
    expect(ukLevel("CertHE")?.level).toBe("other");
    expect(ukLevel("")).toBeNull();
    expect(ukLevel("PhD")).toBeNull();
  });

  it("программа: только Discover Uni с открытой лицензией; CRICOS/Scorecard и неизвестные лицензии — пропуск", () => {
    const sources = daSources({ sources: { "uk-discover-uni-kis": { licence: "Creative Commons Attribution 4.0 International", attribution: "Contains data from the Discover Uni dataset. Source: HESA" }, "au-cricos-register": { licence: "CC BY 2.5 AU" }, "uk-closed": { licence: "All rights reserved" } } });
    const inst = { ror: "052gg0110", name: "University of Oxford" };
    const ok = daProgram({ id: "a1", title: "Computer  Science", qualification: "BA (Hons)", source: "uk-discover-uni-kis", year: "2026-27", page: "/courses/a1/" }, inst, sources);
    expect("rec" in ok && ok.rec.instKey).toBe("da.ror.052gg0110");
    expect("rec" in ok && ok.rec.row).toMatchObject({
      external_key: "degreeatlas:a1", source_id: "degreeatlas", country_code: "GB", name: "Computer Science", degree_level: "bachelor", languages: ["en"], tuition_min: null,
      extra: { dataset: "uk-discover-uni-kis", license: "Creative Commons Attribution 4.0 International", page: "https://degreeatlas.org/courses/a1/" },
    });
    expect(daProgram({ id: "c1", title: "Nursing", qualification: "Bachelor Degree", source: "au-cricos-register", year: null, page: null }, inst, sources)).toEqual({ skip: "dataset" });
    const closed = new Map(sources);
    closed.set("uk-discover-uni-kis", { ...sources.get("uk-discover-uni-kis")!, licence: null });
    expect(daProgram({ id: "a2", title: "Law", qualification: "LLB", source: "uk-discover-uni-kis", year: null, page: null }, inst, closed)).toEqual({ skip: "licence" });
    expect(daProgram({ id: "a3", title: "Research", qualification: "PhD", source: "uk-discover-uni-kis", year: null, page: null }, inst, sources)).toEqual({ skip: "level" });
  });
});
