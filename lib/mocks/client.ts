"use client";

import { load, update, type MockHistoryItem } from "@/lib/clientStore";
import type { Exam, Mode, MockResult, Passage, PublicQuestion, Section } from "./types";
import { completeStep, type FullMock, type FullSection, type FullStep } from "./fullMock";

// Клиентская часть моков: активная попытка в localStorage (каждый ответ сохраняется сразу),
// результаты и история.

export interface AttemptPayload {
  token: string;
  attemptId: string;
  module: number;
  totalModules: number;
  durationSec: number;
  deadlineAt: number | null;
  serverNow: number;
  questions: PublicQuestion[];
  passages?: Passage[];
  writing?: {
    task1: { title: string; minutes: number; minWords: number; prompt: string; chart: { unit: string; series: string[]; categories: { label: string; values: number[] }[] } };
    task2: { title: string; minutes: number; minWords: number; prompt: string };
  };
  /** ID заданий Writing (чтобы в следующий раз дать другую тему). */
  taskIds?: string[];
  /** IELTS Listening: части с записью (или репликами для голоса браузера), без текста и ответов. */
  listening?: import("./listening").ListeningPayload;
}

export interface ActiveAttempt {
  exam: Exam;
  section: Section;
  mode: Mode;
  att: AttemptPayload;
  receivedAt: number;
  answers: Record<string, string>;
  times: Record<string, number>;
  flags: string[];
  /** Зачёркнутые варианты по вопросам (только для себя, на сервер не уходят). */
  struck?: Record<string, string[]>;
  cur: number;
  /** Лёгкий режим: оставшееся время (мягкий таймер, можно паузу). */
  lightRemaining: number;
  essays?: { task1: string; task2: string };
  /** Часть мока (нет — полный мок). */
  scope?: import("./scope").MockScope;
  /** IELTS Listening: какая часть звучит, где остановились (лёгкий режим продолжает после перезагрузки), когда закончилась запись. */
  listen?: ListenState;
  /** Полный мок: ID и шаг (lib/mocks/fullMock.ts). */
  full?: { id: string; step: number };
}

export interface ListenState {
  part: number;
  pos: Record<string, number>;
  /** Хард-режим: запись запущена (после проверки звука). */
  started?: boolean;
  /** Когда закончилась запись последней части (мс) — с этого момента 2 минуты на проверку. */
  doneAt?: number | null;
}

const ACTIVE = "unihelper:attempt";
const RESULT = "unihelper:result:";

export function loadActive(): ActiveAttempt | null {
  try {
    return JSON.parse(localStorage.getItem(ACTIVE) || "null");
  } catch {
    return null;
  }
}
export function saveActive(a: ActiveAttempt | null) {
  try {
    if (a) localStorage.setItem(ACTIVE, JSON.stringify(a));
    else localStorage.removeItem(ACTIVE);
  } catch {}
}

export type StoredResult =
  | { kind: "test"; result: MockResult; finishedAt: string }
  | { kind: "writing"; result: WritingResult; finishedAt: string; mode: Mode }
  | { kind: "interrupted"; attemptId: string; exam: Exam; section: Section; review?: MockResult["review"]; transcripts?: MockResult["transcripts"]; finishedAt: string };

export interface WritingCriterion { name: string; band: number; quotes: string[]; comment: string }
export interface WritingResult {
  attemptId: string;
  /** Свои слова — без фрагментов, переписанных из задания (они не засчитываются). */
  counts: { task1: number; task2: number };
  /** Сколько слов переписано из задания (старые результаты — без поля). */
  copied?: { task1: number; task2: number };
  minWords: { task1: number; task2: number };
  ai: boolean;
  /** Оценка ИИ закрыта тарифом (Free без попытки за UniCoins): показать «в Pro», а не «недоступна». */
  pro?: boolean;
  limit?: boolean;
  error?: string;
  /** rules — официальные правила IELTS, которые применил код (потолки и пометки), lib/writingRules. */
  task1?: { criteria: WritingCriterion[]; overallLow: number; overallHigh: number; tips: string[]; rules?: string[] } | null;
  task2?: { criteria: WritingCriterion[]; overallLow: number; overallHigh: number; tips: string[]; rules?: string[] } | null;
  texts?: { task1: string; task2: string };
  /** Тексты заданий — для разбора по правилам (переписанное из задания). */
  prompts?: { task1: string; task2: string };
}

export function saveResult(id: string, r: StoredResult) {
  try {
    localStorage.setItem(RESULT + id, JSON.stringify(r));
  } catch {}
}
/** Все сохранённые на этом устройстве результаты моков (для карточек повторения). */
export function allResults(): StoredResult[] {
  const out: StoredResult[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(RESULT)) continue;
      const r = JSON.parse(localStorage.getItem(k) || "null") as StoredResult | null;
      if (r) out.push(r);
    }
  } catch {}
  return out;
}

export function loadResult(id: string): StoredResult | null {
  try {
    return JSON.parse(localStorage.getItem(RESULT + id) || "null");
  } catch {
    return null;
  }
}

export function pushHistory(item: MockHistoryItem, seen: string[] = []) {
  update((s) => ({
    mocks: [...(s.mocks ?? []).filter((m) => m.attemptId !== item.attemptId), item],
    seenQuestions: [...new Set([...(s.seenQuestions ?? []), ...seen])].slice(-3000),
  }));
}

// ───── Полный мок (lib/mocks/fullMock.ts): состояние в store.fullMocks — синхронизируется с аккаунтом ─────

export function saveFull(f: FullMock) {
  update((s) => ({ fullMocks: [...(s.fullMocks ?? []).filter((x) => x.id !== f.id), f].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).slice(-20) }));
}
export function getFull(id: string): FullMock | null {
  return load().fullMocks?.find((f) => f.id === id) ?? null;
}
/** Секция полного мока закончена (или прервана) — записать баллы и время. */
export function recordFullStep(id: string, section: FullSection, rec: Omit<FullStep, "section" | "status"> & { status: "done" | "interrupted" }) {
  const f = getFull(id);
  if (f) saveFull(completeStep(f, section, rec));
}

export function seenQuestions(): string[] {
  return load().seenQuestions ?? [];
}

export const SECTION_TITLE: Record<Section, string> = {
  math: "SAT · Math",
  rw: "SAT · Reading & Writing",
  reading: "IELTS · Reading",
  writing: "IELTS · Writing",
  listening: "IELTS · Listening",
};

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Открыта ли страница внутри Telegram (мини-приложение). Сам скрипт Telegram может быть загружен и вне его. */
export function inTelegram(): boolean {
  if (typeof window === "undefined") return false;
  const wa = (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp;
  let flag = false;
  try {
    flag = sessionStorage.getItem("uh-tg") === "1";
  } catch {}
  return Boolean(wa?.initData) || flag || /Telegram/i.test(navigator.userAgent);
}

/** Хард-режим недоступен на телефоне и в Telegram: там уведомления дают ложные срабатывания. */
export function hardModeAvailable(): boolean {
  if (typeof window === "undefined") return false;
  const tg = inTelegram();
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return !tg && !coarse && !mobile && Boolean(document.documentElement.requestFullscreen);
}

export function deviceInfo() {
  return {
    telegram: inTelegram(),
    coarse: window.matchMedia?.("(pointer: coarse)").matches ?? false,
  };
}
