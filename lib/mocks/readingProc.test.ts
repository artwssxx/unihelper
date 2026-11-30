import { describe, expect, it } from "vitest";
import { buildProcReadingTest, procPassages } from "./bank/readingProc";
import { rng } from "./bank/satMath";
import { getQuestion, isCorrect } from "./engine";

describe("процедурный IELTS Reading", () => {
  it("40 вопросов, 3 текста; ответы восстанавливаются по ID; пропуски — дословно из текста", () => {
    const titles = new Set<string>();
    for (let s = 1; s <= 60; s++) {
      const t = buildProcReadingTest(rng(s));
      expect(t.passages).toHaveLength(3);
      expect(t.questions).toHaveLength(40);
      expect(new Set(t.questions.map((q) => q.id)).size).toBe(40);
      titles.add(t.passages.map((p) => p.title).join("|"));
      for (const q of t.questions) {
        const again = getQuestion(q.id);
        expect(again?.answer, q.id).toBe(q.answer);
        expect(isCorrect(again!, q.answerType === "mcq" ? q.answer : q.answer)).toBe(true);
        const text = t.passages.find((p) => p.id === q.passageId)!.text.toLowerCase();
        if (q.answerType === "text") expect(text, q.stem).toContain(q.answer.toLowerCase());
        if (q.choices && q.choices.length === 4) expect(new Set(q.choices).size).toBe(4);
        expect(q.stem.length).toBeGreaterThan(10);
      }
      for (const p of t.passages) {
        const tf = t.questions.filter((q) => q.passageId === p.id && q.skill === "True/False/Not Given").map((q) => q.answer);
        expect(new Set(tf).size, p.title).toBe(3);
        expect(p.text.split(/\s+/).length).toBeGreaterThan(380);
      }
      expect(t.questions.filter((q) => q.group).length).toBe(9);
      expect(procPassages(t.questions.map((q) => q.id)).map((p) => p.id)).toEqual(t.passages.map((p) => p.id));
    }
    expect(titles.size).toBeGreaterThan(40);
  });
});
