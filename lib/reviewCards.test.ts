import { describe, expect, it } from "vitest";
import { addCards, answerCard, mastery, topicLabel } from "./reviewCards";

describe("подписи тем в повторении", () => {
  it("домены SAT — как в разборе мока, пассажи IELTS — тип вопроса или «IELTS Reading»", () => {
    expect(topicLabel({ domain: "Geometry and Trigonometry" })).toBe("Geometry & Trigonometry");
    expect(topicLabel({ domain: "Passage 2", skill: "True/False/Not Given" })).toBe("True/False/Not Given");
    expect(topicLabel({ domain: "Passage 3" })).toBe("IELTS Reading");
    expect(topicLabel({ domain: "Эссе" })).toBe("Эссе");
  });

  it("освоение: темы без повторений — в конце и с reviewed = 0, пассажи одного типа — одна тема", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const q = { id: "a", domain: "Algebra", stem: "?", choices: ["a", "b"], answer: "A", explanation: "" };
    const { cards } = addCards([], {}, [q, { ...q, id: "b", domain: "Advanced Math" }], { source: "mock", exam: "sat" }, now);
    const ielts = addCards([], {}, [{ ...q, id: "r1", domain: "Passage 1", skill: "Matching headings" }, { ...q, id: "r2", domain: "Passage 3", skill: "Matching headings" }], { source: "mock", exam: "ielts" }, now).cards;
    const m = mastery([answerCard(cards[0], true, now), cards[1], ...ielts], now);
    expect(m[0]).toMatchObject({ domain: "Algebra", reviewed: 1 });
    expect(m.find((x) => x.domain === "Advanced Math")).toMatchObject({ reviewed: 0, score: 0 });
    expect(m.find((x) => x.domain === "Matching headings")).toMatchObject({ exam: "ielts", cards: 2 });
  });
});
