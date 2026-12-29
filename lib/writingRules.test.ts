import { describe, expect, it } from "vitest";
import { countWords, paragraphs, sentences, writingBand, writingChecks, writingHistoryFields, writingStats } from "./writingRules";

const T2_GOOD = [
  "Some people think universities should prepare students for jobs. In my view, higher education has a broader purpose, although employment matters.",
  "On the one hand, practical courses help graduates find work quickly. For example, engineering students often complete internships, and as a result they are hired sooner.",
  "On the other hand, universities also develop critical thinking. However, this benefit is harder to measure, whereas salaries are easy to compare.",
  "In conclusion, I believe universities should combine both goals, because a good career and a curious mind support each other.",
].join("\n\n");

describe("IELTS Writing: подсчёт", () => {
  it("слова — как у сервера: всё, что разделено пробелами", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  One  two\nthree — four ")).toBe(5);
  });
  it("абзацы по пустой строке, без пустых строк — по переносам", () => {
    expect(paragraphs("A b.\n\nC d.\n\n\nE f.")).toHaveLength(3);
    expect(paragraphs("A b.\nC d.")).toHaveLength(2);
    expect(paragraphs("   ")).toEqual([]);
  });
  it("предложения не режутся на десятичных и сокращениях", () => {
    expect(sentences("It rose to 3.5 million, e.g. in City A. Then it fell!")).toHaveLength(2);
  });
  it("статистика: связки, повторы, сокращения, числа", () => {
    const s = writingStats("However, education education education education education matters. It's 34% and 52%. For example, it don't.");
    expect(s.linkers).toEqual(expect.arrayContaining(["however", "for example"]));
    expect(s.repeated[0]).toEqual({ word: "education", n: 5 });
    expect(s.contractions).toBe(2);
    expect(s.numbers).toBe(2);
  });
});

describe("IELTS Writing: разбор по правилам", () => {
  it("пустой текст — без проверок", () => {
    expect(writingChecks(2, "  ")).toEqual([]);
  });
  it("хорошая структура Task 2: позиция, вывод, абзацы и связки засчитаны; объём — нет", () => {
    const c = Object.fromEntries(writingChecks(2, T2_GOOD).map((x) => [x.key, x.ok]));
    expect(c).toMatchObject({ length: false, paragraphs: true, position: true, conclusion: true, linkers: true, repeats: true });
    expect(c.style).toBeUndefined();
  });
  it("Task 1: без обзора и цифр — подсказки про overview и данные", () => {
    const c = writingChecks(1, "The chart shows four cities.\n\nCity A went up. City B went down a lot.");
    expect(c.find((x) => x.key === "overview")?.ok).toBe(false);
    expect(c.find((x) => x.key === "data")?.ok).toBe(false);
    const ok = writingChecks(1, "The chart compares four cities in 2010 and 2020.\n\nOverall, use rose in three cities.\n\nCity A grew from 34% to 52%, while City C rose from 22% to 41%.");
    expect(ok.find((x) => x.key === "overview")?.ok).toBe(true);
    expect(ok.find((x) => x.key === "data")?.ok).toBe(true);
  });
  it("минимум слов — свой для задания", () => {
    const text = Array.from({ length: 160 }, () => "word").join(" ");
    expect(writingChecks(1, text).find((x) => x.key === "length")?.ok).toBe(true);
    expect(writingChecks(2, text).find((x) => x.key === "length")?.ok).toBe(false);
  });
});

describe("IELTS Writing: итог для истории", () => {
  it("среднее середин диапазонов с шагом 0,5 — как у сайта", () => {
    expect(writingBand([{ overallLow: 6, overallHigh: 6.5 }, { overallLow: 5.5, overallHigh: 6.5 }])).toBe(6);
    expect(writingBand([{ overallLow: 6.5, overallHigh: 7 }, { overallLow: 6.5, overallHigh: 7 }])).toBe(7);
    expect(writingBand([null, undefined])).toBeNull();
  });
  it("полный Writing — band, одно задание — часть и уровень, без оценки ИИ — без балла", () => {
    expect(writingHistoryFields([{ overallLow: 6, overallHigh: 7 }, { overallLow: 5, overallHigh: 6 }], null)).toEqual({ band: 6 });
    expect(writingHistoryFields([{ overallLow: 6, overallHigh: 6.5 }], "Task 1")).toEqual({ part: "Task 1", level: 6.5 });
    expect(writingHistoryFields([], "Task 2")).toEqual({ part: "Task 2" });
    expect(writingHistoryFields([], null)).toEqual({});
  });
});
