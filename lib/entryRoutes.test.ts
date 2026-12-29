import { describe, expect, it } from "vitest";
import { getProgram } from "@/data/programs";
import type { Profile, Program } from "./types";
import { admissionFit } from "./scoring/fit";
import { entryRoute, ROUTE_COUNTRIES, routeCap, routeLines, uniYearsAtEntry } from "./entryRoutes";

const base: Profile = {
  grade: 11, city: "Ташкент", gpa: 4.9, gpaScale: 5, ielts: 7.5, sat: 1500,
  achievementsText: "Республиканская олимпиада по информатике", bestAchievementLevel: "national", activitiesCount: 5, ledSomething: true,
  targetCountries: ["DE"], major: "cs", budgetUsd: 20000, essays: "strong", recommendations: "strong",
};
const prog = (over: Partial<Program>): Program => ({ ...getProgram("asu")!, ...over });

describe("entryRoutes", () => {
  it("у каждой страны есть официальный https-источник и понятная строка", () => {
    for (const c of ROUTE_COUNTRIES) {
      const r = entryRoute(c)!;
      expect(r.sources.length, c).toBeGreaterThan(0);
      expect(r.sources.every((u) => u.startsWith("https://")), c).toBe(true);
      expect(r.summary.length, c).toBeGreaterThan(40);
      if (r.cap) expect(r.capReason, c).toBeTruthy();
    }
  });
  it("курс вуза к началу учёбы: 11 класс — 0, 1 курс — 1", () => {
    expect(uniYearsAtEntry(10)).toBe(0);
    expect(uniYearsAtEntry(11)).toBe(0);
    expect(uniYearsAtEntry(12)).toBe(1);
    expect(uniYearsAtEntry(13)).toBe(2);
  });
  it("Германия: школьнику — потолок «Амбициозно», студенту 1 курса — без потолка", () => {
    expect(routeCap("DE", 11)?.cap).toBe("ambitious");
    expect(routeCap("DE", 12)).toBeNull();
  });
  it("Норвегия без года вуза — не соответствует", () => {
    expect(routeCap("NO", 11)?.cap).toBe("not_eligible");
    expect(routeCap("NO", 12)).toBeNull();
  });
  it("США, Канада, Корея — без потолка", () => {
    for (const c of ["US", "CA", "KR", "TR", "HU"]) expect(routeCap(c, 11), c).toBeNull();
  });
  it("строки для Юни — по странам ученика, без повторов", () => {
    const l = routeLines(["DE", "de", "XX"]);
    expect(l).toHaveLength(1);
    expect(l[0]).toContain("Studienkolleg");
    expect(l[0]).toContain("(источники: https://anabin2.kmk.org/");
  });
});

describe("Admission Fit с путём поступления", () => {
  it("сильный школьник в немецкий вуз — не выше «Амбициозно», с причиной", () => {
    const r = admissionFit(base, prog({ country: "DE", isLocal: false, isFullGrant: false }));
    expect(["ambitious", "not_eligible"]).toContain(r.label);
    if (r.label === "ambitious") expect(r.reasons.join(" ")).toMatch(/Studienkolleg/);
  });
  it("тот же профиль на 1 курсе — правило не срабатывает", () => {
    const r = admissionFit({ ...base, grade: 12 }, prog({ country: "DE", isLocal: false, isFullGrant: false }));
    expect(r.reasons.join(" ")).not.toMatch(/Studienkolleg/);
  });
  it("Норвегия после школы — не соответствует", () => {
    const r = admissionFit(base, prog({ country: "NO", isLocal: false }));
    expect(r.label).toBe("not_eligible");
    expect(r.reasons[0]).toMatch(/1 год университета/);
  });
  it("вуз Узбекистана: IELTS 5.5+ — максимальный балл по языку", () => {
    const r = admissionFit({ ...base, ielts: 6 }, prog({ country: "UZ", isLocal: true }));
    expect(r.reasons.join(" ")).toMatch(/максимальный балл по иностранному языку/);
  });
});

describe("документ и курсы из анкеты", () => {
  it("законченные курсы из анкеты важнее класса", () => {
    expect(uniYearsAtEntry({ grade: 12, uniYearsDone: 2 })).toBe(2);
    expect(routeCap("DE", { grade: 11, uniYearsDone: 1 })).toBeNull();
  });
  it("Германия, диплом колледжа: 0 курсов — нельзя, 1 — Studienkolleg по профилю, 2 — без ограничений", () => {
    expect(routeCap("DE", { grade: 11, schoolDoc: "college" })?.cap).toBe("not_eligible");
    expect(routeCap("DE", { grade: 12, schoolDoc: "college" })?.cap).toBe("ambitious");
    expect(routeCap("DE", { grade: 13, schoolDoc: "college" })).toBeNull();
  });
  it("лицей в Германии — как аттестат; колледж в Швеции — без ограничений", () => {
    expect(routeCap("DE", { grade: 11, schoolDoc: "lyceum" })?.cap).toBe("ambitious");
    expect(routeCap("SE", { grade: 11, schoolDoc: "college" })).toBeNull();
  });
});
