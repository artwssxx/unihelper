import { describe, expect, it } from "vitest";
import { cefrOf, englishLevel, ieltsFromDet, ieltsFromToefl, toeflNewScale } from "./englishTests";

describe("TOEFL: старая шкала → новая (ETS)", () => {
  it.each([[120, 6], [114, 6], [110, 5.5], [100, 5], [90, 4.5], [80, 4], [70, 3.5], [50, 3]] as const)("%d → %d", (old, n) => expect(toeflNewScale(old)).toBe(n));
  it("новая шкала остаётся, мусор — null", () => {
    expect(toeflNewScale(4.5)).toBe(4.5);
    expect(toeflNewScale(4.3)).toBe(4.5);
    expect(toeflNewScale(20)).toBeNull();
    expect(toeflNewScale(40)).toBeNull();
  });
  it("рекомендации ETS вузам: 100 → 5, 90 → 4,5, 80 → 4, 70 → 3,5", () => {
    expect([100, 90, 80, 70].map(toeflNewScale)).toEqual([5, 4.5, 4, 3.5]);
  });
});

describe("эквиваленты IELTS", () => {
  it("TOEFL по таблице ETS", () => {
    expect(ieltsFromToefl(5)).toBe(7);
    expect(ieltsFromToefl(4.5)).toBe(6.5);
    expect(ieltsFromToefl(4)).toBe(6);
    expect(ieltsFromToefl(3)).toBe(5);
  });
  it("Duolingo по таблице Duolingo", () => {
    expect(ieltsFromDet(120)).toBe(6.5);
    expect(ieltsFromDet(110)).toBe(6);
    expect(ieltsFromDet(95)).toBe(5.5);
    expect(ieltsFromDet(55)).toBeNull();
  });
});

describe("englishLevel", () => {
  it("официальный IELTS важнее эквивалентов", () => {
    expect(englishLevel({ ielts: 6, toefl: 5 })!.via).toBe("ielts");
  });
  it("без IELTS — лучший эквивалент с подписью источника", () => {
    const l = englishLevel({ toefl: 95, det: 110 })!;
    expect(l).toMatchObject({ ielts: 7, via: "toefl" });
    expect(l.label).toBe("TOEFL 5 ≈ IELTS 7 по таблице ETS");
    expect(englishLevel({ det: 125 })!.label).toBe("Duolingo 125 ≈ IELTS 6,5 по таблице Duolingo");
    expect(englishLevel({})).toBeNull();
  });
  it("CEFR", () => {
    expect(cefrOf("ielts", 6)).toBe("B2");
    expect(cefrOf("ielts", 7.5)).toBe("C1");
    expect(cefrOf("toefl", 5)).toBe("C1");
    expect(cefrOf("det", 120)).toBe("B2");
  });
});

describe("подбор и сила профиля с TOEFL/Duolingo", async () => {
  const { admissionFit } = await import("./scoring/fit");
  const { scoreProfile } = await import("./scoring/strength");
  const { getProgram } = await import("@/data/programs");
  const base = { grade: 12, city: "Ташкент", gpa: 4.8, gpaScale: 5 as const, ielts: null, sat: 1450, achievementsText: "", bestAchievementLevel: "national" as const, activitiesCount: 4, ledSomething: true, targetCountries: ["US"], major: "cs" as const, budgetUsd: 5000, essays: "not_assessed" as const, recommendations: "not_assessed" as const };
  it("TOEFL 100 (= 5 по ETS ≈ IELTS 7) проходит порог IELTS 6.5 с пометкой «уточнить»", () => {
    const prog = { ...getProgram("asu")!, requirements: { ...getProgram("asu")!.requirements, minIelts: 6.5 } };
    const r = admissionFit({ ...base, toefl: 100 }, prog);
    expect(r.label).not.toBe("not_eligible");
    expect(r.reasons.join(" ")).toContain("TOEFL 5 ≈ IELTS 7 по таблице ETS");
    expect(r.unknown).toContain("принимает ли вуз TOEFL");
  });
  it("Duolingo ниже порога — не проходит, с понятной причиной", () => {
    const prog = { ...getProgram("asu")!, requirements: { ...getProgram("asu")!.requirements, minIelts: 6.5 } };
    const r = admissionFit({ ...base, det: 95 }, prog);
    expect(r.label).toBe("not_eligible");
    expect(r.reasons[0]).toContain("Duolingo 95 ≈ IELTS 5,5");
  });
  it("сила профиля учитывает TOEFL", () => {
    const s = scoreProfile({ ...base, sat: null, toefl: 5 });
    expect(s.axes.find((a) => a.axis === "tests")!.note).toContain("TOEFL 5");
  });
});
