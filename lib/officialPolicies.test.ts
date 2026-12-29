import { describe, expect, it } from "vitest";
import { getProgram } from "@/data/programs";
import type { Profile, Program } from "./types";
import { admissionFit, fundingFit } from "./scoring/fit";
import { ageVerdict, elYurtNote, usPolicy } from "./officialPolicies";
import { visaCosts, visaFeesUsd } from "./visaCosts";

const base: Profile = {
  grade: 11, city: "Ташкент", gpa: 4.9, gpaScale: 5, ielts: 7, sat: null, achievementsText: "", bestAchievementLevel: "national",
  activitiesCount: 4, ledSomething: true, targetCountries: ["US"], major: "cs", budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed",
};
const prog = (o: Partial<Program>): Program => ({ ...getProgram("asu")!, ...o });

describe("вузы США: официальные правила", () => {
  it("узнаёт вуз по разным написаниям", () => {
    expect(usPolicy("Massachusetts Institute of Technology", "US")?.aid?.policy).toBe("need-blind");
    expect(usPolicy("MIT", "US")?.tests?.required).toBe(true);
    expect(usPolicy("Stanford University", "US")?.aid?.policy).toBe("need-aware");
    expect(usPolicy("Princeton University", "US")?.tests?.required).toBe(false);
    expect(usPolicy("Harvard University", "GB")).toBeNull();
    expect(usPolicy("Arizona State University", "US")).toBeNull();
  });
  it("SAT обязателен по официальной политике, даже если в карточке нет", () => {
    const r = admissionFit(base, prog({ university: "Yale University", requirements: { minIelts: null, minGpa100: null, satRequired: false } }));
    expect(r.label).toBe("not_eligible");
    expect(r.reasons[0]).toMatch(/SAT или ACT обязательны/);
  });
  it("Princeton 2027: SAT по желанию, даже если карточка говорит «обязателен»", () => {
    const r = admissionFit(base, prog({ university: "Princeton University", requirements: { minIelts: null, minGpa100: null, satRequired: true } }));
    expect(r.label).not.toBe("not_eligible");
    expect(r.reasons.join(" ")).toMatch(/test-optional/);
  });
  it("Stanford need-aware → финансирование «Низкое» с источником; Yale need-blind — объяснение", () => {
    const funding = { type: "full" as const, basis: "need" as const, needBlindIntl: null, availableToUz: true, note: "need-based aid" };
    const st = fundingFit({ ...base, sat: 1500 }, prog({ university: "Stanford University", funding }), "ambitious");
    expect(st.label).toBe("low");
    expect(st.reasons.join(" ")).toContain("admission.stanford.edu");
    const y = fundingFit({ ...base, sat: 1500 }, prog({ university: "Yale University", funding }), "realistic");
    expect(y.reasons.join(" ")).toMatch(/need-blind для иностранцев/);
  });
});

describe("возраст для грантов", () => {
  it("Stipendium Hungaricum: 18 лет к 31 августа года набора", () => {
    expect(ageVerdict("Stipendium Hungaricum", 2008, 2027)?.result).toBe("ok");
    expect(ageVerdict("Stipendium Hungaricum", 2009, 2027)?.result).toBe("check");
    expect(ageVerdict("Stipendium Hungaricum", 2010, 2027)?.result).toBe("no");
    expect(ageVerdict("Stipendium Hungaricum", null, 2027)?.result).toBe("unknown");
  });
  it("Türkiye Bursları — до 21 года; GKS — до 25", () => {
    expect(ageVerdict("Türkiye Bursları", 2009, 2027)?.result).toBe("ok");
    expect(ageVerdict("Türkiye Bursları", 2005, 2027)?.result).toBe("no");
    expect(ageVerdict("грант правительства Кореи GKS", 2001, 2027)?.result).toBe("no");
    expect(ageVerdict("обычная программа", 2001, 2027)).toBeNull();
  });
  it("грант-программа не по возрасту — не соответствует", () => {
    const sh = getProgram("sh-elte")!;
    const r = admissionFit({ ...base, birthYear: 2011, targetCountries: ["HU"] }, sh);
    expect(r.label).toBe("not_eligible");
    expect(r.reasons.join(" ")).toMatch(/Stipendium Hungaricum/);
  });
});

describe("визовые расходы и «Эл-юрт умиди»", () => {
  it("UK: виза и медицинский сбор — сборы, подтверждение средств — отдельно", () => {
    expect(visaCosts("GB").filter((v) => v.kind === "fee")).toHaveLength(2);
    expect(visaFeesUsd("GB")).toBeGreaterThan(1500);
    expect(visaFeesUsd("DE")).toBe(0);
    expect(visaCosts("DE")[0].amount).toContain("11 904");
  });
  it("бюджет, которого хватает на учёбу, но не на визовые сборы, — не «Семья может оплатить»", () => {
    const p = prog({ country: "GB", university: "Some UK University", tuitionUsd: 10000, livingUsd: 10000, costMeta: { tuition: "official", living: "official", tuitionSource: "x" }, funding: { type: "none", basis: "merit", needBlindIntl: null, availableToUz: true, note: "" } });
    expect(fundingFit({ ...base, budgetUsd: 20500 }, p, "realistic").label).not.toBe("self_funded");
    expect(fundingFit({ ...base, budgetUsd: 23000 }, p, "realistic").label).toBe("self_funded");
  });
  it("«Эл-юрт умиди»: с обязательством отработки; старше 30 — нет", () => {
    expect(elYurtNote({ ielts: 6.5, intakeYear: 2027, fullExternalGrant: false })).toMatch(/5 лет работы в Узбекистане/);
    expect(elYurtNote({ ielts: 6.5, birthYear: 1990, intakeYear: 2027, fullExternalGrant: false })).toBeNull();
    expect(elYurtNote({ ielts: 6.5, intakeYear: 2027, fullExternalGrant: true })).toBeNull();
  });
});
