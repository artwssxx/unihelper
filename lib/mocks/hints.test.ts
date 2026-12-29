import { describe, expect, it } from "vitest";
import { hintFor, strategyFor } from "./hints";
import { buildMathBank, makeMath, MATH_KEYS } from "./bank/satMath";
import { buildRwBank } from "./bank/satRw";
import { buildReadingBank } from "./bank/ieltsReading";
import { makeRw, rwGeneratorBases } from "./bank/rwGen";
import { makeRwProc, RW_PROC_KINDS } from "./bank/rwProc";

const q = (o: Partial<Parameters<typeof strategyFor>[0]>) => ({ exam: "sat", section: "rw", domain: "", skill: "", answerType: "mcq", ...o }) as Parameters<typeof strategyFor>[0];

describe("strategyFor", () => {
  it("IELTS: TFNG и YNNG различаются", () => {
    expect(strategyFor(q({ exam: "ielts", section: "reading", skill: "True/False/Not Given" }))).toMatch(/NOT GIVEN — текст его ни подтверждает/);
    expect(strategyFor(q({ exam: "ielts", section: "reading", skill: "Yes/No/Not Given" }))).toMatch(/мнение автора/);
  });
  it("IELTS: по инструкции группы, если навык не назван", () => {
    expect(strategyFor(q({ exam: "ielts", section: "reading", skill: "", group: "Questions 8–13. Complete the sentences. Choose NO MORE THAN TWO WORDS" }))).toMatch(/лимит/);
  });
  it("SAT Math: ввод ответа добавляет правила ввода", () => {
    const s = strategyFor(q({ section: "math", domain: "Algebra", answerType: "spr" }));
    expect(s).toMatch(/уравнением/);
    expect(s).toMatch(/неправильной дробью/);
  });
  it("SAT RW: навыки College Board", () => {
    expect(strategyFor(q({ skill: "Transitions" }))).toMatch(/связь между предложениями/);
    expect(strategyFor(q({ skill: "Subject-verb agreement" }))).toMatch(/подлежащее/);
  });
});

describe("hintFor", () => {
  it("своя подсказка вопроса важнее, стратегия идёт отдельно", () => {
    const h = hintFor(q({ skill: "Transitions", hint: "Здесь контраст." }));
    expect(h.hint).toBe("Здесь контраст.");
    expect(h.strategy).toMatch(/связь/);
  });
  it("без своей подсказки — стратегия", () => {
    expect(hintFor(q({ exam: "ielts", section: "reading", skill: "Matching headings" })).hint).toMatch(/главную мысль/);
  });
  it("у каждого вопроса банков SAT и IELTS Reading есть осмысленная подсказка", () => {
    const all = [
      ...buildMathBank(),
      ...buildRwBank(),
      ...buildReadingBank(),
      ...MATH_KEYS.map((k) => makeMath(k, 7)),
      ...rwGeneratorBases().map((b) => makeRw(`${b}~a1`)),
      ...RW_PROC_KINDS.map((k) => makeRwProc(`rwp-${k}~b2`)),
    ].filter((x): x is NonNullable<typeof x> => Boolean(x));
    expect(all.length).toBeGreaterThan(100);
    const missing = all
      .filter((x) => (x.exam === "sat" || x.section === "reading") && !x.hint && !strategyFor(x))
      .map((x) => `${x.id}:${x.skill}`);
    expect(missing).toEqual([]);
  });
});
