import listeningScale from "@/config/ielts-listening-scale.json";
import { normAnswer, fitsLimit, parseRules } from "./ieltsAnswer";
import type { ListeningMap } from "./listeningMap";
import type { Question } from "./types";

// IELTS Listening: формат как на экзамене (ielts.org, «IELTS Academic format — Listening»): 4 части по 10 вопросов,
// Part 1 — разговор двух людей на бытовую тему, Part 2 — монолог в бытовой ситуации, Part 3 — учебный разговор
// (2–4 человека), Part 4 — лекция; запись звучит один раз, около 30 минут. На компьютерном IELTS в конце — 2 минуты
// на проверку ответов (переноса на бланк нет; IDP: ielts.idp.com/about/ielts-on-computer).
// Здесь — общие типы теста, служебные реплики диктора, проверки кодом и пересчёт в band. Без сети — общие для сервера,
// сайта, сборщика тестов (scripts/listening/build.mts) и приложения.

export type Accent = "british" | "australian" | "american" | "canadian" | "newzealand";
export interface LSpeaker { id: string; name: string; gender: "f" | "m"; accent: Accent; role?: string }
/** Реплика записи. speaker "narrator" — диктор теста (инструкции и паузы на чтение вопросов). pause — тишина после, с. */
export interface LLine { speaker: string; text: string; pause?: number }

export interface ListeningPart {
  /** `${testId}-l${n}` — он же passageId вопросов части. */
  id: string;
  n: 1 | 2 | 3 | 4;
  /** Кого слышим: «a conversation between a receptionist and a caller about…» (говорит диктор в начале части). */
  context: string;
  speakers: LSpeaker[];
  /** Реплики по блокам вопросов: между блоками диктор даёт время прочитать следующие вопросы. */
  sections: LLine[][];
  /** Part 2: план или карта (своя SVG-схема). */
  map?: ListeningMap;
  /** Запись части: путь в хранилище (bucket listening) или локальный адрес для разработки. */
  audio?: { path: string; durationSec: number; mime?: string } | null;
}

export interface ListeningTest {
  id: string;
  title: string;
  source: "ai" | "code";
  parts: ListeningPart[];
  questions: Question[];
}

export const NARRATOR: LSpeaker = { id: "narrator", name: "Narrator", gender: "f", accent: "british" };
/** Время на чтение вопросов перед блоком и на проверку после части, с (как в записях IELTS — «some time», полминуты). */
export const READ_PAUSE = 30;
export const CHECK_PAUSE = 30;
/** Компьютерный IELTS: 2 минуты в конце теста на проверку ответов. */
export const FINAL_CHECK_SEC = 120;

export const LISTENING_SKILLS = ["Form completion", "Note completion", "Multiple choice", "Matching", "Map labelling", "Sentence completion"] as const;
export type ListeningSkill = (typeof LISTENING_SKILLS)[number];

/** Инструкции блоков — как на экзамене; лимит слов из них читает lib/mocks/ieltsAnswer.parseRules. */
export const GROUP_TEXT = {
  form: (a: number, b: number, title: string) => `Questions ${a}–${b}. Complete the form below. Write ONE WORD AND/OR A NUMBER for each answer.\n${title}`,
  notes: (a: number, b: number, title: string) => `Questions ${a}–${b}. Complete the notes below. Write ONE WORD ONLY for each answer.\n${title}`,
  sentences: (a: number, b: number) => `Questions ${a}–${b}. Complete the sentences below. Write NO MORE THAN TWO WORDS for each answer.`,
  mcq: (a: number, b: number) => `Questions ${a}–${b}. Choose the correct letter, A, B or C.`,
  map: (a: number, b: number, letters: number) => `Questions ${a}–${b}. Label the map below. Write the correct letter, A–${"ABCDEFGHIJ"[letters - 1]}, next to Questions ${a}–${b}.`,
  matching: (a: number, b: number, prompt: string, options: number) =>
    `Questions ${a}–${b}. ${prompt} Choose ${["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX"][b - a + 1] ?? b - a + 1} answers from the box and write the correct letter, A–${"ABCDEFGHIJ"[options - 1]}, next to Questions ${a}–${b}.`,
};

// ───── Пересчёт в band ─────

/** Число верных из 40 → band по таблице config/ielts-listening-scale.json (опорные точки ielts.org). */
export function listeningBand(correct40: number): number {
  for (const [min, band] of listeningScale.table) if (correct40 >= min) return band;
  return 0;
}

/** Номера вопросов: из «Questions 11–15» в инструкции блока, дальше подряд. */
export function questionNumbers(qs: Pick<Question, "id" | "group">[]): Record<string, number> {
  const out: Record<string, number> = {};
  let k = 1;
  for (const q of qs) {
    const m = q.group?.match(/^Questions (\d+)/);
    if (m) k = Number(m[1]);
    out[q.id] = k++;
  }
  return out;
}

/** Блоки вопросов части по порядку: [первый номер, последний номер]. */
export function groupRanges(qs: Pick<Question, "id" | "group">[]): [number, number][] {
  const nums = questionNumbers(qs);
  const out: [number, number][] = [];
  for (const q of qs) {
    if (q.group || !out.length) out.push([nums[q.id], nums[q.id]]);
    else out[out.length - 1][1] = nums[q.id];
  }
  return out;
}

const WHAT: Record<number, string> = { 1: "conversation", 2: "talk", 3: "discussion", 4: "lecture" };

/**
 * Полный текст записи части с репликами диктора: в начале — кого слышим и время прочитать первый блок, между блоками —
 * время на следующий, в конце — полминуты на проверку (после Part 4 — конец теста; 2 минуты на проверку даёт экран).
 */
export function fullScript(part: Pick<ListeningPart, "n" | "context" | "sections">, ranges: [number, number][]): LLine[] {
  const nar = (text: string, pause?: number): LLine => ({ speaker: NARRATOR.id, text, ...(pause ? { pause } : {}) });
  const r = (i: number) => ranges[Math.min(i, ranges.length - 1)];
  const sections = part.sections.filter((s) => s.length);
  // Одна секция на несколько блоков (лекция Part 4) — сразу время на все вопросы части.
  const first = sections.length === 1 ? [ranges[0][0], ranges[ranges.length - 1][1]] : r(0);
  const out: LLine[] = [nar(`Part ${part.n}. You will hear ${part.context}. First, you have some time to look at questions ${first[0]} to ${first[1]}.`, READ_PAUSE)];
  sections.forEach((s, i) => {
    if (i > 0) out.push(nar(`Before you hear the rest of the ${WHAT[part.n]}, you have some time to look at questions ${r(i)[0]} to ${r(i)[1]}.`, READ_PAUSE));
    out.push(...s);
  });
  out.push(part.n === 4 ? nar("That is the end of the listening test.") : nar(`That is the end of Part ${part.n}. You now have half a minute to check your answers.`, CHECK_PAUSE));
  return out;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** Сравнение текста записи и ответов: нижний регистр, без пунктуации, кавычки и тире — одинаково. */
export const normScript = (s: string) =>
  s.toLowerCase().replace(/[‘’`´]/g, "'").replace(/[‐‑–—−]/g, "-").replace(/£/g, " £ ").replace(/[^a-z0-9£'%-]+/g, " ").replace(/\s+/g, " ").trim();

/** Ответ встречается в тексте записи целыми словами (числа — и с разделителями тысяч). */
export function inScript(script: string, answer: string): boolean {
  const s = ` ${normScript(script)} `;
  const a = normScript(normAnswer(answer));
  if (!a) return false;
  return s.includes(` ${a} `) || s.includes(` ${a.replace(/(\d),(?=\d{3}\b)/g, "$1")} `);
}

/** Где в записи впервые звучит ответ (позиция в нормализованном тексте; -1 — не найден). */
export function answerPos(script: string, answer: string, from = 0): number {
  const s = ` ${normScript(script)} `;
  const a = ` ${normScript(normAnswer(answer))} `;
  return a.trim() ? s.indexOf(a, from) : -1;
}

export const partText = (part: Pick<ListeningPart, "sections">) => part.sections.flat().map((l) => l.text).join("\n");

/**
 * Проверка части кодом (до проверки ИИ-решателем): ровно 10 вопросов, блоки по порядку, ответы пропусков звучат
 * в записи дословно и укладываются в лимит слов инструкции, в каждом блоке ответы звучат в порядке вопросов,
 * варианты выбора различаются, буквы ответов верные, у каждой реплики есть говорящий, длина записи — как в IELTS.
 * Пустой список — часть годится.
 */
export function checkPart(part: ListeningPart, qs: Question[], opts: { questions?: number; minWords?: number } = {}): string[] {
  const problems: string[] = [];
  const need = opts.questions ?? 10;
  if (qs.length !== need) problems.push(`вопросов ${qs.length}, нужно ${need}`);
  const ids = new Set(part.speakers.map((s) => s.id));
  const main = part.speakers.length;
  if (part.n === 1 && main !== 2) problems.push("Part 1 — разговор двух человек");
  if ((part.n === 2 || part.n === 4) && main !== 1) problems.push(`Part ${part.n} — один говорящий`);
  if (part.n === 3 && (main < 2 || main > 4)) problems.push("Part 3 — от двух до четырёх человек");
  for (const l of part.sections.flat()) if (!ids.has(l.speaker)) problems.push(`реплика без говорящего: ${l.speaker}`);
  const text = partText(part);
  const len = words(text);
  const [lo, hi] = [opts.minWords ?? (part.n === 4 ? 500 : 400), 1100];
  if (len < lo || len > hi) problems.push(`длина записи ${len} слов, нужно ${lo}–${hi}`);
  if (!qs.length || !qs[0].group) problems.push("у первого вопроса нет инструкции блока");
  if (part.n === 2 && qs.some((q) => q.skill === "Map labelling") && !part.map) problems.push("вопросы по карте без карты");
  let rules = null as ReturnType<typeof parseRules>;
  let groupStart = 0;
  let lastPos = -1;
  const letters = (q: Question) => "ABCDEFGHIJ".slice(0, q.choices?.length ?? 0);
  qs.forEach((q, i) => {
    if (q.passageId !== part.id) problems.push(`вопрос ${q.id} не из этой части`);
    if (q.group) {
      rules = parseRules(q.group);
      groupStart = i;
      lastPos = -1;
    }
    if (q.answerType === "text") {
      const r = q.rules ?? rules;
      if (!fitsLimit(q.answer, r)) problems.push(`ответ «${q.answer}» длиннее лимита`);
      if (!inScript(text, q.answer)) problems.push(`ответа «${q.answer}» нет в записи`);
      else {
        // Ответы блока звучат по порядку вопросов: ищем после места прошлого ответа.
        const pos = answerPos(text, q.answer, lastPos + 1);
        if (pos < 0 && i > groupStart) problems.push(`ответ «${q.answer}» звучит раньше ответа на прошлый вопрос`);
        else lastPos = pos;
      }
      if (` ${normScript(q.stem)} `.includes(` ${normScript(q.answer)} `)) problems.push(`ответ «${q.answer}» виден в самом вопросе`);
    } else if (q.answerType === "mcq") {
      const ch = q.choices ?? [];
      if (new Set(ch.map((c) => c.trim().toLowerCase())).size !== ch.length) problems.push(`повторяются варианты: ${q.stem.slice(0, 40)}`);
      if (q.skill === "Multiple choice" && ch.length !== 3) problems.push("Multiple choice — три варианта A–C");
      if (!letters(q).includes(q.answer)) problems.push(`буква ответа ${q.answer} вне вариантов`);
    } else problems.push(`тип ответа ${q.answerType} не для Listening`);
  });
  const map = qs.filter((q) => q.skill === "Map labelling").map((q) => q.answer);
  if (new Set(map).size !== map.length) problems.push("на карте два ответа на одну букву");
  const match = qs.filter((q) => q.skill === "Matching");
  if (match.length && (match[0].choices?.length ?? 0) <= match.length) problems.push("в Matching вариантов должно быть больше, чем вопросов");
  return problems;
}

// ───── Что видит ученик до сдачи ─────

export interface PublicListeningPart {
  id: string;
  n: number;
  /** Номера вопросов части: «Questions 11–20». */
  from: number;
  to: number;
  audio?: { url: string; durationSec: number } | null;
  map?: ListeningMap;
  /** Нет записи — озвучка голосом браузера (лёгкий режим): реплики с голосом и паузами. */
  speech?: { text: string; gender: "f" | "m"; accent: Accent; pause?: number }[];
}
export interface ListeningPayload {
  testId: string;
  voice: "audio" | "browser";
  parts: PublicListeningPart[];
  /** Секунды на проверку ответов в конце (компьютерный IELTS — 2 минуты). */
  checkSec: number;
}

/** Часть для клиента: без текста записи (он открывается только в разборе), кроме озвучки браузером. */
export function publicPart(part: ListeningPart, qs: Question[], audioUrl: (path: string) => string, browserVoice = false): PublicListeningPart {
  const own = qs.filter((q) => q.passageId === part.id);
  const nums = questionNumbers(qs);
  const ranges = groupRanges(own);
  const pub: PublicListeningPart = {
    id: part.id, n: part.n, from: nums[own[0]?.id] ?? 1, to: nums[own.at(-1)?.id ?? ""] ?? 10,
    ...(part.audio ? { audio: { url: audioUrl(part.audio.path), durationSec: part.audio.durationSec } } : {}),
    ...(part.map ? { map: part.map } : {}),
  };
  if (browserVoice && !part.audio) {
    const who = new Map([...part.speakers, NARRATOR].map((s) => [s.id, s]));
    pub.speech = fullScript(part, ranges).map((l) => ({ text: l.text, gender: who.get(l.speaker)?.gender ?? "f", accent: who.get(l.speaker)?.accent ?? "british", ...(l.pause ? { pause: l.pause } : {}) }));
  }
  return pub;
}

/** Длительность записи части (для таймера): запись или оценка по числу слов (≈2,5 слова в секунду + паузы). */
export function partSeconds(p: Pick<PublicListeningPart, "audio" | "speech">): number {
  if (p.audio) return Math.round(p.audio.durationSec);
  return Math.round((p.speech ?? []).reduce((s, l) => s + words(l.text) / 2.5 + 0.6 + (l.pause ?? 0), 0));
}

/** Время теста или части: запись + 2 минуты на проверку. */
export const listeningSeconds = (parts: Pick<PublicListeningPart, "audio" | "speech">[], checkSec = FINAL_CHECK_SEC) => parts.reduce((s, p) => s + partSeconds(p), 0) + checkSec;

// ───── Разбор после сдачи ─────

export interface ListeningTranscript {
  id: string;
  n: number;
  map?: ListeningMap;
  lines: { who: string; text: string }[];
}

/** Текст записи для разбора: имя говорящего и реплика, без пауз. */
export function transcriptOf(part: ListeningPart, qs: Question[]): ListeningTranscript {
  const who = new Map([...part.speakers, NARRATOR].map((s) => [s.id, s.role ? `${s.name} (${s.role})` : s.name]));
  return {
    id: part.id, n: part.n, ...(part.map ? { map: part.map } : {}),
    lines: fullScript(part, groupRanges(qs.filter((q) => q.passageId === part.id))).map((l) => ({ who: who.get(l.speaker) ?? l.speaker, text: l.text })),
  };
}

/** Строка записи, где звучит ответ (для разбора ошибки): первая реплика с ответом, иначе null. */
export function evidenceLine(part: ListeningPart, answer: string): string | null {
  for (const l of part.sections.flat()) if (inScript(l.text, answer)) return l.text;
  return null;
}
