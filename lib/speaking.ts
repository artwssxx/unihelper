// IELTS Speaking: что считает код (а не ИИ). По расшифровкам и длительности ответов — темп, слова-паразиты,
// разнообразие лексики, сложные предложения, связки, длина ответов; оценка по правилам (если ИИ недоступен),
// проверка цитат из ответа ИИ, ограничения и итоговый band по правилу округления IELTS.
// Это примерная оценка, не официальный балл.

import type { SpeakingPart } from "./mocks/bank/ieltsSpeaking";
import { pronunciationBand, type ReadCheck } from "./pronunciation";

export type CriterionKey = "fc" | "lr" | "gra" | "p";
export const CRITERIA: [CriterionKey, string][] = [
  ["fc", "Fluency and Coherence"], ["lr", "Lexical Resource"], ["gra", "Grammatical Range and Accuracy"], ["p", "Pronunciation"],
];

export interface SpeakingAnswer {
  qid: string;
  part: SpeakingPart;
  transcript: string;
  durationSec: number;
  /** Ответ напечатан, а не сказан (нет микрофона): произношение и темп не оцениваются. */
  typed: boolean;
  /** Уверенность распознавания 0–1 (если сервис её дал). */
  confidence?: number | null;
  /** Паузы дольше 2 секунд внутри ответа (по отрезкам распознавания). */
  longPauses?: number | null;
}

export interface SpeakingMetrics {
  words: number;
  wpm: number | null;
  fillersPer100: number;
  variety: number;
  longWordShare: number;
  complexPer100: number;
  linkersPer100: number;
  shortAnswers: number;
  part2Words: number;
  part2Sec: number;
  spoken: number;
  typed: number;
  confidence: number | null;
  longPauses: number;
}

export interface CriterionResult { key: CriterionKey; name: string; band: number | null; comment: string; quotes: string[] }
/** Произношение по звуку (ИИ слушал запись) и по чтению вслух. */
export interface PronInput {
  audio: { band: number; comment: string; issues: { word: string; note: string }[]; features: { sounds: number; stress: number; intonation: number; connected: number } | null; tips: string[] } | null;
  read: ReadCheck | null;
}
export interface PronDetail extends PronInput { basis: "audio+read" | "audio" | "read" }

export interface SpeakingResult {
  overall: number;
  low: number;
  high: number;
  criteria: CriterionResult[];
  metrics: SpeakingMetrics;
  strengths: string[];
  tips: string[];
  source: "ai" | "rules";
  notes: string[];
  /** Подробности произношения, если оно оценено по звуку или чтению вслух. */
  pronunciation?: PronDetail;
}

const WORD = /[a-z]+(?:'[a-z]+)?/gi;
const FILLERS = /\b(um+|uh+|erm+|er|ah+|hmm+|you know|i mean|kind of|sort of)\b/gi;
const COMPLEX = /\b(because|although|though|which|who|whose|whom|whereas|unless|while|since|if|when|whenever|so that|even if|in order to|as long as)\b/gi;
const LINKERS = /\b(however|for example|for instance|on the other hand|in addition|moreover|first(?:ly)?|second(?:ly)?|finally|as a result|that's why|therefore|in my opinion|to be honest|actually|for one thing|what's more|overall|in contrast|similarly)\b/gi;
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const per100 = (n: number, words: number) => (words ? Math.round((n / words) * 1000) / 10 : 0);

/** Разнообразие лексики: средняя доля разных слов в окне из 50 слов (MATTR; не зависит от длины ответа). */
export function variety(words: string[]): number {
  const w = words.map((x) => x.toLowerCase());
  if (w.length < 2) return 0;
  const size = Math.min(50, w.length);
  let sum = 0, n = 0;
  for (let i = 0; i + size <= w.length; i += 5) {
    sum += new Set(w.slice(i, i + size)).size / size;
    n++;
  }
  return Math.round((sum / n) * 100) / 100;
}

const SHORT: Record<SpeakingPart, number> = { 1: 12, 2: 60, 3: 25 };

export function speakingMetrics(answers: SpeakingAnswer[]): SpeakingMetrics {
  const all = answers.map((a) => a.transcript).join(" ");
  const words = all.match(WORD) ?? [];
  const spoken = answers.filter((a) => !a.typed && a.transcript.trim());
  const spokenWords = spoken.reduce((n, a) => n + (a.transcript.match(WORD)?.length ?? 0), 0);
  const spokenSec = spoken.reduce((n, a) => n + a.durationSec, 0);
  const conf = spoken.map((a) => a.confidence).filter((c): c is number => typeof c === "number");
  const p2 = answers.filter((a) => a.part === 2);
  return {
    words: words.length,
    wpm: spokenSec >= 20 ? Math.round((spokenWords / spokenSec) * 60) : null,
    fillersPer100: per100(count(all, FILLERS), words.length),
    variety: variety(words),
    longWordShare: words.length ? Math.round((words.filter((x) => x.length >= 7).length / words.length) * 100) / 100 : 0,
    complexPer100: per100(count(all, COMPLEX), words.length),
    linkersPer100: per100(count(all, LINKERS), words.length),
    shortAnswers: answers.filter((a) => (a.transcript.match(WORD)?.length ?? 0) < SHORT[a.part]).length,
    part2Words: p2.reduce((n, a) => n + (a.transcript.match(WORD)?.length ?? 0), 0),
    part2Sec: Math.round(p2.reduce((n, a) => n + (a.typed ? 0 : a.durationSec), 0)),
    spoken: spoken.length,
    typed: answers.filter((a) => a.typed).length,
    confidence: conf.length ? Math.round((conf.reduce((a, b) => a + b, 0) / conf.length) * 100) / 100 : null,
    longPauses: spoken.reduce((n, a) => n + (a.longPauses ?? 0), 0),
  };
}

const clampBand = (b: number) => Math.min(9, Math.max(0, Math.round(b * 2) / 2));

/** Итог IELTS: среднее четырёх критериев, .25 и .75 округляются вверх (6.25 → 6.5, 6.75 → 7, 6.125 → 6). */
export function overallBand(bands: number[]): number {
  if (!bands.length) return 0;
  const mean = bands.reduce((a, b) => a + b, 0) / bands.length;
  return Math.ceil(Math.floor(mean * 4 + 1e-9) / 2) / 2;
}

/** Оценка по правилам — запасной вариант без ИИ (грубее, чем у экзаменатора). */
export function ruleBands(m: SpeakingMetrics): Record<CriterionKey, number | null> {
  let fc = 5;
  if (m.wpm !== null) fc += m.wpm >= 125 ? 1.5 : m.wpm >= 100 ? 1 : m.wpm < 70 ? -1 : 0;
  fc += m.fillersPer100 > 8 ? -1 : m.fillersPer100 > 4 ? -0.5 : 0;
  fc += m.part2Words >= 150 ? 0.5 : m.part2Words < 60 ? -1 : 0;
  fc += m.shortAnswers >= 4 ? -1 : 0;
  fc += m.linkersPer100 >= 2 ? 0.5 : 0;
  fc -= m.longPauses >= 6 ? 0.5 : 0;
  let lr = m.variety >= 0.78 ? 6.5 : m.variety >= 0.72 ? 6 : m.variety >= 0.65 ? 5.5 : 5;
  lr += m.longWordShare >= 0.18 ? 0.5 : 0;
  let gra = m.complexPer100 >= 4 ? 6.5 : m.complexPer100 >= 2.5 ? 6 : m.complexPer100 >= 1.2 ? 5.5 : 5;
  if (m.words < 150) { lr -= 1; gra -= 1; }
  const p = m.spoken === 0 ? null : m.confidence === null ? Math.min(6, fc + 1) : m.confidence >= 0.9 ? 6.5 : m.confidence >= 0.8 ? 6 : m.confidence >= 0.7 ? 5.5 : 5;
  const cap = (b: number) => clampBand(Math.min(7.5, Math.max(3, b)));
  return { fc: cap(fc), lr: cap(lr), gra: cap(gra), p: p === null ? null : cap(p) };
}

/** Ограничения, которые ИИ не может обойти: очень мало речи — низкий потолок. */
export function caps(m: SpeakingMetrics): Partial<Record<CriterionKey, number>> {
  const c: Partial<Record<CriterionKey, number>> = {};
  if (m.words < 60) Object.assign(c, { fc: 4, lr: 4, gra: 4, p: 4 });
  else if (m.words < 150) Object.assign(c, { fc: 5.5, lr: 5.5, gra: 5.5 });
  if (m.part2Words < 50) c.fc = Math.min(c.fc ?? 9, 5);
  return c;
}

const norm = (s: string) => s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
/** Цитата засчитывается, только если она дословно есть в ответах (без учёта регистра и знаков). */
export const quoteFound = (quote: string, transcripts: string[]) => {
  const q = norm(quote);
  return q.split(" ").length >= 2 && transcripts.some((t) => norm(t).includes(q));
};

export interface AiSpeaking {
  criteria: { key: string; band: number; comment: string; quotes?: string[] }[];
  strengths?: string[];
  tips?: string[];
}

/** Итог: оценки ИИ (если есть) с проверкой цитат и потолками, иначе — правила; band считает код. */
export function speakingResult(answers: SpeakingAnswer[], ai: AiSpeaking | null, pron: PronInput | null = null): SpeakingResult {
  const m = speakingMetrics(answers);
  const rules = ruleBands(m);
  const lim = caps(m);
  const texts = answers.map((a) => a.transcript);
  const notes: string[] = [];
  const criteria: CriterionResult[] = CRITERIA.map(([key, name]) => {
    const fromAi = ai?.criteria.find((c) => c.key === key);
    let band = key === "p" && m.spoken === 0 ? null : fromAi && Number.isFinite(fromAi.band) ? clampBand(fromAi.band) : rules[key];
    if (band !== null && lim[key] !== undefined) band = Math.min(band, lim[key]!);
    return {
      key, name, band,
      comment: band === null ? "Не оценивается: ответы напечатаны, а не сказаны." : (fromAi?.comment ?? "").trim(),
      quotes: (fromAi?.quotes ?? []).filter((q) => quoteFound(q, texts)).slice(0, 3),
    };
  });
  // Произношение по звуку и чтению вслух точнее оценки по тексту — заменяет её.
  let pronunciation: PronDetail | undefined;
  const pc = criteria.find((c) => c.key === "p")!;
  // Чтение почти не совпало с текстом (прочитан другой текст или запись не вышла) — не учитываем его.
  const readOff = Boolean(pron?.read && pron.read.wer > 0.6);
  if (pron && readOff) pron = { ...pron, read: null };
  if (pron && pc.band !== null && (pron.audio || pron.read)) {
    const fc = criteria.find((c) => c.key === "fc")!.band;
    const band = pronunciationBand({ audioBand: pron.audio?.band ?? null, read: pron.read, fcBand: fc });
    if (band !== null) {
      pc.band = lim.p !== undefined ? Math.min(band, lim.p) : band;
      const read = pron.read ? `Чтение вслух: понято ${pron.read.correct} из ${pron.read.total} слов.` : "";
      pc.comment = [pron.audio?.comment, read].filter(Boolean).join(" ");
      pc.quotes = [];
      pronunciation = { ...pron, basis: pron.audio && pron.read ? "audio+read" : pron.audio ? "audio" : "read" };
    }
  }
  if (readOff) notes.push("Чтение вслух не учтено: распознанное почти не совпало с текстом — возможно, запись не получилась.");
  if (m.typed) notes.push("Часть ответов напечатана: темп и произношение по ним не оценивались.");
  if (m.words < 150) notes.push("Ответов мало для надёжной оценки — на экзамене говорят 11–14 минут.");
  if (pronunciation?.basis === "audio+read") notes.push("Произношение: ИИ прослушал запись Part 2, а разборчивость проверена чтением вслух.");
  else if (pronunciation?.basis === "audio") notes.push("Произношение: ИИ прослушал запись Part 2. Чтение вслух сделает оценку точнее.");
  else if (pronunciation?.basis === "read") notes.push("Произношение оценено по чтению вслух: какая доля слов распознана верно.");
  else if (pc.band !== null) notes.push("Произношение оценено по распознанному тексту, а не по звуку напрямую — это самая приблизительная часть.");
  const bands = criteria.map((c) => c.band).filter((b): b is number => b !== null);
  const overall = overallBand(bands);
  return {
    overall, low: Math.max(0, overall - 0.5), high: Math.min(9, overall + 0.5), criteria, metrics: m,
    strengths: (ai?.strengths ?? []).slice(0, 3), tips: (ai?.tips ?? []).slice(0, 4), source: ai ? "ai" : "rules", notes,
    ...(pronunciation ? { pronunciation } : {}),
  };
}
