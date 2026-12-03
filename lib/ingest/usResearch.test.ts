import { describe, expect, it } from "vitest";
import { factProblems } from "./factDraft";
import { odsCollege, oiCollege, oiColleges, opeid8 } from "./usResearch";

const URL = "https://opportunityinsights.org/data/";
const oi = (lab: string, v: string, id = "1434", name = "American University") => ({ super_opeid: id, name, par_income_lab: lab, rel_att_cond_app: v });

describe("Opportunity Insights", () => {
  it("OPEID кластера → 8 цифр, как в College Scorecard", () => {
    expect(opeid8("1434")).toBe("00143400");
    expect(opeid8("002155")).toBe("00215500");
    expect(opeid8("-1")).toBeNull();
    expect(opeid8("1234567")).toBeNull();
  });

  it("отношение топ-1% к 70–80-му перцентилю прямо из таблицы", () => {
    const up = oiCollege([oi("0-20", "1.0"), oi("70-80", ".5"), oi("Top 1", "1.07")], URL)!;
    expect(up.ratio).toBeCloseTo(2.14, 2);
    expect(up.fact.value).toMatch(/в 2,1 раза чаще/);
    expect(up.opeid8).toBe("00143400");
    const down = oiCollege([oi("70-80", "1.2922717"), oi("Top 1", ".91988999")], URL)!;
    expect(down.fact.value).toMatch(/в 1,4 раза реже/);
    const same = oiCollege([oi("70-80", "1"), oi("Top 1", "1.05")], URL)!;
    expect(same.fact.value).toMatch(/примерно так же часто/);
    const five = oiCollege([oi("70-80", ".2"), oi("Top 1", "1")], URL)!;
    expect(five.fact.value).toMatch(/в 5 раз чаще/);
    for (const c of [up, down, same, five]) {
      expect(c.fact).toMatchObject({ field: "admission_by_income", verification_status: "unverified", as_of: "2011–2015" });
      expect(c.fact.note).toMatch(/не шанс поступления/);
      expect(String(c.fact.value)).not.toMatch(/%\s*шанс|вероятност/);
      expect(factProblems(c.fact)).toEqual([]);
    }
  });

  it("нет группы или пустое значение — факта нет; группировка по вузам", () => {
    expect(oiCollege([oi("Top 1", "1.2")], URL)).toBeNull();
    expect(oiCollege([oi("70-80", ""), oi("Top 1", "1.2")], URL)).toBeNull();
    const all = oiColleges([oi("70-80", "1"), oi("Top 1", "2"), oi("70-80", "1", "2155", "Brown University"), oi("Top 1", "3", "2155", "Brown University")], URL);
    expect(all.map((c) => [c.name, Math.round(c.ratio)])).toEqual([["American University", 2], ["Brown University", 3]]);
  });
});

describe("OpenDataSet", () => {
  const SRC = "https://github.com/EmmettCatanese/OpenDataSet";
  it("численность, иностранцы бакалавриата, сбор и соотношение; рейтинг не берём", () => {
    const c = odsCollege({
      College: "Amherst College", State: "Massachusetts", "Undergraduate enrollment": "1910", "Graduate enrollment": "0", "U.S. Nonresident total": "236",
      "App Fee": "0", "Student-to-faculty ratio": "7", "US News Ranking": "LAC 2", "Intl Applicants": "5664",
    }, SRC)!;
    const by = Object.fromEntries(c.facts.map((f) => [f.field, f]));
    expect(by.students_undergrad.value).toBe(1910);
    expect(by.students_total.value).toBe(1910);
    expect(by.students_intl.value).toBe(236);
    expect(by.intl_share.value).toBeCloseTo(0.1236, 4);
    expect(by.application_fee).toMatchObject({ value: 0, unit: "USD" });
    expect(by.students_per_staff.value).toBe(7);
    for (const f of c.facts) {
      expect(f).toMatchObject({ verification_status: "unverified", as_of: "2023-24", source_url: SRC });
      expect(factProblems(f)).toEqual([]);
    }
    expect(JSON.stringify(c)).not.toMatch(/LAC 2|US News/);
  });

  it("пустые ячейки не превращаются в нули", () => {
    const c = odsCollege({ College: "X", "Undergraduate enrollment": "", "App Fee": "", "Student-to-faculty ratio": "" }, SRC)!;
    expect(c.facts).toEqual([]);
  });
});
