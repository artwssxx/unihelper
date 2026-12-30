import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, saveData } from "~/lib/data";
import type { Active, AttemptPayload, Check, Exam, MockHistoryItem, MockResult, MockScope, NativeSection, StoredResult } from "./types";

// Моки говорят с теми же API, что и сайт (lib/mocks/client.ts, components/mock/MockRunner.tsx):
// /api/mocks/start → токен попытки и вопросы без ответов; /api/mocks/submit → следующий модуль или результат;
// /api/mocks/check → подсказка и проверка одного вопроса (только лёгкий режим). Токен попытки хранится как есть.

export class MockError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function post(path: string, body: unknown, extra?: Record<string, string>): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const res = await api(path, { method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, json };
}

export async function startAttempt(p: { exam: Exam; section: NativeSection; scope: MockScope; seen: string[]; profileId: string | null; mode?: "light" | "hard"; full?: string | null }): Promise<AttemptPayload> {
  const s = p.scope;
  const mode = p.mode ?? "light";
  let r: Awaited<ReturnType<typeof post>>;
  try {
    r = await post("/api/mocks/start", {
      exam: p.exam,
      section: p.section,
      // Хард в приложении: «полный экран» — само приложение на переднем плане (lib/mocks/hardApp.ts).
      mode,
      seen: p.seen,
      device: { telegram: false, coarse: true, app: true },
      profileId: p.profileId,
      scope: s.kind === "full" ? null : { part: s.kind, topic: s.kind === "topic" ? s.topic : null, n: s.kind === "passage" || s.kind === "task" || s.kind === "lpart" ? s.n : null },
      // Секция полного мока: сервер пишет ID полного мока в попытку (mock_attempts.parent_id).
      ...(p.full ? { full: p.full } : {}),
    }, { "x-uh-app": "1" });
  } catch {
    throw new MockError("network", "Нет связи с сервером. Проверь интернет и попробуй ещё раз.");
  }
  if (r.status === 429) throw new MockError("rate", "Слишком много попыток подряд. Подожди минуту и начни снова.");
  if (r.status === 402) throw new MockError("pro", "Хард-режим — в Pro. Или открой одну попытку за UniCoins.");
  if (r.status === 403) throw new MockError("hard", "Хард-режим сейчас недоступен. Обнови приложение или пройди мок в лёгком режиме.");
  // Listening в хард-режиме — только тест с записью; процедурный тест читает голос телефона (лёгкий режим).
  if (r.status === 409 && r.json?.error === "listening_audio_missing") throw new MockError("audio", "Записи для хард-режима Listening ещё готовятся. Пройди тест в лёгком режиме — его прочитает голос телефона.");
  const att = r.json as unknown as AttemptPayload | null;
  if (r.status >= 400 || !att?.token || !Array.isArray(att.questions) || !att.questions.length) throw new MockError("start", "Не удалось собрать мок. Попробуй ещё раз.");
  return att;
}

export type SubmitOutcome =
  | { kind: "next"; next: Pick<AttemptPayload, "token" | "module" | "totalModules" | "durationSec" | "deadlineAt" | "serverNow" | "questions"> }
  | { kind: "result"; result: MockResult }
  | { kind: "closed"; reason: "interrupted" | "already_finished" };

export async function submitAttempt(a: Active, seen: string[]): Promise<SubmitOutcome> {
  let r: Awaited<ReturnType<typeof post>>;
  try {
    // Сервер принимает время на вопрос до 10 часов и ответ до 200 знаков — ограничиваем, чтобы не получить отказ целиком.
    const times = Object.fromEntries(Object.entries(a.times).map(([k, v]) => [k, Math.max(0, Math.min(36_000, Math.round(v * 10) / 10))]));
    const answers = Object.fromEntries(Object.entries(a.answers).filter(([, v]) => v !== "").map(([k, v]) => [k, v.slice(0, 200)]));
    r = await post("/api/mocks/submit", { token: a.att.token, answers, times, seen });
  } catch {
    throw new MockError("network", "Не удалось отправить ответы. Проверь интернет — ответы сохранены.");
  }
  const j = r.json ?? {};
  if (r.status === 409 && (j.error === "interrupted" || j.error === "already_finished")) return { kind: "closed", reason: j.error };
  if (r.status >= 400) throw new MockError("submit", "Не удалось отправить ответы. Попробуй ещё раз — ответы сохранены.");
  if (j.next) return { kind: "next", next: j.next as Extract<SubmitOutcome, { kind: "next" }>["next"] };
  if (j.result) return { kind: "result", result: j.result as MockResult };
  throw new MockError("submit", "Сервер ответил непонятно. Попробуй ещё раз.");
}

export async function checkAnswer(token: string, qid: string, answer: string): Promise<Check | null> {
  try {
    const r = await post("/api/mocks/check", { token, qid, answer });
    const j = r.json as unknown as Check | null;
    return r.status < 400 && j && typeof j.correct === "boolean" ? j : null;
  } catch {
    return null;
  }
}

export async function fetchHint(token: string, qid: string): Promise<string | null> {
  try {
    const r = await post("/api/mocks/check", { token, qid, hint: true });
    return r.status < 400 && typeof r.json?.hint === "string" ? r.json.hint : null;
  } catch {
    return null;
  }
}

// ───── Хранение на телефоне ─────

const ACTIVE = "uh-mock-active-v1";
const RESULT = "uh-mock-result:";
const INDEX = "uh-mock-results";
const PENDING = "uh-mock-pending";
const KEEP_RESULTS = 40;

export async function loadActive(): Promise<Active | null> {
  try {
    const a = JSON.parse((await AsyncStorage.getItem(ACTIVE)) || "null") as Active | null;
    return a && a.v === 1 && a.att?.token ? a : null;
  } catch {
    return null;
  }
}
export async function saveActive(a: Active | null) {
  try {
    if (a) await AsyncStorage.setItem(ACTIVE, JSON.stringify(a));
    else await AsyncStorage.removeItem(ACTIVE);
  } catch {}
}

export async function saveResult(r: StoredResult) {
  try {
    const id = r.result.attemptId;
    await AsyncStorage.setItem(RESULT + id, JSON.stringify(r));
    const idx = JSON.parse((await AsyncStorage.getItem(INDEX)) || "[]") as string[];
    const next = [...idx.filter((x) => x !== id), id];
    const drop = next.slice(0, Math.max(0, next.length - KEEP_RESULTS));
    if (drop.length) await AsyncStorage.multiRemove(drop.map((x) => RESULT + x));
    await AsyncStorage.setItem(INDEX, JSON.stringify(next.slice(-KEEP_RESULTS)));
  } catch {}
}
export async function loadResult(id: string): Promise<StoredResult | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(RESULT + id)) || "null");
  } catch {
    return null;
  }
}
/** ID результатов с разбором, которые есть на этом телефоне. */
export async function storedResultIds(): Promise<Set<string>> {
  try {
    return new Set(JSON.parse((await AsyncStorage.getItem(INDEX)) || "[]") as string[]);
  } catch {
    return new Set();
  }
}

// ───── История в аккаунте ─────
// Историю моков сайт пишет в данные ученика сам (pushHistory) — приложение делает то же через /api/me/state.
// Нет сети — запись ждёт на телефоне и уходит при следующем открытии моков.

type Pending = { item: MockHistoryItem; seen: string[] };

async function readPending(): Promise<Pending[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(PENDING)) || "[]");
  } catch {
    return [];
  }
}

export async function pendingItems(): Promise<MockHistoryItem[]> {
  return (await readPending()).map((p) => p.item);
}

async function write(list: Pending[]): Promise<boolean> {
  if (!list.length) return true;
  return saveData((d) => {
    const mocks = Array.isArray(d.mocks) ? (d.mocks as MockHistoryItem[]) : [];
    const ids = new Set(list.map((p) => p.item.attemptId));
    const seen = Array.isArray(d.seenQuestions) ? (d.seenQuestions as string[]) : [];
    return {
      ...d,
      mocks: [...mocks.filter((m) => !ids.has(m.attemptId)), ...list.map((p) => p.item)],
      seenQuestions: [...new Set([...seen, ...list.flatMap((p) => p.seen)])].slice(-3000),
    };
  });
}

let flushing: Promise<boolean> | null = null;
export function flushPending(): Promise<boolean> {
  if (flushing) return flushing;
  flushing = (async () => {
    const list = await readPending();
    if (!list.length) return true;
    const ok = await write(list);
    if (ok) {
      const rest = (await readPending()).filter((p) => !list.some((x) => x.item.attemptId === p.item.attemptId));
      await AsyncStorage.setItem(PENDING, JSON.stringify(rest)).catch(() => {});
    }
    return ok;
  })().finally(() => { flushing = null; });
  return flushing;
}

export async function pushHistory(item: MockHistoryItem, seen: string[]): Promise<boolean> {
  const list = (await readPending()).filter((p) => p.item.attemptId !== item.attemptId);
  await AsyncStorage.setItem(PENDING, JSON.stringify([...list, { item, seen }])).catch(() => {});
  return flushPending();
}

/** Хард-режим: сообщаем серверу о прерывании (попытка закрывается, балл не засчитывается). */
export async function reportViolation(token: string, type: "tab_hidden" | "blur" | "unload"): Promise<void> {
  try { await post("/api/mocks/event", { token, type }); } catch {}
}

/** Разбор прерванной попытки: правильные ответы и решения по тем же вопросам (сервер считает попытку прерванной).
 *  Listening — и текст записи по частям. */
export async function fetchReview(token: string, answers: Record<string, string>): Promise<{ review: MockResult["review"]; transcripts?: MockResult["transcripts"] } | null> {
  try {
    const clean = Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== "").map(([k, v]) => [k, v.slice(0, 200)]));
    const r = await post("/api/mocks/review", { token, answers: clean });
    const review = r.json?.review;
    const transcripts = r.json?.transcripts;
    return r.status < 400 && Array.isArray(review) ? { review: review as MockResult["review"], ...(Array.isArray(transcripts) ? { transcripts: transcripts as MockResult["transcripts"] } : {}) } : null;
  } catch {
    return null;
  }
}
