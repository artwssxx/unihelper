import { describe, expect, it } from "vitest";
import { makeRwProc, RW_PROC_KINDS } from "./bank/rwProc";
import { getQuestion, satPool } from "./engine";
import { rng } from "./bank/satMath";

describe("процедурный SAT Reading & Writing", () => {
  for (const k of RW_PROC_KINDS) {
    it(`${k}: валидные вопросы, детерминированы, тексты разнообразны`, () => {
      const texts = new Set<string>();
      let ok = 0;
      for (let s = 1; s <= 400; s++) {
        const id = `rwp-${k}~${s.toString(36)}`;
        const q = makeRwProc(id);
        if (!q) continue;
        ok++;
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices!.map((c) => c.toLowerCase())).size).toBe(4);
        expect(["A", "B", "C", "D"]).toContain(q.answer);
        expect(makeRwProc(id)).toEqual(q);
        expect(getQuestion(id)?.answer).toBe(q.answer);
        texts.add(q.passage!);
      }
      expect(ok).toBeGreaterThan(300);
      expect(texts.size).toBeGreaterThan(k === "wd" ? 200 : 250);
    });
  }
  it("пул попытки RW содержит процедурные вопросы", () => {
    const pool = satPool("rw", rng(42));
    expect(pool.filter((q) => q.id.startsWith("rwp-")).length).toBe(RW_PROC_KINDS.length * 6);
  });
});

import { makeMath, MATH_KEYS } from "./bank/satMath";
describe("SAT Math: все шаблоны дают задачи", () => {
  it("каждый шаблон на 300 сидах: варианты различны, ответ согласован, задач много", () => {
    let total = 0;
    for (const k of MATH_KEYS) {
      const stems = new Set<string>();
      let ok = 0;
      for (let s = 1; s <= 300; s++) {
        const q = makeMath(k, s);
        if (!q) continue;
        ok++;
        stems.add(q.stem);
        if (q.answerType === "mcq") {
          expect(new Set(q.choices).size).toBe(4);
          expect(["A", "B", "C", "D"]).toContain(q.answer);
        } else expect(Number.isFinite(Number(q.answer))).toBe(true);
      }
      expect(ok, k).toBeGreaterThan(60);
      expect(stems.size, k).toBeGreaterThan(3);
      total += stems.size;
    }
    expect(MATH_KEYS.length).toBeGreaterThanOrEqual(42);
    expect(total).toBeGreaterThan(6000);
  });
});
