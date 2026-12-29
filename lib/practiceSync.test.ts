import { describe, expect, it } from "vitest";
import { AGAIN, GOOD } from "./fsrs";
import { newDeck, pkey, rateCard, studyDay, type CardProgress, type FlashDay } from "./flashcards";
import { afterSent, applyPractice, isEmptyPractice, practiceOf, prunePractice, type PracticeFields } from "./practiceSync";
import { addCards, answerCard, MAX_CARDS } from "./reviewCards";
import { mergePractice } from "./stateMerge";

const NOW = new Date("2026-12-20T10:00:00+05:00");
const LATER = new Date("2026-12-20T10:05:00+05:00");
const deck = newDeck("Колода", [{ id: "a", front: "one", back: "1" }, { id: "b", front: "two", back: "2" }], "manual", NOW);
const q = { id: "q1", domain: "Algebra", stem: "2+2?", choices: ["3", "4"], answer: "B", explanation: "" };

function rate(server: PracticeFields, pending: PracticeFields, cardId: string, r: 1 | 3, at: Date): PracticeFields {
  const view = mergePractice(server, pending);
  const card = deck.cards.find((c) => c.id === cardId)!;
  const res = rateCard(deck, card, view.flash ?? {}, view.flashDays ?? {}, r, at);
  const d = studyDay(at);
  return { ...pending, flash: { ...pending.flash, [pkey(deck.id, cardId)]: res.progress[pkey(deck.id, cardId)] }, flashDays: { ...pending.flashDays, [d]: res.days[d] } };
}

describe("практика в приложении: ожидающее и аккаунт", () => {
  it("ответы с телефона уходят в аккаунт, не затирая чужие поля и ответы сайта", () => {
    const server = { myPrograms: ["p1"], flash: { "x:1": { stability: 3, difficulty: 5, dueAt: NOW.toISOString(), lastReviewAt: NOW.toISOString(), reps: 1, lapses: 0, state: "review" } as CardProgress } };
    let pending: PracticeFields = { flashDecks: [deck] };
    pending = rate(practiceOf(server), pending, "a", GOOD, NOW);
    pending = rate(practiceOf(server), pending, "b", AGAIN, LATER);
    const out = applyPractice(server, pending);
    expect(out.myPrograms).toEqual(["p1"]);
    const flash = out.flash as Record<string, CardProgress>;
    expect(Object.keys(flash).sort()).toEqual([pkey(deck.id, "a"), pkey(deck.id, "b"), "x:1"].sort());
    expect((out.flashDays as Record<string, FlashDay>)[studyDay(NOW)]).toMatchObject({ n: 2, newBy: { [deck.id]: 2 } });
    // После отправки аккаунт знает всё — ждать нечего.
    expect(isEmptyPractice(prunePractice(practiceOf(out), pending))).toBe(true);
  });

  it("более поздний ответ сайта важнее раннего ответа с телефона", () => {
    const pending = rate({}, { flashDecks: [deck] }, "a", AGAIN, NOW);
    const siteLater = rateCard(deck, deck.cards[0], {}, {}, GOOD, LATER);
    const server: PracticeFields = { flashDecks: [deck], flash: siteLater.progress, flashDays: siteLater.days };
    const merged = mergePractice(server, pending);
    expect(merged.flash![pkey(deck.id, "a")].state).toBe("review");
    expect(prunePractice(server, pending).flash).toEqual({});
  });

  it("удалённая колода уносит свой прогресс и не возвращается", () => {
    const server: PracticeFields = { flashDecks: [deck], flash: rateCard(deck, deck.cards[0], {}, {}, GOOD, NOW).progress };
    const out = applyPractice(server as Record<string, unknown>, { removed: [deck.id] });
    expect(out.flashDecks).toEqual([]);
    expect(out.flash).toEqual({});
    expect(out.removed).toEqual([deck.id]);
    expect(prunePractice(practiceOf(out), { removed: [deck.id] }).removed).toEqual([]);
  });

  it("карточки ошибок: ответ на телефоне новее, новые из моков добавляются, лимит соблюдается", () => {
    const { cards, texts } = addCards([], {}, [q], { source: "mock", exam: "sat" }, NOW);
    const answered = answerCard(cards[0], true, LATER);
    const server: PracticeFields = { cards };
    const merged = mergePractice(server, { cards: [answered] });
    expect(merged.cards![0].reps).toBe(1);
    expect(prunePractice({ cards: [answered] }, { cards: [answered] }).cards).toEqual([]);
    // Сверх лимита — убираются самые выученные, как при добавлении на сайте.
    const many = addCards([], texts, Array.from({ length: MAX_CARDS + 5 }, (_, i) => ({ ...q, id: `m${i}` })), { source: "mock", exam: "sat" }, NOW).cards;
    expect(many.length).toBe(MAX_CARDS);
    const extra = addCards([], {}, Array.from({ length: 5 }, (_, i) => ({ ...q, id: `n${i}` })), { source: "lesson", exam: "other" }, LATER).cards;
    expect((applyPractice({ cards: many }, { cards: extra }).cards as unknown[]).length).toBe(MAX_CARDS);
  });

  it("ошибка, добавленная по устаревшей копии, не сбрасывает уже повторённую карточку", () => {
    const { cards } = addCards([], {}, [q], { source: "mock", exam: "sat" }, NOW);
    const answered = answerCard(cards[0], true, NOW);
    const readded = addCards([], {}, [q], { source: "mock", exam: "sat" }, LATER).cards;
    const out = applyPractice({ cards: [answered] }, { cards: readded });
    expect((out.cards as typeof cards)[0].reps).toBe(1);
    expect(prunePractice({ cards: [answered] }, { cards: readded }).cards).toEqual([]);
  });

  it("после отправки остаётся только то, что изменилось за время отправки", () => {
    const snap = rate({}, {}, "a", GOOD, NOW);
    const cur = rate({}, snap, "b", GOOD, LATER);
    const sent = mergePractice({}, snap);
    const left = afterSent(sent, snap, cur);
    expect(Object.keys(left.flash ?? {})).toEqual([pkey(deck.id, "b")]);
    expect(left.flashDays![studyDay(NOW)].n).toBe(2);
  });

  it("учёт дня: максимум с двух устройств, покрытое аккаунтом не ждёт", () => {
    const d = studyDay(NOW);
    const mine: PracticeFields = { flashDays: { [d]: { n: 3, newBy: { x: 3 }, revBy: {} } } };
    expect(prunePractice({ flashDays: { [d]: { n: 5, newBy: { x: 3 }, revBy: {} } } }, mine).flashDays).toEqual({});
    expect(Object.keys(prunePractice({ flashDays: { [d]: { n: 5, newBy: { x: 1 }, revBy: {} } } }, mine).flashDays ?? {})).toEqual([d]);
    expect(practiceOf({ flash: [], cards: {} })).toMatchObject({ flash: undefined, cards: undefined });
  });
});
