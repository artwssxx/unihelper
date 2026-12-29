import type { CardSource, ReviewCard } from "@/lib/reviewCards";
import { loadResult, storedResultIds } from "~/features/mocks/api";

/**
 * Ошибки из моков, пройденных в приложении (разборы хранятся на телефоне), — как syncMockMistakes на сайте:
 * каждый неверный вопрос с условием, правильным ответом и объяснением (их уже показали в разборе после модуля).
 */
export async function phoneMistakes(): Promise<{ exam: ReviewCard["exam"]; items: CardSource[] }[]> {
  const groups: { exam: ReviewCard["exam"]; items: CardSource[] }[] = [];
  for (const id of await storedResultIds()) {
    const r = await loadResult(id);
    if (!r || r.kind !== "test") continue;
    const wrong = (r.result.review ?? []).filter((q) => !q.correct);
    if (!wrong.length) continue;
    groups.push({
      exam: r.result.exam,
      items: wrong.map((q) => ({ id: q.id, domain: q.domain, skill: q.skill, stem: q.stem, passage: q.passage, choices: q.choices, answer: q.answer, explanation: q.explanation })),
    });
  }
  return groups;
}
