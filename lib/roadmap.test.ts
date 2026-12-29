import { describe, expect, it } from "vitest";
import { getProgram } from "../data/programs";
import { buildRoadmap, cycleStartYear, effectiveStatus } from "./roadmap";
import type { Profile } from "./types";

const p: Profile = {
  grade: 11, city: "Ташкент", gpa: 4.5, gpaScale: 5, ielts: null, sat: null, achievementsText: "",
  bestAchievementLevel: "school", activitiesCount: 1, ledSomething: false, targetCountries: ["US", "HU"],
  major: "cs", budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed",
};
const now = new Date("2026-11-24T10:00:00");

describe("buildRoadmap", () => {
  it("сезон подачи считается от класса", () => {
    expect(cycleStartYear(11, now)).toBe(2026);
    expect(cycleStartYear(9, now)).toBe(2028);
  });

  it("есть заявки по каждой цели, включая запасной вариант в Узбекистане", () => {
    const r = buildRoadmap(p, [], now);
    expect(r.some((i) => i.id === "apply-US")).toBe(true);
    expect(r.some((i) => i.id === "apply-HU")).toBe(true);
    expect(r.some((i) => i.id === "apply-UZ")).toBe(true);
  });

  it("любая страна мира: заявка с пометкой «уточни сроки»", () => {
    const r = buildRoadmap({ ...p, targetCountries: ["CA", "MY"] }, [], now);
    const ca = r.find((i) => i.id === "apply-CA")!;
    expect(ca.title).toContain("Канада — уточни сроки");
    expect(ca.estimated).toBe(true);
    expect(r.some((i) => i.id === "docs-MY")).toBe(true);
  });

  it("сроки заявок помечены «ориентировочно», шаги ведут в разделы", () => {
    const r = buildRoadmap(p, [], now);
    expect(r.filter((i) => i.track === "applications").every((i) => i.estimated)).toBe(true);
    expect(r.find((i) => i.id === "sat-mock")?.link).toBe("/mocks");
  });

  it("без SAT-целей нет SAT-шагов; со слабыми активностями есть шаг про ивенты", () => {
    const r = buildRoadmap({ ...p, targetCountries: ["HU"] }, [], now);
    expect(r.some((i) => i.id.startsWith("sat-"))).toBe(false);
    expect(r.some((i) => i.link === "/events")).toBe(true);
  });

  it("расчётные шаги не попадают в прошлое; прошедший набор переносится на следующий", () => {
    const r = buildRoadmap({ ...p, targetCountries: ["KR"] }, [], now);
    expect(r.every((i) => i.due >= "2026-11-01")).toBe(true);
    // Срок, который уже прошёл (Германия, июль), переносится на следующий набор.
    const grad = buildRoadmap({ ...p, grade: 12, targetCountries: ["DE"] }, [], new Date("2027-08-15"));
    expect(grad.find((i) => i.id === "apply-DE")!.title).toContain("следующий набор");
  });

  it("GKS-U — в сентябре после окончания школы (официальное правило цикла)", () => {
    const r = buildRoadmap({ ...p, grade: 11, targetCountries: ["KR"] }, [], new Date("2026-11-15"));
    expect(r.find((i) => i.id === "apply-KR")!.due).toBe("2027-09-01");
  });

  it("путь из Узбекистана: Германия — Studienkolleg/1 курс и без апостиля, США — виза и финпомощь", () => {
    const de = buildRoadmap({ ...p, grade: 11, targetCountries: ["DE"] }, [], new Date("2026-11-15"));
    expect(de.some((i) => i.id === "route-de-path")).toBe(true);
    expect(de.some((i) => i.id === "no-apostille")).toBe(true);
    expect(de.some((i) => i.id === "apostille")).toBe(false);
    expect(de.some((i) => i.id === "visa-de")).toBe(true);
    const student = buildRoadmap({ ...p, grade: 12, targetCountries: ["DE"] }, [], new Date("2026-11-15"));
    expect(student.some((i) => i.id === "route-de-path")).toBe(false);
    const us = buildRoadmap({ ...p, targetCountries: ["US"] }, [], new Date("2026-11-15"));
    expect(us.some((i) => i.id === "apostille")).toBe(true);
    expect(us.some((i) => i.id === "aid-us")).toBe(true);
    expect(us.some((i) => i.id === "visa-us")).toBe(true);
  });

  it("в списке только программы на местном языке — экзамен этого языка вместо IELTS", () => {
    const de = { ...getProgram("asu")!, id: "custom-de", country: "DE", languages: [{ lang: "de" as const }] };
    const r = buildRoadmap({ ...p, targetCountries: ["DE"] }, ["custom-de"], now, [de]);
    expect(r.some((i) => i.id.startsWith("ielts-") || i.id === "writing-mock")).toBe(false);
    const exam = r.find((i) => i.id === "lang-exam-de")!;
    expect(exam.title).toBe("Сдать экзамен по языку: немецкий (Goethe-Zertifikat, TestDaF, DSH) — обычно нужен B2–C1");
    // Сертификат нужного уровня уже есть — шага нет.
    const done = buildRoadmap({ ...p, targetCountries: ["DE"], languages: [{ lang: "de", level: "B2", cert: { test: "dsh", result: "DSH-2" } }] }, ["custom-de"], now, [de]);
    expect(done.some((i) => i.id === "lang-exam-de")).toBe(false);
  });

  it("смешанный список и пустой список — IELTS остаётся; подготовительный год экзамена не требует", () => {
    const de = { ...getProgram("asu")!, id: "custom-de", country: "DE", languages: [{ lang: "de" as const }] };
    const mixed = buildRoadmap(p, ["custom-de", "asu"], now, [de, getProgram("asu")!]);
    expect(mixed.some((i) => i.id === "ielts-exam")).toBe(true);
    expect(mixed.some((i) => i.id === "lang-exam-de")).toBe(true);
    expect(buildRoadmap(p, [], now).some((i) => i.id === "ielts-exam")).toBe(true);
    const mext = buildRoadmap({ ...p, targetCountries: ["JP"] }, ["mext"], now);
    expect(mext.some((i) => i.id === "ielts-exam" || i.id.startsWith("lang-exam-"))).toBe(false);
  });

  it("прошедший невыполненный шаг — просрочен", () => {
    const item = { id: "x", title: "x", track: "tests" as const, due: "2026-09-01", estimated: false, source: "auto" as const };
    expect(effectiveStatus(item, undefined, now)).toBe("overdue");
    expect(effectiveStatus(item, "done", now)).toBe("done");
  });
});

describe("экзамены и документы по официальным данным", () => {
  const now2 = new Date("2026-12-29T10:00:00");
  it("SAT: официальные даты 2027 с регистрацией и бесплатная отправка баллов", () => {
    const r = buildRoadmap({ ...p, grade: 11, targetCountries: ["US"] }, [], now2);
    const sat = r.find((i) => i.id === "sat-exam")!;
    expect(sat.title).toContain("6 марта 2027 (регистрация до 19 февраля)");
    expect(sat.title).toContain("$111");
    expect(r.some((i) => i.id === "sat-scores")).toBe(true);
    expect(r.some((i) => i.id === "commonapp-forms")).toBe(true);
  });
  it("IELTS ниже 6.5 — шаг One Skill Retake; GKS — чек-лист; виза до 18 — согласие родителей", () => {
    const r = buildRoadmap({ ...p, ielts: 6, targetCountries: ["KR", "DE"], birthYear: 2010 }, [], now2);
    expect(r.some((i) => i.id === "ielts-osr")).toBe(true);
    expect(r.some((i) => i.id === "gks-docs")).toBe(true);
    expect(r.some((i) => i.id === "visa-de-minor")).toBe(true);
    const adult = buildRoadmap({ ...p, targetCountries: ["DE"], birthYear: 2000 }, [], now2);
    expect(adult.some((i) => i.id === "visa-de-minor")).toBe(false);
  });
});
