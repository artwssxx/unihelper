"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/clientStore";
import { BUILTIN_DECKS } from "@/lib/flashDecks";
import type { Deck } from "@/lib/flashcards";
import { useContent } from "@/lib/useContent";

const T0 = "2026-11-30T00:00:00.000Z";

/** Все колоды ученика: готовые, карточки уроков (из контента) и свои. */
export function useDecks(): { builtin: Deck[]; lessons: Deck[]; mine: Deck[]; all: Deck[] } {
  const store = useStore();
  const { lessons } = useContent();
  return useMemo(() => {
    const fromLessons: Deck[] = lessons
      .filter((l) => l.cards?.length)
      .map((l) => ({
        id: `lesson-${l.id}`, title: l.title, topic: "Урок", description: "Карточки к уроку", source: "lesson",
        cards: l.cards!.map((c, i) => ({ id: `c${i + 1}`, ...c })), newPerDay: 20, reviewsPerDay: 150, createdAt: T0, updatedAt: T0,
      }));
    const mine = [...(store?.flashDecks ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { builtin: BUILTIN_DECKS, lessons: fromLessons, mine, all: [...BUILTIN_DECKS, ...fromLessons, ...mine] };
  }, [store?.flashDecks, lessons]);
}
