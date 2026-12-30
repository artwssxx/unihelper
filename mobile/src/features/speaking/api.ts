import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SpeakingAnswer, SpeakingResult } from "@/lib/speaking";
import { cleanSpeaking, type SpeakingAttempt } from "@/lib/speakingHistory";
import { api, saveData, type Me } from "~/lib/data";
import type { Take } from "./audio";

// IELTS Speaking — те же запросы, что у сайта (app/(app)/mocks/speaking/page.tsx):
// POST /api/mocks/speaking/transcribe — multipart: qid + audio (WAV 16 кГц, «answer.wav»)
//   → { text, durationSec, confidence, longPauses, flagged? } (flagged — у чтения вслух);
// POST /api/mocks/speaking/evaluate — multipart: data = JSON { answers, read } + audio (запись Part 2, WAV до 4 МБ)
//   → { result: SpeakingResult, attemptId, limited? }. 5 оценок ИИ в день, дальше — по правилам.
// Аудио сервер нигде не хранит; на телефоне файл удаляется сразу после отправки. В историю (store.speaking) — только баллы.

export type Flag = { word: string; heard?: string | null; note?: string | null };
export interface Transcript { text: string; durationSec: number | null; confidence: number | null; longPauses: number | null; flagged: Flag[] }

export class SpeakingError extends Error {
  constructor(public code: "network" | "auth" | "limit" | "too_large" | "no_stt" | "failed", message: string) {
    super(message);
  }
}

const audioPart = (t: Take, name: string) => ({ uri: t.uri, name, type: "audio/wav" }) as unknown as Blob;

/** Распознать ответ (или чтение вслух — тогда сервер вернёт и слова, которые прозвучали непонятно).
 *  lang — язык ответа симулятора интервью (qid iv-…): по-русски и по-узбекски распознаётся без подсказки про английский. */
export async function transcribe(qid: string, take: Take, lang?: "en" | "ru" | "uz"): Promise<Transcript> {
  const fd = new FormData();
  fd.append("qid", qid);
  if (lang) fd.append("lang", lang);
  fd.append("audio", audioPart(take, "answer.wav"));
  let r: Response;
  try {
    r = await api("/api/mocks/speaking/transcribe", { method: "POST", body: fd });
  } catch {
    throw new SpeakingError("network", "Нет связи — ответ не распознан.");
  }
  const j = (await r.json().catch(() => null)) as Partial<Transcript> & { error?: string } | null;
  if (r.status === 401) throw new SpeakingError("auth", "Нужно войти заново.");
  if (r.status === 429) throw new SpeakingError("limit", "Слишком много записей подряд.");
  if (r.status === 413) throw new SpeakingError("too_large", "Запись слишком длинная.");
  if (r.status === 503) throw new SpeakingError("no_stt", "Распознавание речи сейчас недоступно.");
  if (!r.ok || !j) throw new SpeakingError("failed", "Не удалось распознать запись.");
  return {
    text: typeof j.text === "string" ? j.text : "",
    durationSec: typeof j.durationSec === "number" ? j.durationSec : null,
    confidence: typeof j.confidence === "number" ? j.confidence : null,
    longPauses: typeof j.longPauses === "number" ? j.longPauses : null,
    flagged: Array.isArray(j.flagged) ? j.flagged : [],
  };
}

export interface Evaluation { result: SpeakingResult; attemptId: string; limited: boolean }

/** Оценка: ответы (в пределах схемы сервера) и, если есть, запись Part 2 для оценки произношения по звуку. */
export async function evaluate(answers: SpeakingAnswer[], read: { qid: string; transcript: string; flagged: Flag[] } | null, part2: Take | null): Promise<Evaluation> {
  const clean = answers.map((a) => ({
    qid: a.qid, part: a.part, transcript: a.transcript.slice(0, 4000), durationSec: Math.max(0, Math.min(200, Math.round(a.durationSec * 10) / 10)), typed: a.typed,
    confidence: typeof a.confidence === "number" ? Math.max(0, Math.min(1, a.confidence)) : null,
    longPauses: typeof a.longPauses === "number" ? Math.max(0, Math.min(100, Math.round(a.longPauses))) : null,
  }));
  const rd = read && read.transcript.trim()
    ? { qid: read.qid, transcript: read.transcript.slice(0, 2000), flagged: read.flagged.slice(0, 30).map((f) => ({ word: f.word.slice(0, 40), heard: f.heard ? f.heard.slice(0, 40) : null, note: f.note ? f.note.slice(0, 200) : null })) }
    : null;
  const fd = new FormData();
  fd.append("data", JSON.stringify({ answers: clean, read: rd }));
  if (part2) fd.append("audio", audioPart(part2, "part2.wav"));
  let r: Response;
  try {
    r = await api("/api/mocks/speaking/evaluate", { method: "POST", body: fd });
  } catch {
    throw new SpeakingError("network", "Не удалось получить оценку. Проверь интернет и нажми ещё раз — ответы сохранены.");
  }
  const j = (await r.json().catch(() => null)) as { result?: SpeakingResult; attemptId?: string; limited?: boolean } | null;
  if (r.status === 401) throw new SpeakingError("auth", "Оценка и история попыток — после входа в аккаунт.");
  if (!r.ok || !j?.result) throw new SpeakingError("failed", "Не удалось получить оценку. Нажми ещё раз — ответы сохранены.");
  return { result: j.result, attemptId: typeof j.attemptId === "string" ? j.attemptId : `sp${Date.now().toString(36)}`, limited: j.limited === true };
}

// ───── История: store.speaking, только баллы (lib/speakingHistory.ts) ─────
// Нет сети — попытка ждёт на телефоне и уходит при следующем открытии Speaking (ключ «uh-mock-» стирается при выходе).

const PENDING = "uh-mock-speaking-pending";
type Pending = { attempt: SpeakingAttempt; seen: string[] };

async function readPending(): Promise<Pending[]> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(PENDING)) || "[]") as Pending[];
    return Array.isArray(raw) ? raw.filter((p) => p && p.attempt && Array.isArray(p.seen)) : [];
  } catch {
    return [];
  }
}

/** Попытки с этого телефона, ещё не дошедшие до аккаунта. */
export async function pendingSpeaking(): Promise<SpeakingAttempt[]> {
  return (await readPending()).map((p) => p.attempt);
}

let flushing: Promise<boolean> | null = null;
export function flushSpeaking(): Promise<boolean> {
  if (flushing) return flushing;
  flushing = (async () => {
    const list = await readPending();
    if (!list.length) return true;
    const ok = await saveData((d) => {
      const seen = Array.isArray(d.seenQuestions) ? (d.seenQuestions as string[]) : [];
      return {
        ...d,
        speaking: cleanSpeaking([...(Array.isArray(d.speaking) ? d.speaking : []), ...list.map((p) => p.attempt)]),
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

/** Сохранить попытку: сразу на телефон, затем в аккаунт (как update() у сайта). */
export async function saveSpeaking(attempt: SpeakingAttempt, seen: string[]): Promise<boolean> {
  const list = (await readPending()).filter((p) => p.attempt.id !== attempt.id);
  await AsyncStorage.setItem(PENDING, JSON.stringify([...list, { attempt, seen }])).catch(() => {});
  return flushSpeaking();
}

/** История из аккаунта + ещё не отправленные попытки — очищенная (как store.speaking у сайта). */
export function speakingHistory(me: Me | null, pending: SpeakingAttempt[] = []): SpeakingAttempt[] {
  const raw = (me?.data as unknown as { speaking?: unknown } | undefined)?.speaking;
  return cleanSpeaking([...(Array.isArray(raw) ? raw : []), ...pending]);
}

/** Что уже было (карточки Part 2 и темы Part 1 — сначала невиданные). */
export function seenSpeaking(me: Me | null): Set<string> {
  const raw = (me?.data as unknown as { seenQuestions?: unknown } | undefined)?.seenQuestions;
  return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
}
