import { describe, expect, it } from "vitest";
import { buildSpeakingTest, CUE_CARDS, speakingQuestion } from "./mocks/bank/ieltsSpeaking";
import { overallBand, quoteFound, ruleBands, speakingMetrics, speakingResult, variety, type SpeakingAnswer } from "./speaking";

const rnd = (seed: number) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const LONG = "Well, I would like to talk about my chemistry teacher, who taught me for three years. Her lessons were special because she always connected formulas with real life. For example, when we studied reactions, we cooked in the school kitchen. Although the subject was difficult, she made everybody curious, and as a result I decided to study medicine. On the other hand, she was quite strict, which helped me become more organised.";

const ans = (part: 1 | 2 | 3, transcript: string, durationSec: number, typed = false): SpeakingAnswer => ({ qid: `x${part}`, part, transcript, durationSec, typed });

describe("банк IELTS Speaking", () => {
  it("тест: вступление и 6 вопросов Part 1 по двум темам, карточка Part 2 и 4 вопроса Part 3 по ней", () => {
    const t = buildSpeakingTest(rnd(7));
    expect(t.part1).toHaveLength(7);
    expect(new Set(t.part1.slice(1).map((q) => q.topic)).size).toBe(2);
    expect(t.part2.bullets).toHaveLength(4);
    expect(t.part3.every((q) => q.topic === t.part2.topic)).toBe(true);
    for (const q of [...t.part1, t.part2, ...t.part3]) expect(speakingQuestion(q.id)).toEqual(q);
    expect(speakingQuestion("sp2-nope")).toBeNull();
  });
  it("сначала — невиданные карточки", () => {
    const seen = new Set(CUE_CARDS.slice(1).map((c) => `sp2-${c}`));
    expect(buildSpeakingTest(rnd(3), seen).part2.id).toBe(`sp2-${CUE_CARDS[0]}`);
  });
});

describe("метрики и оценка Speaking", () => {
  it("итог по правилу IELTS: .25 и .75 вверх", () => {
    expect(overallBand([6, 6, 6, 6.5])).toBe(6); // 6.125
    expect(overallBand([6, 6, 6.5, 6.5])).toBe(6.5); // 6.25
    expect(overallBand([6.5, 6.5, 7, 7])).toBe(7); // 6.75
    expect(overallBand([7, 7, 7])).toBe(7);
  });
  it("темп, паразиты, связки, разнообразие", () => {
    const m = speakingMetrics([ans(2, LONG, 30), ans(1, "Um, I am a student, uh, I study, um, in Tashkent.", 6)]);
    expect(m.wpm).toBeGreaterThan(120);
    expect(m.fillersPer100).toBeGreaterThan(3);
    expect(m.linkersPer100).toBeGreaterThan(2);
    expect(m.complexPer100).toBeGreaterThan(4);
    expect(variety("a b c d".split(" "))).toBe(1);
    expect(variety("a a a a".split(" "))).toBe(0.25);
  });
  it("напечатанные ответы: произношение не оценивается, темп не считается", () => {
    const m = speakingMetrics([ans(2, LONG, 0, true)]);
    expect(m.wpm).toBeNull();
    expect(ruleBands(m).p).toBeNull();
    const r = speakingResult([ans(2, LONG, 0, true)], null);
    expect(r.criteria.find((c) => c.key === "p")!.band).toBeNull();
    expect(r.notes.join(" ")).toContain("напечатана");
  });
  it("ИИ: выдуманные цитаты отбрасываются, потолок при малом объёме речи, band считает код", () => {
    const answers = [ans(1, "Yes, I am a student in Tashkent and I study maths.", 5)];
    const r = speakingResult(answers, { criteria: [
      { key: "fc", band: 8.5, comment: "ok", quotes: ["I study maths", "I love physics"] },
      { key: "lr", band: 8, comment: "ok" }, { key: "gra", band: 8, comment: "ok" }, { key: "p", band: 8, comment: "ok" },
    ], tips: ["a"] });
    expect(r.criteria.every((c) => (c.band ?? 0) <= 4)).toBe(true);
    expect(r.criteria[0].quotes).toEqual(["I study maths"]);
    expect(r.overall).toBe(4);
    expect([r.low, r.high]).toEqual([3.5, 4.5]);
    expect(r.source).toBe("ai");
    expect(quoteFound("study", ["I study"])).toBe(false); // одно слово — не цитата
  });
  it("без ИИ — оценка по правилам в разумных пределах", () => {
    const answers = [ans(1, LONG, 30), ans(2, `${LONG} ${LONG}`, 75), ans(3, LONG, 32)];
    const r = speakingResult(answers, null);
    expect(r.source).toBe("rules");
    expect(r.overall).toBeGreaterThanOrEqual(5);
    expect(r.overall).toBeLessThanOrEqual(7.5);
  });
});

describe("произношение по звуку и чтению вслух", () => {
  const answers = [ans(1, LONG, 30), ans(2, `${LONG} ${LONG}`, 75), ans(3, LONG, 32)];
  it("звук + чтение заменяют оценку по тексту; итог пересчитан", () => {
    const read = { total: 40, correct: 31, wer: 0.23, mismatches: [{ expected: "three", heard: "tree", sound: "th" as const }], extra: 0 };
    const r = speakingResult(answers, null, { audio: { band: 7, comment: "Clear overall.", issues: [{ word: "three", note: "th → t" }], features: null, tips: [] }, read });
    const p = r.criteria.find((c) => c.key === "p")!;
    expect(p.band).toBe(5.5); // звук 7, но чтение понято на 77% → потолок 5.5
    expect(p.comment).toContain("понято 31 из 40");
    expect(r.pronunciation?.basis).toBe("audio+read");
    expect(r.notes.join(" ")).toContain("прослушал запись");
  });
  it("напечатанные ответы: произношение всё равно не оценивается", () => {
    const r = speakingResult([ans(2, LONG, 0, true)], null, { audio: null, read: { total: 40, correct: 40, wer: 0, mismatches: [], extra: 0 } });
    expect(r.criteria.find((c) => c.key === "p")!.band).toBeNull();
    expect(r.pronunciation).toBeUndefined();
  });
  it("чтение почти не совпало с текстом — не учитывается", () => {
    const read = { total: 35, correct: 2, wer: 0.94, mismatches: [{ expected: "our", heard: "the", sound: "other" as const }], extra: 3 };
    const r = speakingResult(answers, null, { audio: { band: 6.5, comment: "Clear.", issues: [], features: null, tips: [] }, read });
    expect(r.pronunciation?.read).toBeNull();
    expect(r.pronunciation?.basis).toBe("audio");
    expect(r.criteria.find((c) => c.key === "p")!.band).toBe(6.5);
    expect(r.notes.join(" ")).toContain("не учтено");
  });
});
