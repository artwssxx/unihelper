"use client";

// Ошибки из моков (результаты на этом устройстве) и мини-тестов уроков → карточки повторения.

import { update } from "./clientStore";
import { allResults } from "./mocks/client";
import { addCards, type CardSource, type ReviewCard } from "./reviewCards";

/** Добавить в карточки все ошибки из сохранённых результатов моков. Возвращает, сколько добавлено. */
export function syncMockMistakes(): number {
  let total = 0;
  const groups: { exam: ReviewCard["exam"]; items: CardSource[] }[] = [];
  for (const r of allResults()) {
    if (r.kind !== "test") continue;
    const wrong = r.result.review.filter((q) => !q.correct);
    if (wrong.length) groups.push({ exam: r.result.exam, items: wrong.map((q) => ({ id: q.id, domain: q.domain, skill: q.skill, stem: q.stem, passage: q.passage, choices: q.choices, answer: q.answer, explanation: q.explanation })) });
  }
  if (!groups.length) return 0;
  update((s) => {
    let cards = s.cards ?? [];
    let texts = s.cardTexts ?? {};
    for (const g of groups) {
      const r = addCards(cards, texts, g.items, { source: "mock", exam: g.exam });
      cards = r.cards;
      texts = r.texts;
      total += r.added;
    }
    return total ? { cards, cardTexts: texts } : {};
  });
  return total;
}

/** Ошибки мини-теста урока. */
export function addLessonMistakes(exam: ReviewCard["exam"], items: CardSource[]) {
  if (!items.length) return;
  update((s) => {
    const r = addCards(s.cards ?? [], s.cardTexts ?? {}, items, { source: "lesson", exam });
    return r.added ? { cards: r.cards, cardTexts: r.texts } : {};
  });
}
