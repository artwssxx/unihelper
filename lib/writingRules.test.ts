import { describe, expect, it } from "vitest";
import {
  band1Eval, capWritingEval, countWords, wordsLabel, paragraphs, sentences, stripCopied, writingBand, writingChecks, writingFacts, writingHistoryFields, writingStats,
  type TaskEval,
} from "./writingRules";
import { writingTask1, writingTask2 } from "./mocks/bank/ieltsWriting";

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
  it("Task 2 весит вдвое больше Task 1 (ielts-writing-task2-weight), шаг 0,5", () => {
    expect(writingBand([{ overallLow: 5, overallHigh: 5 }, { overallLow: 7, overallHigh: 7 }])).toBe(6.5);
    expect(writingBand([{ overallLow: 7, overallHigh: 7 }, { overallLow: 5, overallHigh: 5 }])).toBe(5.5);
    expect(writingBand([null, { overallLow: 6, overallHigh: 7 }])).toBe(6.5);
    expect(writingBand([{ overallLow: 5.5, overallHigh: 5.5 }, null])).toBe(5.5);
  });
  it("середины диапазонов с шагом 0,5", () => {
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

// ───── Официальные правила IELTS Writing (факты ielts-writing-* в data/knowledge/tests.json) ─────

const T1 = writingTask1(7);
const T2 = writingTask2(0);
const evalOf = (bands: number[], low: number, high: number, task: 1 | 2 = 1): TaskEval => ({
  criteria: [task === 1 ? "Task Achievement" : "Task Response", "Coherence and Cohesion", "Lexical Resource", "Grammatical Range and Accuracy"].map((name, i) => ({ name, band: bands[i], quotes: [], comment: "" })),
  overallLow: low, overallHigh: high, tips: [],
});
const filler = (n: number) => Array.from({ length: n }, (_, i) => ["growth", "values", "rose", "steadily", "while", "others", "fell", "slightly"][i % 8]).join(" ");

describe("IELTS Writing: переписанное из задания не засчитывается", () => {
  it("предложение задания (8+ слов подряд) вырезается и не считается в слова; короткие слова темы остаются", () => {
    const first = T1.prompt.split("\n")[0];
    const text = `${first} Overall, the figures changed a lot.\n\nThe percentage rose in two places.`;
    const r = stripCopied(T1.prompt, text);
    expect(r.copied).toBe(countWords(first));
    expect(r.text).toContain("Overall, the figures changed a lot.");
    expect(r.text).not.toContain(first);
    expect(stripCopied(T1.prompt, "The chart below shows four groups.").copied).toBe(0);
    expect(stripCopied("", "any text").copied).toBe(0);
  });
  it("число слов — с правильным окончанием", () => {
    expect([1, 3, 11, 21, 24, 112, 150].map(wordsLabel)).toEqual(["1 слово", "3 слова", "11 слов", "21 слово", "24 слова", "112 слов", "150 слов"]);
  });
  it("переписанная инструкция «Summarise the information…» тоже не засчитывается", () => {
    const text = `Summarise the information by selecting and reporting the main features. ${filler(30)}`;
    expect(stripCopied(T1.prompt, text).copied).toBe(10);
  });
});

describe("IELTS Writing: Band 1 до 20 слов (ielts-writing-band1-20words)", () => {
  it("20 своих слов и меньше — Band 1 по всем критериям, переписанное задание не помогает", () => {
    const f = writingFacts(2, T2.prompt, `${T2.prompt.split("\n")[0]} I agree with this.`);
    expect(f.words).toBeLessThanOrEqual(20);
    expect(f.band1).toBe(true);
    const ev = capWritingEval(evalOf([6, 6, 6, 6], 6, 6.5, 2), f);
    expect(ev.criteria.map((c) => c.band)).toEqual([1, 1, 1, 1]);
    expect([ev.overallLow, ev.overallHigh]).toEqual([1, 1]);
    expect(ev.rules?.[0]).toMatch(/20 слов/);
    expect(writingFacts(1, T1.prompt, filler(21)).band1).toBe(false);
    expect(writingFacts(1, T1.prompt, "  ").band1).toBe(false);
    expect(band1Eval(1, { copied: 0 }).criteria[0].name).toBe("Task Achievement");
  });
  it("в разборе по правилам — пункт про Band 1 и про переписанное задание", () => {
    const keys = writingChecks(1, `${T1.prompt.split("\n")[0]} It went up.`, 150, T1.prompt).map((c) => c.key);
    expect(keys).toEqual(expect.arrayContaining(["band1", "copied", "length"]));
  });
});

describe("IELTS Writing: Task 1 без обзора — Task Achievement не выше 6", () => {
  const body = `The chart compares four groups in two years.\n\n${filler(160)} from 34% to 52%.`;
  it("нет обзора ни по маркерам, ни у ИИ — потолок 6 и итог не выше нового среднего", () => {
    const f = writingFacts(1, T1.prompt, body);
    expect(f.overview).toBe(false);
    const ev = capWritingEval(evalOf([7.5, 7, 7, 7], 7, 7.5), f, { overview: false, overviewQuote: "" });
    expect(ev.criteria[0].band).toBe(6);
    expect(ev.criteria.slice(1).map((c) => c.band)).toEqual([7, 7, 7]);
    expect(ev.overallHigh).toBeLessThanOrEqual(7);
    expect(ev.overallLow).toBeLessThanOrEqual(ev.overallHigh);
    expect(ev.rules?.join(" ")).toMatch(/обзора/);
  });
  it("обзор есть (маркер overall) — потолка нет", () => {
    const f = writingFacts(1, T1.prompt, `${body}\n\nOverall, the share rose in most groups.`);
    const ev = capWritingEval(evalOf([7.5, 7, 7, 7], 7, 7.5), f);
    expect(ev.criteria[0].band).toBe(7.5);
    expect([ev.overallLow, ev.overallHigh]).toEqual([7, 7.5]);
  });
  it("обзор без маркера видит ИИ — засчитывается, только если цитата дословно из текста", () => {
    const text = `${body}\n\nMost groups saw higher figures by the second year.`;
    const f = writingFacts(1, T1.prompt, text);
    expect(capWritingEval(evalOf([7, 7, 7, 7], 7, 7), f, { overview: true, overviewQuote: "Most groups saw higher figures by the second year" }).criteria[0].band).toBe(7);
    expect(capWritingEval(evalOf([7, 7, 7, 7], 7, 7), f, { overview: true, overviewQuote: "The data show a clear upward pattern" }).criteria[0].band).toBe(6);
  });
  it("Task 2 обзор не нужен", () => {
    const f = writingFacts(2, T2.prompt, T2_GOOD);
    expect(capWritingEval(evalOf([7, 7, 7, 7], 7, 7, 2), f).criteria[0].band).toBe(7);
  });
});

describe("IELTS Writing: недобор слов и другие правила — пометки без штрафа", () => {
  it("мало слов — не штраф, а «мало свидетельств для высокого балла» (ielts-writing-underlength)", () => {
    const f = writingFacts(2, T2.prompt, T2_GOOD);
    expect(f.underlength).toBe(true);
    const ev = capWritingEval(evalOf([6.5, 6.5, 6, 6], 6, 6.5, 2), f);
    expect(ev.criteria.map((c) => c.band)).toEqual([6.5, 6.5, 6, 6]);
    expect([ev.overallLow, ev.overallHigh]).toEqual([6, 6.5]);
    expect(ev.rules?.join(" ")).toMatch(/мало свидетельств/);
    const length = writingChecks(2, T2_GOOD, 250, T2.prompt).find((c) => c.key === "length")!;
    expect(length.detail).toMatch(/прямого штрафа нет/);
  });
  it("списки вместо связного текста, нет вывода, не по теме — пометки (ielts-writing-penalties, ielts-writing-intro-conclusion)", () => {
    const bullets = `Universities and jobs:\n- employment skills matter\n- broader education matters\n- ${filler(40)}`;
    const f = writingFacts(2, T2.prompt, bullets);
    expect(f.bullets).toBe(3);
    expect(f.introConclusion).toBe(false);
    const rules = capWritingEval(evalOf([5, 5, 5, 5], 5, 5, 2), f).rules ?? [];
    expect(rules.join(" ")).toMatch(/списка/);
    expect(rules.join(" ")).toMatch(/вывода/);
    const off = writingFacts(2, T2.prompt, filler(60));
    expect(off.offTopic).toBe(true);
    expect(writingFacts(2, T2.prompt, T2_GOOD).offTopic).toBe(false);
  });
  it("оценка ИИ вне шкалы приводится к 0–9 с шагом 0,5", () => {
    const f = writingFacts(2, T2.prompt, T2_GOOD);
    const ev = capWritingEval(evalOf([9.7, 6.3, 6, 6], 7.5, 6.5, 2), f);
    expect(ev.criteria[0].band).toBe(9);
    expect(ev.criteria[1].band).toBe(6.5);
    expect([ev.overallLow, ev.overallHigh]).toEqual([6.5, 7.5]);
  });
});
