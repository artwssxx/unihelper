import { describe, expect, it } from "vitest";
import { rng } from "./bank/satMath";
import { buildProcReadingTest } from "./bank/readingProc";
import { bank, buildResult, getQuestion, isCorrect, registerQuestions } from "./engine";
import { checkText, fitsLimit, looksMultiple, parseRules, spellingVariants, textNote, withAnswerRules, wordsValue, wordVariants } from "./ieltsAnswer";
import type { Question } from "./types";

const two = { maxWords: 2, number: false };
const twoNum = { maxWords: 2, number: true };
const q = (answer: string, rules?: Question["rules"], accept?: string[]) => ({ answer, accept, rules });

describe("лимит слов из инструкции (ielts-word-limit)", () => {
  it("разбор инструкций группы", () => {
    expect(parseRules("Questions 8–13. Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage for each answer.")).toEqual(two);
    expect(parseRules("Complete the summary. Choose ONE WORD ONLY from the passage for each answer.")).toEqual({ maxWords: 1, number: false });
    expect(parseRules("Choose NO MORE THAN TWO WORDS AND/OR A NUMBER from the passage for each answer.")).toEqual(twoNum);
    expect(parseRules("Write ONE WORD AND/OR A NUMBER for each answer.")).toEqual({ maxWords: 1, number: true });
    expect(parseRules("Answer the questions below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage.")).toEqual({ maxWords: 3, number: true, numbersAsWords: true });
    expect(parseRules("Complete the summary using the list of words, A–I, below.")).toBeNull();
    expect(parseRules("Choose TRUE, FALSE or NOT GIVEN.")).toBeNull();
    expect(parseRules(undefined)).toBeNull();
  });
  it("слова считаются через пробел, через дефис — одно слово, артикль — слово, число — отдельно при AND/OR A NUMBER", () => {
    expect(fitsLimit("check-in desk", two)).toBe(true);
    expect(fitsLimit("the fishing boats", two)).toBe(false);
    expect(fitsLimit("15 March", { maxWords: 1, number: true })).toBe(true);
    expect(fitsLimit("1,200 people", { maxWords: 1, number: true })).toBe(true);
    expect(fitsLimit("12 15", twoNum)).toBe(false);
    expect(fitsLimit("anything at all goes", undefined)).toBe(true);
  });
  it("ответ длиннее лимита — неверный, даже если нужные слова в нём есть", () => {
    const r10 = q("fishing boats", two, ["boats"]);
    expect(checkText(r10, "fishing boats").ok).toBe(true);
    expect(checkText(r10, "rusting fishing boats")).toEqual({ ok: false, reason: "limit" });
    expect(checkText(r10, "the boats").ok).toBe(true);
    expect(checkText(r10, "the fishing boats")).toEqual({ ok: false, reason: "limit" });
  });
  it("инструкция группы переносится на все вопросы блока, только своего текста", () => {
    const qs = withAnswerRules([
      { id: "a", answerType: "text", passageId: "p1", group: "Choose NO MORE THAN TWO WORDS from the passage." },
      { id: "b", answerType: "text", passageId: "p1" },
      { id: "c", answerType: "mcq", passageId: "p1", group: "Choose the correct letter, A, B, C or D." },
      { id: "d", answerType: "text", passageId: "p2" },
      { id: "e", answerType: "text", passageId: "p2", group: "Choose ONE WORD ONLY from the passage." },
      { id: "f", answerType: "text", passageId: "p2" },
    ] as Pick<Question, "id" | "answerType" | "group" | "passageId" | "rules">[]);
    expect(qs.map((x) => x.rules?.maxWords ?? null)).toEqual([2, 2, null, null, 1, 1]);
  });
});

describe("британское и американское написание (ielts-spelling)", () => {
  it("варианты верного слова принимаются в обе стороны", () => {
    const pairs = [
      ["colour", "color"], ["favourite", "favorite"], ["neighbourhood", "neighborhood"], ["behavioural", "behavioral"],
      ["organise", "organize"], ["organisation", "organization"], ["recognised", "recognized"], ["civilisation", "civilization"],
      ["analyse", "analyze"], ["analysed", "analyzed"], ["centre", "center"], ["centres", "centers"], ["theatre", "theater"],
      ["kilometres", "kilometers"], ["travelled", "traveled"], ["traveller", "traveler"], ["programme", "program"],
      ["grey", "gray"], ["defence", "defense"], ["catalogue", "catalog"], ["paediatric", "pediatric"], ["jewellery", "jewelry"],
    ];
    for (const [uk, us] of pairs) {
      expect(checkText(q(uk, two), us).ok, `${uk} → ${us}`).toBe(true);
      expect(checkText(q(us, two), uk).ok, `${us} → ${uk}`).toBe(true);
    }
    expect(checkText(q("city centre", two), "city center").ok).toBe(true);
    expect(checkText(q("centre-based", two), "center-based").ok).toBe(true);
  });
  it("проверка не ослабляется: опечатки и чужие слова — неверно", () => {
    const wrong: [string, string][] = [
      ["four", "for"], ["hour", "hor"], ["your", "yor"], ["exercise", "exercize"], ["advertise", "advertize"], ["surprise", "surprize"],
      ["rise", "rize"], ["honorary", "honourary"], ["humorous", "humourous"], ["colour", "colur"], ["analysis", "analyzis"],
      ["emphasis", "emphaziz"], ["organism", "organizm"], ["improvisation", "improvization"], ["cancellation", "cancelation"],
      ["licence", "lisence"], ["license", "licence"],
    ];
    for (const [answer, given] of wrong) expect(checkText(q(answer, two), given).ok, `${answer} ≠ ${given}`).toBe(false);
    expect(wordVariants("four")).toEqual(["four"]);
    expect(wordVariants("exercise")).toEqual(["exercise"]);
  });
  it("варианты фразы — по словам, без взрыва сочетаний", () => {
    expect(spellingVariants("colour centre")).toEqual(expect.arrayContaining(["colour centre", "color center", "colour center", "color centre"]));
    expect(spellingVariants("colour ".repeat(8)).length).toBeLessThanOrEqual(32);
  });
});

describe("один ответ там, где нужен один (ielts-one-answer-only)", () => {
  it("через «/», «or», «,», «;» — неверно, даже если один из ответов верный", () => {
    const r = q("boats", { maxWords: 3, number: false });
    for (const g of ["boats/ships", "boats or ships", "boats, ships", "boats; ships"]) expect(checkText(r, g)).toEqual({ ok: false, reason: "multiple" });
    expect(checkText(q("fishing boats", two), "boats / fishing boats")).toEqual({ ok: false, reason: "multiple" });
    expect(looksMultiple("1,200")).toBe(false);
    expect(looksMultiple("either")).toBe(false);
  });
  it("ответ, в котором запятая или «or» — часть верного ответа, принимается", () => {
    expect(checkText(q("trial or error", { maxWords: 3, number: false }), "trial or error").ok).toBe(true);
  });
});

describe("числа", () => {
  it("разделитель тысяч не меняет ответ", () => {
    expect(checkText(q("1200", twoNum), "1,200").ok).toBe(true);
    expect(checkText(q("1,200", twoNum), "1200").ok).toBe(true);
  });
  it("Short-answer: цифрами или словами (ielts-reading-answer-order); в других заданиях — как в тексте", () => {
    const short = { maxWords: 3, number: true, numbersAsWords: true };
    expect(checkText(q("12", short), "twelve").ok).toBe(true);
    expect(checkText(q("twenty-one", short), "21").ok).toBe(true);
    expect(checkText(q("150", short), "one hundred and fifty").ok).toBe(true);
    expect(checkText(q("150", short), "one hundred").ok).toBe(false);
    expect(checkText(q("12", twoNum), "twelve").ok).toBe(false);
    expect(wordsValue("two thousand and five")).toBe(2005);
    expect(wordsValue("a hundred")).toBe(100);
    expect(wordsValue("many")).toBeNull();
  });
});

describe("в движке моков", () => {
  it("у каждого вписанного ответа банка есть лимит, и верный ответ в него помещается", () => {
    const texts = [...bank().values()].filter((x) => x.answerType === "text");
    expect(texts.length).toBeGreaterThan(10);
    for (const x of texts) {
      expect(x.rules?.maxWords, x.id).toBeGreaterThan(0);
      for (const a of [x.answer, ...(x.accept ?? [])]) expect(fitsLimit(a, x.rules), `${x.id}: ${a}`).toBe(true);
    }
  });
  it("процедурные тексты: лимит у всех пропусков, ответы помещаются; по ID вопрос восстанавливается с тем же лимитом", () => {
    for (let k = 1; k <= 60; k++) {
      for (const x of buildProcReadingTest(rng(k)).questions.filter((y) => y.answerType === "text")) {
        expect(x.rules, x.id).toEqual(twoNum);
        for (const a of [x.answer, ...(x.accept ?? [])]) expect(fitsLimit(a, x.rules), `${x.id}: ${a}`).toBe(true);
        expect(getQuestion(x.id)?.rules).toEqual(twoNum);
      }
    }
  });
  it("тест из пула ИИ: лимит из инструкции первого вопроса блока доходит до остальных", () => {
    const base = { exam: "ielts", section: "reading", domain: "Passage 1", skill: "Sentence completion", difficulty: 1, passageId: "zz-p1", answerType: "text", explanation: "", source: "ai", verified: true } as const;
    registerQuestions([
      { ...base, id: "rt-zz-q1", group: "Questions 1–2. Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage for each answer.", stem: "a ___", answer: "solar panels" },
      { ...base, id: "rt-zz-q2", stem: "b ___", answer: "wind" },
    ]);
    expect(isCorrect(getQuestion("rt-zz-q2")!, "wind")).toBe(true);
    expect(isCorrect(getQuestion("rt-zz-q2")!, "the strong wind")).toBe(false);
    expect(isCorrect(getQuestion("rt-zz-q1")!, "solar panels")).toBe(true);
  });
  it("разбор ошибок объясняет, почему ответ не засчитан", () => {
    const r10 = bank().get("r10")!;
    const res = buildResult({
      attemptId: "t", exam: "ielts", section: "reading", mode: "light", scope: { kind: "passage", n: 1 },
      modules: [{ module: 1, qids: ["r10", "r11", "r12"], answers: { r10: "rusting fishing boats", r11: "desert/Aralkum", r12: "salt" }, times: {} }],
    });
    const by = Object.fromEntries(res.review.map((x) => [x.id, x]));
    expect(by.r10.correct).toBe(false);
    expect(by.r10.note).toMatch(/лимит/);
    expect(by.r11.note).toMatch(/один ответ/);
    expect(by.r12.note).toBeUndefined();
    expect(textNote(r10, "fishing boats")).toBeNull();
  });
});
