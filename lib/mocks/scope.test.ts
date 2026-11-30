import { describe, expect, it } from "vitest";
import { isPartial, parseScope, scopeLabel, scopeMinutes, scopeQuery } from "./scope";

describe("часть мока", () => {
  it("разбор адреса: только допустимые сочетания, иначе — полный мок", () => {
    expect(parseScope("sat", "math", { part: "module" })).toEqual({ kind: "module" });
    expect(parseScope("sat", "rw", { part: "topic", topic: "Expression of Ideas" })).toEqual({ kind: "topic", topic: "Expression of Ideas" });
    expect(parseScope("sat", "math", { part: "topic", topic: "Expression of Ideas" })).toEqual({ kind: "full" });
    expect(parseScope("ielts", "reading", { part: "passage", n: "2" })).toEqual({ kind: "passage", n: 2 });
    expect(parseScope("ielts", "reading", { part: "passage", n: "5" })).toEqual({ kind: "full" });
    expect(parseScope("ielts", "reading", { part: "topic", topic: "True/False/Not Given" })).toEqual({ kind: "topic", topic: "True/False/Not Given" });
    expect(parseScope("ielts", "writing", { part: "task", n: 1 })).toEqual({ kind: "task", n: 1 });
    expect(parseScope("ielts", "reading", { part: "module" })).toEqual({ kind: "full" });
    expect(parseScope("sat", "math", {})).toEqual({ kind: "full" });
  });
  it("адрес, подпись и время", () => {
    const t = { kind: "topic", topic: "Algebra" } as const;
    expect(scopeQuery(t)).toBe("&part=topic&topic=Algebra");
    expect(parseScope("sat", "math", Object.fromEntries(new URLSearchParams(scopeQuery(t)).entries()))).toEqual(t);
    expect(scopeLabel({ kind: "passage", n: 3 })).toBe("Пассаж 3");
    expect(scopeLabel(undefined)).toBe("Полный мок");
    expect(isPartial({ kind: "full" })).toBe(false);
    expect(isPartial(t)).toBe(true);
    expect(scopeMinutes("math", t, 10, { minutes: 35, questions: 22 })).toBe(16);
    expect(scopeMinutes("reading", { kind: "passage", n: 1 }, 13, { minutes: 60, questions: 40 })).toBe(20);
  });
});

describe("сборка части мока", () => {
  it("тема SAT: 10 вопросов одного домена; пассаж и тип IELTS — свои вопросы и только нужные тексты", async () => {
    const { buildSatTopic, getQuestion, readingPart, buildReadingTest } = await import("./engine");
    const { buildProcReadingTest } = await import("./bank/readingProc");
    const { PASSAGES } = await import("./bank/ieltsReading");
    let seed = 5;
    const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const ids = buildSatTopic("math", "Geometry and Trigonometry", 10, new Set(), rand);
    expect(ids).toHaveLength(10);
    expect(ids.every((id) => getQuestion(id)?.domain === "Geometry and Trigonometry")).toBe(true);
    const rw = buildSatTopic("rw", "Expression of Ideas", 10, new Set(), rand);
    expect(rw.every((id) => getQuestion(id)?.domain === "Expression of Ideas")).toBe(true);

    const t = buildProcReadingTest(rand);
    const p2 = readingPart(t.questions, t.passages, { n: 2 });
    expect(p2.passages.map((p) => p.id)).toEqual([t.passages[1].id]);
    expect(p2.qids.length).toBeGreaterThanOrEqual(12);
    const tf = readingPart(t.questions, t.passages, { skill: "True/False/Not Given" });
    expect(tf.qids.length).toBeGreaterThanOrEqual(6);
    expect(tf.qids.every((id) => t.questions.find((q) => q.id === id)?.skill === "True/False/Not Given")).toBe(true);
    const bank = buildReadingTest(rand).map((id) => getQuestion(id)!);
    const head = readingPart(bank, PASSAGES, { skill: "Matching headings" });
    expect(head.qids.length).toBeGreaterThan(0);
    expect(head.passages.length).toBeLessThan(PASSAGES.length + 1);
  });
});

describe("уровень по части (1–9)", () => {
  it("IELTS — по таблице band после пересчёта на 40, SAT — по точности с учётом сложности", async () => {
    const { partLevel } = await import("./scope");
    const { ieltsReadingBand } = await import("./engine");
    expect(partLevel("ielts", "reading", { correct: 13, total: 13 }, 1, ieltsReadingBand)).toBe(ieltsReadingBand(40));
    expect(partLevel("ielts", "reading", { correct: 10, total: 13 }, 0.77, ieltsReadingBand)).toBe(ieltsReadingBand(31));
    expect(partLevel("sat", "math", { correct: 0, total: 10 }, 0, ieltsReadingBand)).toBe(1);
    expect(partLevel("sat", "math", { correct: 10, total: 10 }, 1, ieltsReadingBand)).toBe(9);
    expect(partLevel("sat", "rw", { correct: 6, total: 10 }, 0.62, ieltsReadingBand)).toBe(6);
  });
});
