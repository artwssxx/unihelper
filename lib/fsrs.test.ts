import { describe, expect, it } from "vitest";
import { intervalDays, newItem, retrievability, review } from "./fsrs";
import { addCards, answerCard, checkAnswer, dueCards, mastery, MAX_CARDS } from "./reviewCards";

// Эталон — исходный fsrs.py из IHT LMS (значения посчитаны им же).
describe("FSRS-4.5 как в оригинале", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  it("цепочка новый → хорошо → хорошо → снова", () => {
    const s0 = newItem(now);
    expect([s0.stability, s0.difficulty]).toEqual([0.4072, expect.closeTo(8.2734, 4)]);
    const s1 = review(s0, 3, now);
    expect(s1.stability).toBeCloseTo(3.1262, 4);
    expect(s1.difficulty).toBeCloseTo(7.2102, 4);
    expect((Date.parse(s1.dueAt) - now.getTime()) / 86400000).toBe(3);
    const t2 = new Date(s1.dueAt);
    const s2 = review(s1, 3, t2);
    expect(s2.stability).toBeCloseTo(8.63366, 4);
    expect(s2.difficulty).toBeCloseTo(7.197761, 5);
    expect((Date.parse(s2.dueAt) - t2.getTime()) / 86400000).toBe(9);
    const s3 = review(s2, 1, new Date(s2.dueAt));
    expect(s3.stability).toBeCloseTo(1.984132, 4);
    expect(s3.difficulty).toBeCloseTo(9.265966, 5);
    expect((Date.parse(s3.dueAt) - Date.parse(s2.dueAt)) / 1000).toBe(600);
    expect(s3.lapses).toBe(1);
  });
  it("интервал и вероятность вспомнить", () => {
    expect(intervalDays(1)).toBe(1);
    expect(intervalDays(10)).toBe(10);
    expect(retrievability(5, 3)).toBeCloseTo(0.8479, 4);
  });
});

describe("карточки ошибок", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const q = (id: string, domain = "Algebra", passage?: string) => ({ id, domain, stem: `Вопрос ${id}`, choices: ["1", "2", "3", "4"], answer: "B", explanation: "потому что", passage });
  it("добавление без дублей, длинный текст хранится один раз", () => {
    const r = addCards([], {}, [q("a", "Algebra", "Текст"), q("b", "Algebra", "Текст"), q("a")], { source: "mock", exam: "sat" }, now);
    expect(r.added).toBe(2);
    expect(Object.keys(r.texts)).toHaveLength(1);
    expect(r.cards[0].passageRef).toBe(r.cards[1].passageRef);
    expect(addCards(r.cards, r.texts, [q("a")], { source: "mock", exam: "sat" }, now).added).toBe(0);
  });
  it("лимит карточек", () => {
    const many = Array.from({ length: MAX_CARDS + 10 }, (_, i) => q(`q${i}`));
    expect(addCards([], {}, many, { source: "mock", exam: "sat" }, now).cards).toHaveLength(MAX_CARDS);
  });
  it("проверка ответа: буква, число с запятой и дробью, текст без артикля", () => {
    expect(checkAnswer({ answer: "B", choices: ["a", "b"] }, "b")).toBe(true);
    expect(checkAnswer({ answer: "2.5" }, "2,5")).toBe(true);
    expect(checkAnswer({ answer: "0.5" }, "1/2")).toBe(true);
    expect(checkAnswer({ answer: "the river" }, "River")).toBe(true);
    expect(checkAnswer({ answer: "TRUE" }, "false")).toBe(false);
  });
  it("верно — уходит на дни, ошибка — вернётся через 10 минут; освоение растёт", () => {
    const { cards } = addCards([], {}, [q("a"), q("b")], { source: "mock", exam: "sat" }, now);
    expect(dueCards(cards, now)).toHaveLength(2);
    const ok = answerCard(cards[0], true, now);
    const bad = answerCard(cards[1], false, now);
    expect(Date.parse(ok.dueAt) - now.getTime()).toBe(3 * 86400000);
    expect(Date.parse(bad.dueAt) - now.getTime()).toBe(600000);
    const m = mastery([ok, bad], now);
    expect(m[0]).toMatchObject({ domain: "Algebra", cards: 2, due: 0 });
    expect(m[0].score).toBeGreaterThan(0);
  });
});

describe("освоение через неделю", () => {
  it("верный ответ держится лучше ошибки, ни то ни другое не 100 сразу", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const q = { id: "x", domain: "Algebra", stem: "?", choices: ["a", "b"], answer: "A", explanation: "" };
    const { cards } = addCards([], {}, [q, { ...q, id: "y", domain: "Geometry" }], { source: "mock", exam: "sat" }, now);
    const m = mastery([answerCard(cards[0], true, now), answerCard(cards[1], false, now)], now);
    const alg = m.find((x) => x.domain === "Algebra")!.score;
    const geo = m.find((x) => x.domain === "Geometry")!.score;
    expect(alg).toBeGreaterThan(geo);
    expect(alg).toBeLessThan(100);
  });
});
