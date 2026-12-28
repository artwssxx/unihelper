import type { Stored } from "./clientStore";
import { mergeNotes } from "./lessonNotes";
import { cleanSpeaking } from "./speakingHistory";

// Слияние данных ученика: браузер + аккаунт. Ничего не теряем:
// истории и списки объединяем, для профиля берём аккаунт, если он там есть.
/** По id; при совпадении берём более свежую запись целиком (поля разных версий не смешиваем). */
const newest = <T extends { updatedAt: string }>(a: T[] = [], b: T[] = [], key: (x: T) => string) => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) {
    const cur = m.get(key(x));
    if (!cur || x.updatedAt > cur.updatedAt) m.set(key(x), x);
  }
  return [...m.values()];
};

const byKey = <T,>(a: T[] = [], b: T[] = [], key: (x: T) => string) => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) m.set(key(x), { ...(m.get(key(x)) ?? {}), ...x });
  return [...m.values()];
};

type FlashMap = NonNullable<Stored["flash"]>;
type DaysMap = NonNullable<Stored["flashDays"]>;
/** Прогресс карточки — с более поздним ответом. */
function mergeFlash(a: FlashMap, b: FlashMap): FlashMap {
  const out: FlashMap = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || (v.lastReviewAt ?? "") > (out[k].lastReviewAt ?? "")) out[k] = v;
  return out;
}
/** Учёт дня — максимум с двух устройств (лимиты новых не превышаются). */
function mergeDays(a: DaysMap, b: DaysMap): DaysMap {
  const out: DaysMap = { ...a };
  const max = (x: Record<string, number> = {}, y: Record<string, number> = {}) => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, Math.max(x[k] ?? 0, y[k] ?? 0)]));
  for (const [d, v] of Object.entries(b)) out[d] = out[d] ? { n: Math.max(out[d].n, v.n), newBy: max(out[d].newBy, v.newBy), revBy: max(out[d].revBy, v.revBy) } : v;
  return Object.fromEntries(Object.keys(out).sort().slice(-120).map((k) => [k, out[k]]));
}

/**
 * preferLocal — в браузере есть изменения, которые ещё не дошли до аккаунта (сохранили и сразу обновили
 * страницу): тогда профиль, контакты и портфолио берём из браузера, иначе — из аккаунта.
 */
export function mergeStates(local: Stored, remote: Stored, preferLocal = false): Stored {
  const l = local.demo?.active ? {} : local; // демо в аккаунт не переносим
  // Данные, восстановленные сервером из запасных источников (анкета из таблицы profiles после потери user_state), —
  // только запасной вариант: что есть в браузере, важнее. После слияния пометка уходит.
  const restored = Boolean(remote._restored);
  const pick = <K extends keyof Stored>(k: K): Stored[K] => (preferLocal || restored ? l[k] ?? remote[k] : remote[k] ?? l[k]);
  const removed = [...new Set([...(remote.removed ?? []), ...(l.removed ?? [])])].slice(-300);
  const alive = <T extends { id: string }>(xs: T[] | undefined) => xs?.filter((x) => !removed.includes(x.id));
  return {
    ...l,
    ...remote,
    profile: pick("profile"),
    contact: pick("contact"),
    profileId: pick("profileId"),
    myPrograms: [...new Set([...(remote.myPrograms ?? []), ...(l.myPrograms ?? [])])],
    roadmap: { ...(l.roadmap ?? {}), ...(remote.roadmap ?? {}) },
    customSteps: byKey(remote.customSteps, l.customSteps, (x) => x.id),
    mocks: byKey(remote.mocks, l.mocks, (x) => x.attemptId),
    events: { ...(l.events ?? {}), ...(remote.events ?? {}) },
    lessons: { ...(l.lessons ?? {}), ...(remote.lessons ?? {}) },
    lessonNotes: remote.lessonNotes || l.lessonNotes ? mergeNotes(remote.lessonNotes, l.lessonNotes) : undefined,
    essays: byKey(remote.essays, l.essays, (x) => x.id),
    removed: removed.length ? removed : undefined,
    cards: remote.cards || l.cards ? newest(remote.cards, l.cards, (x) => x.id) : undefined,
    cardTexts: remote.cardTexts || l.cardTexts ? { ...(l.cardTexts ?? {}), ...(remote.cardTexts ?? {}) } : undefined,
    activities: remote.activities || l.activities ? alive(newest(remote.activities, l.activities, (x) => x.id)) : undefined,
    essayDocs: remote.essayDocs || l.essayDocs ? alive(newest(remote.essayDocs, l.essayDocs, (x) => x.id)) : undefined,
    practice: remote.practice || l.practice
      ? { entries: newest(remote.practice?.entries, l.practice?.entries, (x) => x.day).sort((x, y) => x.day.localeCompare(y.day)).slice(-60), ideas: [...new Set([...(remote.practice?.ideas ?? []), ...(l.practice?.ideas ?? [])])].slice(-40) }
      : undefined,
    flashDecks: remote.flashDecks || l.flashDecks ? alive(newest(remote.flashDecks, l.flashDecks, (x) => x.id)) : undefined,
    flash: remote.flash || l.flash ? mergeFlash(remote.flash ?? {}, l.flash ?? {}) : undefined,
    flashDays: remote.flashDays || l.flashDays ? mergeDays(remote.flashDays ?? {}, l.flashDays ?? {}) : undefined,
    // Speaking: только баллы; старые записи и записи с другого устройства приводим к одной форме (lib/speakingHistory.ts).
    speaking: remote.speaking || l.speaking ? cleanSpeaking([remote.speaking, l.speaking].flatMap((x) => (Array.isArray(x) ? x : []))) : undefined,
    scores: byKey(remote.scores, l.scores, (x) => x.id),
    portfolio: pick("portfolio"),
    role: pick("role"),
    matchSnap: pick("matchSnap"),
    // Дневник — более свежий снимок.
    diary: [l.diary, remote.diary].filter(Boolean).sort((a, b) => (b!.fetchedAt).localeCompare(a!.fetchedAt))[0],
    seenQuestions: [...new Set([...(remote.seenQuestions ?? []), ...(l.seenQuestions ?? [])])].slice(-3000),
    customUnis: byKey(remote.customUnis, l.customUnis, (x) => x.id),
    demo: undefined,
    _restored: undefined,
  };
}
