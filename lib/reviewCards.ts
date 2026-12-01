// Повторение ошибок: вопросы, где ученик ошибся в моках и мини-тестах уроков, становятся карточками с расписанием FSRS
// (в интерфейсе — «по расписанию повторений», без названия алгоритма).
// Карточка хранит условие, правильный ответ и объяснение — их показывают уже после завершения модуля или урока,
// поэтому ответы не уходят на клиент раньше времени. Идея и алгоритм — из IHT LMS (с разрешения автора).

import { AGAIN, GOOD, newItem, recallNow, review, type FsrsState } from "./fsrs";
import { DOMAIN_LABEL } from "./mocks/labels";
import type { QuizQuestion } from "./quiz";

export interface ReviewCard extends FsrsState {
  id: string; // id вопроса
  source: "mock" | "lesson";
  exam: "sat" | "ielts" | "other";
  domain: string;
  skill?: string;
  stem: string;
  passageRef?: string; // ключ текста в cardTexts (длинные тексты храним один раз)
  choices?: string[];
  answer: string;
  explanation: string;
  /** Вопрос урока другого типа (порядок, пары, пропуски…) целиком — проверяется как в уроке (lib/quiz.ts). */
  quiz?: QuizQuestion;
  addedAt: string;
  updatedAt: string;
}
export interface CardSource { id: string; domain: string; skill?: string; stem: string; passage?: string; choices?: string[]; answer: string; explanation: string; quiz?: QuizQuestion }

export const MAX_CARDS = 150;
export const SESSION_SIZE = 15;

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
};

/** Добавить ошибки как новые карточки (уже известные не трогаем). Возвращает новые списки карточек и текстов. */
export function addCards(
  cards: ReviewCard[], texts: Record<string, string>, items: CardSource[], meta: { source: ReviewCard["source"]; exam: ReviewCard["exam"] }, now = new Date(),
): { cards: ReviewCard[]; texts: Record<string, string>; added: number } {
  const known = new Set(cards.map((c) => c.id));
  const next = [...cards];
  const t = { ...texts };
  let added = 0;
  for (const q of items) {
    if (known.has(q.id) || !q.stem || !q.answer) continue;
    let passageRef: string | undefined;
    if (q.passage) {
      passageRef = hash(q.passage);
      t[passageRef] = q.passage.slice(0, 8000);
    }
    next.push({ ...newItem(now), id: q.id, ...meta, domain: q.domain || "Другое", skill: q.skill, stem: q.stem.slice(0, 2000), passageRef, choices: q.choices?.slice(0, 6), answer: q.answer, explanation: (q.explanation ?? "").slice(0, 1500), ...(q.quiz ? { quiz: q.quiz } : {}), addedAt: now.toISOString(), updatedAt: now.toISOString() });
    known.add(q.id);
    added++;
  }
  // Сверх лимита убираем самые выученные (дольше всех не нужны), потом самые старые.
  const kept = next.length > MAX_CARDS ? [...next].sort((a, b) => recallNow(a, now) - recallNow(b, now) || b.addedAt.localeCompare(a.addedAt)).slice(0, MAX_CARDS) : next;
  const refs = new Set(kept.map((c) => c.passageRef).filter(Boolean) as string[]);
  return { cards: kept, texts: Object.fromEntries(Object.entries(t).filter(([k]) => refs.has(k))), added };
}

/** Подпись экзамена карточки. */
export const examLabel = (e: ReviewCard["exam"]) => (e === "other" ? "Уроки" : e === "sat" ? "SAT" : "IELTS");

/**
 * Тема карточки для подписи — как в разборе мока: домены SAT — из DOMAIN_LABEL, у IELTS Reading тема — тип вопроса
 * (в моке домен — «Passage 1/2/3», это не тема), без типа — просто «IELTS Reading».
 */
export function topicLabel(c: Pick<ReviewCard, "domain" | "skill">): string {
  if (/^Passage \d+$/.test(c.domain)) return c.skill?.trim() || "IELTS Reading";
  return DOMAIN_LABEL[c.domain] ?? c.domain;
}

/** Карточки к повторению сейчас: сначала самые просроченные. */
export const dueCards = (cards: ReviewCard[], now = new Date()) => cards.filter((c) => Date.parse(c.dueAt) <= now.getTime()).sort((a, b) => a.dueAt.localeCompare(b.dueAt));

const norm = (s: string) => s.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").replace(/^(the|a|an) /, "");
/** Проверка ответа как в движке моков: буква варианта, число (запятая тоже) или текст без регистра и артикля. */
export function checkAnswer(c: Pick<ReviewCard, "answer" | "choices">, given: string): boolean {
  if (!given.trim()) return false;
  if (c.choices?.length) return given.trim().toUpperCase() === c.answer.trim().toUpperCase();
  const num = Number(c.answer.replace(",", "."));
  if (Number.isFinite(num) && /^-?[\d.,/]+$/.test(c.answer.trim())) {
    const g = given.replace(",", ".").replace("−", "-").trim();
    const v = g.includes("/") ? Number(g.split("/")[0]) / Number(g.split("/")[1]) : Number(g);
    return Number.isFinite(v) && Math.abs(v - num) < 1e-6;
  }
  return c.answer.split(/\s+or\s+|\s*\/\s*|\s*;\s*/i).map(norm).includes(norm(given));
}

/** Ответ на карточку: верно — «хорошо», ошибка — «снова». */
export function answerCard(c: ReviewCard, correct: boolean, now = new Date()): ReviewCard {
  return { ...c, ...review(c, correct ? GOOD : AGAIN, now), updatedAt: now.toISOString() };
}

/**
 * Освоение тем: удержится ли тема в памяти через неделю — средняя вероятность по карточкам, из 100.
 * domain — подпись темы (topicLabel); reviewed — сколько карточек уже повторяли (0 — оценки ещё нет).
 */
export function mastery(cards: ReviewCard[], now = new Date()): { domain: string; exam: ReviewCard["exam"]; cards: number; due: number; score: number; reviewed: number }[] {
  const by = new Map<string, ReviewCard[]>();
  for (const c of cards) {
    const k = `${c.exam}|${topicLabel(c)}`;
    by.set(k, [...(by.get(k) ?? []), c]);
  }
  return [...by.entries()]
    .map(([k, list]) => ({
      exam: k.split("|")[0] as ReviewCard["exam"], domain: k.slice(k.indexOf("|") + 1), cards: list.length,
      due: list.filter((c) => Date.parse(c.dueAt) <= now.getTime()).length,
      score: Math.round((list.reduce((a, c) => a + recallNow(c, now, 7), 0) / list.length) * 100),
      reviewed: list.filter((c) => c.lastReviewAt).length,
    }))
    // Сначала темы, которые уже повторяли (слабые — выше), потом ещё не начатые.
    .sort((a, b) => Number(!a.reviewed) - Number(!b.reviewed) || a.score - b.score);
}

/** Когда следующее повторение (для подписи после сессии). */
export function nextDue(cards: ReviewCard[], now = new Date()): string | null {
  const future = cards.map((c) => c.dueAt).filter((d) => Date.parse(d) > now.getTime()).sort();
  return future[0] ?? null;
}
