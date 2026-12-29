import { describe, expect, it } from "vitest";
import { uniFactsLine, uniMentions } from "./uniMentions";
import type { UniFacts } from "./uniFacts";

describe("uniMentions", () => {
  it("находит полные названия на английском внутри русского текста", () => {
    expect(uniMentions("Какой SAT нужен в Purdue University и в University of Toronto?")).toEqual(["Purdue University", "University of Toronto"]);
  });
  it("сокращения раскрываются", () => {
    expect(uniMentions("Хочу в MIT или KAIST")).toEqual(["Massachusetts Institute of Technology", "Korea Advanced Institute of Science and Technology"]);
    expect(uniMentions("Kaist uchun grant bormi?")).toEqual(["Korea Advanced Institute of Science and Technology"]);
  });
  it("строчное «mit» внутри слова или фразы — не вуз", () => {
    expect(uniMentions("submit the form, mit Freunden")).toEqual([]);
  });
  it("не берёт начало предложения и обычные слова", () => {
    expect(uniMentions("What is the best College for me?")).toEqual([]);
    expect(uniMentions("Сколько стоит учёба в Германии?")).toEqual([]);
  });
  it("Technische Universität и Università", () => {
    expect(uniMentions("Technische Universität München или Politecnico di Milano")).toEqual(["Technische Universität München", "Politecnico di Milano"]);
  });
});

describe("uniFactsLine", () => {
  const base: UniFacts = { instId: "x", programs: null, keyFacts: null, altName: null, city: "West Lafayette", founded: 1869, acronym: null, us: null, ai: null } as UniFacts;
  it("цифры College Scorecard с подписью источника", () => {
    const line = uniFactsLine("Purdue University", "US", { ...base, us: { acceptance: 0.5, sat25: 1190, sat75: 1430, undergrads: 39000, intlShare: 0.1, tuition: 28794, total: null, control: "public", release: "2025" } } as UniFacts);
    expect(line).toContain("доля принятых 50%");
    expect(line).toContain("SAT у середины поступивших 1190–1430");
    expect(line).toContain("[источник: College Scorecard, 2025]");
  });
  it("без данных — null; карточка ИИ не используется как факт", () => {
    expect(uniFactsLine("X", "DE", null)).toBeNull();
    expect(uniFactsLine("X", "DE", { ...base, city: null, founded: null, ai: { type: "public", qsRank: 1, tuitionUsd: 1, students: 1, summary: "s" } } as UniFacts)).toBeNull();
  });
});
