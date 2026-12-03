import { describe, expect, it } from "vitest";
import { factProblems } from "./factDraft";
import { attainmentFacts, attainmentUrl } from "./oecdEag";

const r = (area: string, year: string, v: string, over: Record<string, string> = {}) => ({
  REF_AREA: area, SEX: "_T", AGE: "Y25T64", ATTAINMENT_LEV: "ISCED11A_5T8", STATISTICAL_OPERATION: "OBS", UNIT_MEASURE: "PT_POP_SEX_AGE",
  TIME_PERIOD: year, OBS_VALUE: v, OBS_STATUS: "A", CONF_STATUS: "", ...over,
});

describe("OECD Education at a Glance", () => {
  it("ключ запроса: 17 измерений", () => {
    const key = attainmentUrl(2018).split("/").at(-1)!.split("?")[0];
    expect(key.split(".")).toHaveLength(17);
    expect(key).toContain("Y25T64.ISCED11A_5T8");
  });

  it("последний год по стране, доля 0..1, агрегаты и чужие разрезы пропускаются", () => {
    const facts = attainmentFacts([
      r("DEU", "2024", "34.9"), r("DEU", "2025", "35.4935176906446"),
      r("JPN", "2025", "57.925", { OBS_STATUS: "W" }),
      r("OECD", "2025", "42.6"), r("EU25", "2025", "39.2"),
      r("FRA", "2025", "44.8", { AGE: "Y25T34" }), r("FRA", "2025", "41", { SEX: "F" }),
      r("ITA", "2025", ""), r("KOR", "2025", "58", { CONF_STATUS: "C" }),
    ]);
    expect(facts.map((f) => [f.country, f.fact.value, f.fact.as_of])).toEqual([["DE", 0.355, "2025"], ["JP", 0.579, "2025"]]);
    expect(facts[1].fact.note).toMatch(/включает данные другой категории/);
    for (const f of facts) {
      expect(f.fact.field).toBe("tertiary_attainment");
      expect(f.fact.verification_status).toBeUndefined();
      expect(factProblems(f.fact)).toEqual([]);
    }
  });
});
