"use client";

import { useSyncExternalStore } from "react";
import type { ContactInfo } from "./profileSchema";
import type { ScoreRecord } from "./scores";
import type { SpeakingAttempt } from "./speakingHistory";
import type { Profile } from "./types";

// Пока нет входа и базы, личные данные ученика живут в localStorage.
// Всё в try/catch: в приватном окне хранилище может быть недоступно.
const KEY = "unihelper:v1";

export type StepStatus = "todo" | "doing" | "done";

export type { SpeakingAttempt } from "./speakingHistory";

export interface MockHistoryItem {
  attemptId: string;
  exam: "sat" | "ielts";
  section: "math" | "rw" | "reading" | "writing" | "listening";
  mode: "light" | "hard";
  status: "completed" | "interrupted";
  finishedAt: string;
  scoreLow?: number;
  scoreHigh?: number;
  band?: number;
  weakDomains?: string[];
  /** Часть мока (один модуль, тема, пассаж, задание): подпись; балла секции и band нет. */
  part?: string;
  /** Часть мока: верно из всего и уровень 1–9 по части. */
  raw?: { correct: number; total: number };
  level?: number;
  /** Секция полного мока (SAT или IELTS одной попыткой): ID полного мока (lib/mocks/fullMock.ts). */
  fullId?: string;
}

export interface EventRegistration {
  status: "registered" | "waitlist" | "cancelled";
  ticket: string;
  sharedFields: string[];
  at: string;
}

export type PortfolioTemplate = "minimal" | "creative" | "academic" | "bold" | "night";
export interface PortfolioBlock {
  id: string;
  type: "text" | "links" | "skills";
  title: string;
  text?: string;
  links?: { label: string; url: string }[];
  items?: string[];
}
export interface PortfolioState {
  slug: string;
  template: PortfolioTemplate;
  visibility: "draft" | "link" | "public";
  about: string;
  headline?: string;
  sections: Record<string, boolean>;
  showFields: Record<string, boolean>;
  projects: { title: string; text: string }[];
  /** Порядок разделов (встроенные и свои блоки). */
  order?: string[];
  blocks?: PortfolioBlock[];
  accent?: string;
  font?: "sans" | "serif";
  hideBadge?: boolean;
  /** Опубликовано: адрес и токен ссылки (для режима «по ссылке»). */
  published?: { url: string; at: string } | null;
}

export interface EssayVersion {
  id: string;
  prompt: string;
  text: string;
  at: string;
  feedback?: unknown;
}

export interface Stored {
  profile?: Profile;
  contact?: ContactInfo;
  profileId?: string | null;
  draft?: Partial<Profile>;
  step?: number;
  myPrograms?: string[];
  roadmap?: Record<string, StepStatus>;
  customSteps?: { id: string; title: string; month: string; track: string }[];
  mocks?: MockHistoryItem[];
  /** Полные моки (SAT: RW + Math, IELTS: L + R + W [+ S]) — шаги и баллы секций, lib/mocks/fullMock.ts. */
  fullMocks?: import("./mocks/fullMock").FullMock[];
  /** Результаты IELTS/SAT ученика (официальные или со слов) с разбором. Файлы не храним — только баллы. */
  scores?: ScoreRecord[];
  /** История силы профиля 1–100: последнее значение и дата изменения. */
  strengthHistory?: { score: number; at: string }[];
  events?: Record<string, EventRegistration>;
  lessons?: Record<string, { watched: boolean; quizScore?: number }>;
  /** Заметки к урокам, отмеченные пункты конспекта и сохранённые уроки (lib/lessonNotes.ts). Только для самого ученика. */
  lessonNotes?: import("./lessonNotes").LessonNotes;
  portfolio?: PortfolioState;
  essays?: EssayVersion[];
  /** Эссе с версиями и разборами (проверка, глубокое чтение, под программы). Заменяют старый список essays. */
  essayDocs?: import("./essayKit").EssayDoc[];
  /** Удалённые записи (id эссе и активностей): при слиянии с другим устройством они не возвращаются. */
  removed?: string[];
  /** Карточки повторения ошибок (FSRS) и общие длинные тексты к ним. */
  cards?: import("./reviewCards").ReviewCard[];
  cardTexts?: Record<string, string>;
  /** Попытки IELTS Speaking: только баллы по критериям (без аудио и расшифровок), см. lib/speakingHistory.ts. */
  speaking?: SpeakingAttempt[];
  /** Попытки симулятора интервью: только баллы 1–5 по критериям (без записей и ответов), см. lib/interviewHistory.ts. */
  interview?: import("./interviewHistory").InterviewAttempt[];
  /** Свои колоды флеш-карточек (встроенные — в коде), прогресс по карточкам (ключ «колода:карточка») и учёт дней. */
  flashDecks?: import("./flashcards").Deck[];
  flash?: Record<string, import("./flashcards").CardProgress>;
  flashDays?: Record<string, import("./flashcards").FlashDay>;
  /** Последний разбор всей заявки (оценки разделов — код, сводка — ИИ). */
  appReview?: import("./appReview").AppReview;
  /** Активности и награды в формате Common App с оценкой A–E. */
  activities?: import("./activities").ActivityItem[];
  /** Практика письма: тексты по теме дня и их оценки. */
  practice?: import("./essayKit").PracticeState;
  /** id вопросов из прошлых моков — чтобы давать новые. */
  seenQuestions?: string[];
  /** Свои вузы ученика (добавлены через подбор). */
  customUnis?: import("./types").Program[];
  /** Демо для инвесторов: вымышленный ученик и пошаговый тур. */
  demo?: { active: boolean; step: number; tour: boolean };
  /** Сервер восстановил данные из запасных источников (после потери таблицы): при слиянии браузер важнее. */
  _restored?: boolean;
  /** Дневник из eMaktab/EMIS (снимок при входе ученика; пароль не хранится). */
  diary?: import("./diary").Diary;
  /** Метки подбора с прошлого визита — показать, что изменилось после правок профиля. */
  matchSnap?: import("./matchDiff").MatchSnap;
  /** Когда ученик в прошлый раз открывал главную — для блока «Что изменилось». */
  dashSeenAt?: string;
  /** Аккаунт родителя: без своей анкеты, кабинет — /parent. */
  role?: "parent";
  /** Профориентация: ответы теста интересов RIASEC, код и выбранные по итогам направления (lib/career.ts). */
  career?: import("./career").CareerState;
  /** Занятия по таймеру учёбы (lib/studyTimer.ts): предмет, начало, минуты. Идущий таймер — только в браузере (uh-study-timer). */
  studySessions?: import("./studyTimer").StudySession[];
}

const listeners = new Set<() => void>();
// Разобранное состояние для useStore: один JSON.parse на изменение, а не на каждый компонент.
let snap: Stored | null = null;

export function load(): Stored {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Stored;
  } catch {
    return {};
  }
}

/** Флаг демо на <html> — по нему CSS не мигает экраном входа при переходах (см. AuthGate). */
function markDemo(on: boolean) {
  document.documentElement.toggleAttribute("data-demo", on);
}

function emit(next: Stored) {
  snap = next;
  markDemo(Boolean(next.demo?.active));
  listeners.forEach((l) => l());
}

const PENDING = "unihelper:pending";

/** Время последнего изменения, которое ещё не ушло в аккаунт (null — всё отправлено). */
export function pendingSince(): number | null {
  try {
    const v = Number(localStorage.getItem(PENDING));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Отметить, что изменения до момента `upTo` дошли до аккаунта. */
export function markSynced(upTo: number): void {
  try {
    const v = Number(localStorage.getItem(PENDING));
    if (v && v <= upTo) localStorage.removeItem(PENDING);
  } catch {}
}

export function save(patch: Partial<Stored>): void {
  const next = { ...load(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    localStorage.setItem(PENDING, String(Date.now()));
  } catch {
    /* хранилище недоступно — продолжаем без него */
  }
  emit(next);
}

export function update(fn: (s: Stored) => Partial<Stored>): void {
  save(fn(load()));
}

export function reset(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(PENDING);
  } catch {}
  emit({});
}

/** Подписка на любые изменения хранилища (для синхронизации с аккаунтом). */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function subscribeStore(fn: () => void): () => void {
  // Изменения из другой вкладки: сбрасываем кеш и перечитываем.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    snap = null;
    fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** Хук: актуальное состояние хранилища; null на сервере и при гидрации (как в HTML). */
export function useStore(): Stored | null {
  return useSyncExternalStore(subscribeStore, () => (snap ??= load()), () => null);
}
