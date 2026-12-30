import AsyncStorage from "@react-native-async-storage/async-storage";
import { fallbackFollowUp, type InterviewItem, type InterviewKind, type InterviewLang, type InterviewResult, type InterviewVars } from "@/lib/interview";
import { cleanInterview, type InterviewAttempt } from "@/lib/interviewHistory";
import { api, saveData, type Me } from "~/lib/data";
import type { Take } from "~/features/speaking/audio";
import { transcribe } from "~/features/speaking/api";

// Симулятор интервью — те же запросы, что у сайта (app/(app)/interview/page.tsx):
// POST /api/mocks/speaking/transcribe — multipart: qid (iv-…), lang, audio (WAV 16 кГц) → текст (аудио не хранится);
// POST /api/interview/followup { kind, lang, qid, answer, asked, vars } → { question } (ИИ или запасной из банка);
// POST /api/interview/evaluate { kind, lang, vars, answers } → { result, attemptId, limited? } (5 оценок ИИ в день).
// В историю (store.interview) — только баллы (lib/interviewHistory.ts), без записей и текста ответов.

export type Ans = { status: "processing" | "done" | "error"; transcript: string; durationSec: number; confidence: number | null; longPauses: number | null; typed: boolean };

/** Распознать ответ; служебные метки распознавания («<noise>») — не речь ученика. Ошибка — status «error». */
export async function transcribeAnswer(q: InterviewItem, take: Take, lang: InterviewLang): Promise<Ans> {
  try {
    const t = await transcribe(q.id, take, lang);
    const text = t.text.replace(/<[^<>]{1,20}>/g, " ").replace(/\s+/g, " ").trim();
    return { status: "done", transcript: text, durationSec: t.durationSec ?? take.durationSec, confidence: t.confidence, longPauses: t.longPauses, typed: false };
  } catch {
    return { status: "error", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false };
  }
}

/** Уточняющий вопрос: ИИ по ответу или из банка; сеть упала или ответа нет 15 секунд — из банка прямо здесь. */
export async function followUpFor(o: { kind: InterviewKind; lang: InterviewLang; vars: InterviewVars; q: InterviewItem; answer: string; asked: number }): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await api("/api/interview/followup", {
      method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
      body: JSON.stringify({ kind: o.kind, lang: o.lang, qid: o.q.id, answer: o.answer.slice(0, 5000), asked: o.asked, vars: o.vars }),
    });
    const j = (await r.json().catch(() => null)) as { question?: unknown } | null;
    if (!r.ok) throw new Error("followup");
    return typeof j?.question === "string" ? j.question : null;
  } catch {
    return fallbackFollowUp(o.q.id, o.lang, o.answer, o.asked);
  } finally {
    clearTimeout(timer);
  }
}

export class InterviewError extends Error {
  constructor(public code: "auth" | "failed", message: string) {
    super(message);
  }
}

/** Оценка: ответы в пределах схемы сервера (текст уточняющего вопроса — только у ~f). */
export async function evaluateInterview(o: { kind: InterviewKind; lang: InterviewLang; vars: InterviewVars; items: InterviewItem[]; answers: Record<string, Ans>; typedMode: boolean }): Promise<{ result: InterviewResult; attemptId: string; limited: boolean }> {
  const list = o.items.map((q) => {
    const a = o.answers[q.id];
    return {
      qid: q.id, question: q.followUp ? q.text.slice(0, 300) : null, transcript: (a?.transcript ?? "").slice(0, 5000),
      durationSec: Math.max(0, Math.min(200, Math.round((a?.durationSec ?? 0) * 10) / 10)), typed: a?.typed ?? o.typedMode,
      confidence: typeof a?.confidence === "number" ? Math.max(0, Math.min(1, a.confidence)) : null,
      longPauses: typeof a?.longPauses === "number" ? Math.max(0, Math.min(100, Math.round(a.longPauses))) : null,
    };
  });
  let r: Response;
  try {
    r = await api("/api/interview/evaluate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: o.kind, lang: o.lang, vars: o.vars, answers: list }) });
  } catch {
    throw new InterviewError("failed", "Не удалось получить оценку. Проверь интернет и нажми ещё раз — ответы сохранены.");
  }
  const j = (await r.json().catch(() => null)) as { result?: InterviewResult; attemptId?: string; limited?: boolean } | null;
  if (r.status === 401) throw new InterviewError("auth", "Оценка и история — после входа в аккаунт.");
  if (!r.ok || !j?.result) throw new InterviewError("failed", "Не удалось получить оценку. Нажми ещё раз — ответы сохранены.");
  return { result: j.result, attemptId: typeof j.attemptId === "string" ? j.attemptId : `iv${Date.now().toString(36)}`, limited: j.limited === true };
}

// ───── История: store.interview, только баллы ─────
// Нет сети — попытка ждёт на телефоне и уходит при следующем открытии (ключ «uh-mock-» стирается при выходе).

const PENDING = "uh-mock-interview-pending";
type Pending = { attempt: InterviewAttempt; seen: string[] };

async function readPending(): Promise<Pending[]> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(PENDING)) || "[]") as Pending[];
    return Array.isArray(raw) ? raw.filter((p) => p && p.attempt && Array.isArray(p.seen)) : [];
  } catch {
    return [];
  }
}

export async function pendingInterview(): Promise<InterviewAttempt[]> {
  return (await readPending()).map((p) => p.attempt);
}

let flushing: Promise<boolean> | null = null;
export function flushInterview(): Promise<boolean> {
  if (flushing) return flushing;
  flushing = (async () => {
    const list = await readPending();
    if (!list.length) return true;
    const ok = await saveData((d) => {
      const seen = Array.isArray(d.seenQuestions) ? (d.seenQuestions as string[]) : [];
      return {
        ...d,
        interview: cleanInterview([...(Array.isArray(d.interview) ? d.interview : []), ...list.map((p) => p.attempt)]),
        seenQuestions: [...new Set([...seen, ...list.flatMap((p) => p.seen)])].slice(-3000),
      };
    });
    if (ok) {
      const ids = new Set(list.map((p) => p.attempt.id));
      const rest = (await readPending()).filter((p) => !ids.has(p.attempt.id));
      await AsyncStorage.setItem(PENDING, JSON.stringify(rest)).catch(() => {});
    }
    return ok;
  })().finally(() => { flushing = null; });
  return flushing;
}

/** Сохранить попытку: сразу на телефон, затем в аккаунт; виденные вопросы — чтобы в следующий раз дать новые. */
export async function saveInterview(attempt: InterviewAttempt, seen: string[]): Promise<boolean> {
  const list = (await readPending()).filter((p) => p.attempt.id !== attempt.id);
  await AsyncStorage.setItem(PENDING, JSON.stringify([...list, { attempt, seen }])).catch(() => {});
  return flushInterview();
}

/** История из аккаунта + ещё не отправленные попытки — очищенная (как store.interview у сайта). */
export function interviewHistory(me: Me | null, pending: InterviewAttempt[] = []): InterviewAttempt[] {
  const raw = (me?.data as unknown as { interview?: unknown } | undefined)?.interview;
  return cleanInterview([...(Array.isArray(raw) ? raw : []), ...pending]);
}

export function seenOf(me: Me | null): string[] {
  const raw = (me?.data as unknown as { seenQuestions?: unknown } | undefined)?.seenQuestions;
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
}
