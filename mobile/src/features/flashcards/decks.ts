import { useMemo } from "react";
import type { Lesson } from "@/lib/content/lessons";
import { BUILTIN_DECKS } from "@/lib/flashDecks";
import type { Deck } from "@/lib/flashcards";
import type { PracticeFields } from "@/lib/practiceSync";
import { useData } from "~/lib/data";
import type { Theme } from "~/theme/tokens";

const T0 = "2026-11-30T00:00:00.000Z";
/** Колода для первого шага новичка (как на сайте). */
export const STARTER = "b-ielts-awl";

/** Все колоды ученика: готовые, карточки уроков (из контента сайта) и свои — как useDecks на сайте. */
export function useDecks(view: PracticeFields) {
  const { content } = useData();
  const lessons = (content as { lessons?: Lesson[] } | null)?.lessons;
  return useMemo(() => {
    const fromLessons: Deck[] = (lessons ?? [])
      .filter((l) => l.cards?.length)
      .map((l) => ({
        id: `lesson-${l.id}`, title: l.title, topic: "Урок", description: "Карточки к уроку", source: "lesson",
        cards: l.cards!.map((c, i) => ({ id: `c${i + 1}`, ...c })), newPerDay: 20, reviewsPerDay: 150, createdAt: T0, updatedAt: T0,
      }));
    const mine = [...(view.flashDecks ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { builtin: BUILTIN_DECKS, lessons: fromLessons, mine, all: [...BUILTIN_DECKS, ...fromLessons, ...mine] };
  }, [lessons, view.flashDecks]);
}

export const isOwn = (d: Deck) => d.source === "manual" || d.source === "ai";

/** Эмаль колоды: IELTS — синяя, SAT — оранжевая, остальное — ночная; свои — по названию. */
export function deckTone(d: Deck, t: Theme): [string, string] {
  if (d.topic === "IELTS") return t.cardBlue;
  if (d.topic === "SAT") return t.cardOrange;
  if (isOwn(d)) {
    const h = [...d.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
    return h === 0 ? t.cardBlue : h === 1 ? t.cardOrange : t.navy;
  }
  return t.navy;
}
