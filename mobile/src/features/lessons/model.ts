import { COURSES, LESSONS, type Course, type Lesson } from "@/lib/content/lessons";
import { lessonPassed } from "@/lib/certificates";
import { mergeNotes, patchNote, type LessonNote, type LessonNotes } from "@/lib/lessonNotes";
import { LIMITS } from "@/lib/plans";
import { addCards, type CardSource, type ReviewCard } from "@/lib/reviewCards";
import { patchMe, saveData, useData, type UserData } from "~/lib/data";
import type { Theme } from "~/theme/tokens";
import type { LessonGlyph } from "./glyphs";

// Уроки в приложении: каталог — из /api/content (правки админки), пока его нет — из кода (как useContent у сайта).
// Прогресс (store.lessons), заметки (store.lessonNotes) и карточки ошибок (store.cards) — те же поля аккаунта, что у сайта.
// Записи идут по очереди: каждая берёт свежие данные с сервера, правит своё и сохраняет (saveData) —
// две быстрые правки подряд не затирают друг друга.

export type Progress = Record<string, { watched: boolean; quizScore?: number }>;
type Raw = Record<string, unknown>;
type LessonUser = { lessons?: Progress; lessonNotes?: LessonNotes; cards?: ReviewCard[]; cardTexts?: Record<string, string> };

export function useLessons() {
  const { me, content, loading } = useData();
  const fromServer = (content as { lessons?: Lesson[] } | null)?.lessons;
  const d = (me?.data ?? null) as (LessonUser & Raw) | null;
  return {
    ready: Boolean(me),
    loading,
    /** Каталог уроков уже пришёл с сервера (до этого — уроки из кода). */
    synced: Array.isArray(fromServer) && fromServer.length > 0,
    lessons: Array.isArray(fromServer) && fromServer.length ? fromServer : LESSONS,
    courses: COURSES,
    progress: (d?.lessons ?? {}) as Progress,
    notes: (d?.lessonNotes ?? {}) as LessonNotes,
    cards: (Array.isArray(d?.cards) ? d.cards : []) as ReviewCard[],
    mocks: me?.data.mocks ?? [],
    /** Уроки Pro открыты (тариф — с сервера, как у сайта LIMITS[plan].proLessons). */
    proLessons: LIMITS[me?.plan === "pro" ? "pro" : "free"].proLessons,
    pro: me?.plan === "pro",
  };
}

export const passed = (l: Lesson, progress: Progress) => lessonPassed(l, progress);
export const hasQuiz = (l: Lesson) => l.quiz.length + (l.questions?.length ?? 0) > 0;

/** Рекомендации по слабым темам последнего мока — как на сайте (lessonsForDomainsIn). */
export function recommended(lessons: Lesson[], mocks: UserData["mocks"]): Lesson[] {
  const last = [...(mocks ?? [])].filter((m) => m.status === "completed" && m.weakDomains?.length).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  const out: Lesson[] = [];
  for (const dm of last?.weakDomains ?? []) for (const l of lessons) if (l.domains.includes(dm) && !out.includes(l)) out.push(l);
  return out.slice(0, 3);
}

/** Вид темы курса: значок и тон эмали. */
export function topicLook(topic: Course["topic"] | undefined): { glyph: LessonGlyph; tone: "blue" | "orange" } {
  if (topic === "SAT Math") return { glyph: "math", tone: "blue" };
  if (topic === "SAT Reading & Writing") return { glyph: "text", tone: "blue" };
  if (topic === "IELTS") return { glyph: "book", tone: "orange" };
  return { glyph: "pen", tone: "orange" };
}
export const toneColors = (tone: "blue" | "orange", t: Theme) => (tone === "blue" ? t.cardBlue : t.cardOrange);

/** Экзамен урока для карточек повторения — как у сайта (по id курса). */
export const examOf = (l: Lesson): ReviewCard["exam"] => (l.courseId.startsWith("ielts") ? "ielts" : l.courseId.startsWith("sat") ? "sat" : "other");

// ── Запись ──

let chain: Promise<unknown> = Promise.resolve();
function queue(patch: (d: Raw) => Raw): Promise<boolean> {
  const run = chain.then(() => saveData(patch), () => saveData(patch));
  chain = run.catch(() => false);
  return run;
}
/** Сразу на экране (до ответа сервера) и затем в аккаунт. */
function write(patch: (d: Raw) => Raw): Promise<boolean> {
  patchMe((d) => patch(d as unknown as Raw) as unknown as UserData);
  return queue(patch);
}

const withProgress = (id: string, p: Partial<Progress[string]>) => (d: Raw): Raw => {
  const cur = (d.lessons ?? {}) as Progress;
  const prev: Partial<Progress[string]> = cur[id] ?? {};
  return { ...d, lessons: { ...cur, [id]: { watched: false, ...prev, ...p } } };
};

/** «Конспект прочитан» — как setProgress у сайта. */
export const setWatched = (id: string, watched: boolean) => write(withProgress(id, { watched }));

/**
 * Итог мини-теста: балл урока и ошибки — в карточки повторения (addCards, источник «урок»), одной записью.
 * Карточки хранят условие, правильный ответ и разбор — их сервер отдал уже после проверки.
 */
export function saveQuiz(lesson: Lesson, score: number, mistakes: CardSource[]) {
  return write((d) => {
    const next = withProgress(lesson.id, { quizScore: score })(d);
    if (!mistakes.length) return next;
    const r = addCards((Array.isArray(d.cards) ? d.cards : []) as ReviewCard[], (d.cardTexts ?? {}) as Record<string, string>, mistakes, { source: "lesson", exam: examOf(lesson) });
    return r.added ? { ...next, cards: r.cards, cardTexts: r.texts } : next;
  });
}

/**
 * Заметка урока: меняем свою копию (patchNote ставит updatedAt), в аккаунт — слиянием по updatedAt (mergeNotes):
 * если с другого устройства пришла более свежая запись этого урока, она не затирается.
 */
export function saveNote(id: string, local: LessonNotes, patch: Partial<Omit<LessonNote, "updatedAt">>) {
  const note = patchNote(local, id, patch)[id];
  return write((d) => ({ ...d, lessonNotes: mergeNotes((d.lessonNotes ?? {}) as LessonNotes, { [id]: note }) }));
}
