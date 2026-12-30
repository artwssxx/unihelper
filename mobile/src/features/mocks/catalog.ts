import cfg from "@/config/mocks.json";
import { fmtNum, fmtOf } from "@/lib/format";
import { DOMAIN_LABEL } from "@/lib/mocks/labels";
import { isPartial, parseScope, scopeLabel, scopeMinutes, scopeQuery, TOPIC_QUESTIONS, TOPICS, type MockScope } from "@/lib/mocks/scope";
import { LIMITS } from "@/lib/plans";
import { limitLock, monthUsage } from "@/lib/mocks/limits";
import type { Me } from "~/lib/data";
import type { GlyphName } from "./glyphs";
import type { Exam, MockHistoryItem, NativeSection, Section, SpeakingRow } from "./types";
import { fmtDate } from "~/i18n/dates";

// Что можно пройти и сколько это длится — из того же конфига, что у сайта (config/mocks.json, lib/mocks/scope.ts).

export type SectionKey = NativeSection | "writing" | "speaking" | "listening";
export type Tone = "blue" | "orange";

export interface SectionDef {
  key: SectionKey;
  exam: Exam;
  family: "SAT" | "IELTS";
  title: string;
  text: string;
  facts: string[];
  minutes: number;
  minutesLabel?: string;
  glyph: GlyphName;
  tone: Tone;
  native: boolean;
}

export const plural = (n: number, forms: [string, string, string]) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return forms[a > 10 && a < 20 ? 2 : b === 1 ? 0 : b >= 2 && b <= 4 ? 1 : 2];
};
export const questionsWord = (n: number) => `${n} ${plural(n, ["вопрос", "вопроса", "вопросов"])}`;

const M = cfg.sat.math, RW = cfg.sat.rw, RD = cfg.ielts.reading, WR = cfg.ielts.writing;

export const SECTIONS: SectionDef[] = [
  {
    key: "math", exam: "sat", family: "SAT", title: "Math", glyph: "math", tone: "blue", native: true,
    text: "Алгебра, Advanced Math, данные и геометрия. Второй модуль подстраивается под первый.",
    facts: [`${M.modules} модуля`, questionsWord(M.questionsPerModule * M.modules)], minutes: M.minutesPerModule * M.modules,
  },
  {
    key: "rw", exam: "sat", family: "SAT", title: "Reading & Writing", glyph: "text", tone: "blue", native: true,
    text: "Слова в контексте, доказательства, пунктуация и переходы — короткие тексты, как на digital SAT.",
    facts: [`${RW.modules} модуля`, questionsWord(RW.questionsPerModule * RW.modules)], minutes: RW.minutesPerModule * RW.modules,
  },
  {
    key: "listening", exam: "ielts", family: "IELTS", title: "Listening", glyph: "headphones", tone: "orange", native: false,
    text: "4 части записи: разговор, монолог с картой, учебное обсуждение и лекция. Разные голоса и акценты.",
    facts: ["4 части", questionsWord(40)], minutes: 32, minutesLabel: "≈32",
  },
  {
    key: "reading", exam: "ielts", family: "IELTS", title: "Reading", glyph: "book", tone: "orange", native: true,
    text: "3 академических текста: True/False/Not Given, заголовки, пропуски и выбор ответа.",
    facts: ["3 текста", questionsWord(RD.questions)], minutes: RD.minutes,
  },
  {
    key: "writing", exam: "ielts", family: "IELTS", title: "Writing", glyph: "pen", tone: "orange", native: true,
    text: "Task 1 по диаграмме и эссе Task 2. Band по 4 критериям с цитатами из текста.",
    facts: ["2 задания", `от ${WR.task1MinWords} и ${WR.task2MinWords} слов`], minutes: WR.minutes,
  },
  {
    key: "speaking", exam: "ielts", family: "IELTS", title: "Speaking", glyph: "mic", tone: "orange", native: true,
    text: "Экзаменатор задаёт вопросы вслух, ты отвечаешь в микрофон. Оценка по 4 критериям IELTS.",
    facts: ["3 части", "голосом"], minutes: 12, minutesLabel: "≈12",
  },
];

export const sectionDef = (k: SectionKey) => SECTIONS.find((s) => s.key === k)!;

/** Полный мок одной попыткой (сайт: /mocks/full, lib/mocks/fullMock.ts) — в приложении открывается сайтом. */
export interface FullDef extends Omit<SectionDef, "key" | "native"> { kind: "sat" | "ielts"; path: string }
export const FULL_DEFS: FullDef[] = [
  {
    kind: "sat", path: "/mocks/full?new=sat", exam: "sat", family: "SAT", title: "Полный SAT", glyph: "layers", tone: "blue",
    text: "Reading and Writing, перерыв 10 минут, Math — подряд, как на экзамене. Итог 400–1600 — примерная оценка.",
    facts: ["2 секции", "перерыв 10 мин"], minutes: 144, minutesLabel: "≈144",
  },
  {
    kind: "ielts", path: "/mocks/full?new=ielts", exam: "ielts", family: "IELTS", title: "Полный IELTS", glyph: "layers", tone: "orange",
    text: "Listening, Reading и Writing подряд, по желанию — Speaking. Overall по правилу IELTS.",
    facts: ["3–4 секции", "Overall"], minutes: 150, minutesLabel: "≈150",
  },
];

/** Незаконченный полный мок из аккаунта (store.fullMocks) — для карточки «Продолжить». */
export function activeFullOf(me: Me | null): { id: string; kind: "sat" | "ielts"; step: number; total: number } | null {
  const raw = (me?.data as unknown as { fullMocks?: unknown } | undefined)?.fullMocks;
  if (!Array.isArray(raw)) return null;
  const now = Date.now();
  const list = raw.filter((x): x is { id: string; kind: "sat" | "ielts"; startedAt: string; updatedAt: string; finishedAt?: string; steps: { status: string }[] } => {
    const o = x as Record<string, unknown> | null;
    return Boolean(o && typeof o.id === "string" && (o.kind === "sat" || o.kind === "ielts") && typeof o.startedAt === "string" && Array.isArray(o.steps));
  }).filter((f) => !f.finishedAt && now - Date.parse(f.startedAt) < 7 * 86_400_000).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const f = list[0];
  if (!f) return null;
  return { id: f.id, kind: f.kind, step: Math.max(0, f.steps.findIndex((s) => s.status === "todo")), total: f.steps.length };
}

export const SECTION_TITLE: Record<Section, string> = {
  math: "SAT · Math",
  rw: "SAT · Reading & Writing",
  reading: "IELTS · Reading",
  writing: "IELTS · Writing",
  listening: "IELTS · Listening",
};

export const topicName = (t: string) => DOMAIN_LABEL[t] ?? t;

// ───── Части мока: те же варианты, что в выборе «Что пройти» на сайте ─────

export interface PartOption {
  id: string;
  scope: MockScope;
  title: string;
  sub?: string;
  level?: 1 | 2 | 3;
}
export interface PartGroup {
  label?: string;
  note?: string;
  kind: "cards" | "tiles" | "chips";
  options: PartOption[];
}

const FULL: MockScope = { kind: "full" };
export const scopeId = (s: MockScope) => scopeQuery(s) || "full";

export function partGroups(section: SectionKey): PartGroup[] {
  if (section === "math" || section === "rw") {
    const spec = section === "math" ? M : RW;
    const topicMin = scopeMinutes(section, { kind: "topic", topic: "" }, TOPIC_QUESTIONS, { minutes: spec.minutesPerModule, questions: spec.questionsPerModule });
    return [
      {
        kind: "cards",
        options: [
          { id: "full", scope: FULL, title: "Полный мок", sub: `${spec.modules} модуля · ${questionsWord(spec.questionsPerModule * spec.modules)} · ${spec.minutesPerModule * spec.modules} мин` },
          { id: scopeId({ kind: "module" }), scope: { kind: "module" }, title: "Один модуль", sub: `${questionsWord(spec.questionsPerModule)} · ${spec.minutesPerModule} мин` },
        ],
      },
      {
        label: "Одна тема",
        note: `${questionsWord(TOPIC_QUESTIONS)} от простых к сложным · около ${topicMin} мин`,
        kind: "chips",
        options: TOPICS[section]!.map((t) => ({ id: scopeId({ kind: "topic", topic: t }), scope: { kind: "topic", topic: t }, title: topicName(t) })),
      },
    ];
  }
  if (section === "reading") {
    const lv = [["проще", 1], ["средний", 2], ["сложнее", 3]] as const;
    return [
      { kind: "cards", options: [{ id: "full", scope: FULL, title: "Полный мок", sub: `3 текста · ${questionsWord(RD.questions)} · ${RD.minutes} мин` }] },
      {
        label: "Один текст",
        note: "Около 13 вопросов · 20 мин",
        kind: "tiles",
        options: lv.map(([sub, n]) => ({ id: scopeId({ kind: "passage", n }), scope: { kind: "passage", n }, title: `Текст ${n}`, sub, level: n })),
      },
      {
        label: "Один тип вопросов",
        note: "Из разных текстов · около 20 мин",
        kind: "chips",
        options: TOPICS.reading!.map((t) => ({ id: scopeId({ kind: "topic", topic: t }), scope: { kind: "topic", topic: t }, title: t })),
      },
    ];
  }
  if (section === "listening") {
    return [
      { kind: "cards", options: [{ id: "full", scope: FULL, title: "Полный мок", sub: `4 части · ${questionsWord(40)} · около 30 мин` }] },
      {
        label: "Одна часть",
        note: `${questionsWord(10)} · запись 4–8 мин`,
        kind: "chips",
        options: ([1, 2, 3, 4] as const).map((n) => ({ id: scopeId({ kind: "lpart", n }), scope: { kind: "lpart", n }, title: `Part ${n}` })),
      },
    ];
  }
  if (section === "writing") {
    return [{
      kind: "cards",
      options: [
        { id: "full", scope: FULL, title: "Оба задания", sub: `Task 1 + Task 2 · ${WR.minutes} мин` },
        { id: scopeId({ kind: "task", n: 1 }), scope: { kind: "task", n: 1 }, title: "Только Task 1", sub: "Описание диаграммы · 20 мин" },
        { id: scopeId({ kind: "task", n: 2 }), scope: { kind: "task", n: 2 }, title: "Только Task 2", sub: "Эссе · 40 мин" },
      ],
    }];
  }
  return [];
}

/** Параметры адреса экрана мока (как ?part=…&topic=…&n=… у сайта). */
export function runParams(exam: Exam, section: Section, s: MockScope): Record<string, string> {
  const p: Record<string, string> = { exam, section };
  if (s.kind === "module") p.part = "module";
  if (s.kind === "topic") { p.part = "topic"; p.topic = s.topic; }
  if (s.kind === "passage" || s.kind === "task") { p.part = s.kind; p.n = String(s.n); }
  return p;
}

export function scopeFromParams(exam: Exam, section: Section, p: { part?: string; topic?: string; n?: string }): MockScope {
  return parseScope(exam, section, { part: p.part ?? null, topic: p.topic ?? null, n: p.n ?? null });
}

/** Адрес мока на сайте — для Writing (пока проходится там). */
export const sitePath = (exam: Exam, section: Section, s: MockScope) => `/mocks/run?exam=${exam}&section=${section}&mode=light${scopeQuery(s)}`;

/** Подробности перед стартом: что внутри и сколько длится. */
export function specLines(section: NativeSection, s: MockScope, mode: "light" | "hard" = "light"): { glyph: GlyphName; text: string }[] {
  const sat = section === "math" || section === "rw";
  const spec = section === "math" ? M : RW;
  const lines: { glyph: GlyphName; text: string }[] = [];
  if (s.kind === "full" && sat) lines.push({ glyph: "layers", text: `${spec.modules} адаптивных модуля по ${questionsWord(spec.questionsPerModule)}` }, { glyph: "history", text: `${spec.minutesPerModule} минут на модуль` });
  else if (s.kind === "module") lines.push({ glyph: "layers", text: `Только первый модуль: ${questionsWord(spec.questionsPerModule)}` }, { glyph: "history", text: `${spec.minutesPerModule} минут` });
  else if (s.kind === "topic" && sat) lines.push({ glyph: "target", text: `${questionsWord(TOPIC_QUESTIONS)} одной темы — от простых к сложным` }, { glyph: "history", text: `Около ${scopeMinutes(section, s, TOPIC_QUESTIONS, { minutes: spec.minutesPerModule, questions: spec.questionsPerModule })} минут` });
  else if (s.kind === "topic") lines.push({ glyph: "target", text: "Вопросы одного типа из разных текстов" }, { glyph: "history", text: "Около 20 минут" });
  else if (s.kind === "passage") lines.push({ glyph: "book", text: "Один текст и его вопросы, около 13" }, { glyph: "history", text: "20 минут" });
  else lines.push({ glyph: "book", text: `3 текста, ${questionsWord(RD.questions)}` }, { glyph: "history", text: `${RD.minutes} минут` });
  if (mode === "hard") lines.push({ glyph: "lock", text: "Жёсткий таймер на сервере — без паузы" });
  else lines.push({ glyph: "pause", text: "Таймер мягкий — можно поставить паузу" });
  if (sat) lines.push(mode === "hard" ? { glyph: "checkCircle", text: "Разбор — после сдачи модуля" } : { glyph: "bulb", text: "Подсказка и разбор сразу после ответа" });
  else lines.push({ glyph: "text", text: "Текст и вопросы переключаются внизу экрана" });
  lines.push({ glyph: "flag", text: "Отмечай вопросы и возвращайся к ним через сетку" });
  return lines;
}

// ───── История и лимиты ─────

const isItem = (x: unknown): x is MockHistoryItem => {
  const o = x as MockHistoryItem | null;
  return Boolean(o && typeof o === "object" && typeof o.attemptId === "string" && typeof o.finishedAt === "string" && typeof o.section === "string");
};

/** История моков из аккаунта (store.mocks сайта) + ещё не сохранённые попытки с телефона, свежие сверху. */
export function historyOf(me: Me | null, pending: MockHistoryItem[] = []): MockHistoryItem[] {
  const raw = (me?.data as unknown as { mocks?: unknown } | undefined)?.mocks;
  const list = Array.isArray(raw) ? raw.filter(isItem) : [];
  const ids = new Set(list.map((m) => m.attemptId));
  return [...list, ...pending.filter((p) => !ids.has(p.attemptId))].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}

export function speakingOf(me: Me | null): SpeakingRow[] {
  const raw = (me?.data as unknown as { speaking?: unknown } | undefined)?.speaking;
  if (!Array.isArray(raw)) return [];
  const out: SpeakingRow[] = [];
  for (const x of raw) {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o.overall !== "number" || typeof o.finishedAt !== "string" || !Number.isFinite(Date.parse(o.finishedAt))) continue;
    out.push({
      id: typeof o.id === "string" ? o.id : o.finishedAt,
      finishedAt: o.finishedAt,
      overall: o.overall,
      low: typeof o.low === "number" ? o.low : o.overall,
      high: typeof o.high === "number" ? o.high : o.overall,
      typed: o.typed === true,
      topic: typeof o.topic === "string" ? o.topic : "",
    });
  }
  return out.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
}

/** Что уже видел ученик (чтобы вопросы не повторялись) — как seenQuestions у сайта. */
export function seenOf(me: Me | null): string[] {
  const raw = (me?.data as unknown as { seenQuestions?: unknown } | undefined)?.seenQuestions;
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && x.length <= 40).slice(-3000) : [];
}
export function profileIdOf(me: Me | null): string | null {
  const v = (me?.data as unknown as { profileId?: unknown } | undefined)?.profileId;
  return typeof v === "string" && v.length <= 64 ? v : null;
}

/** Лимит Free: полный SAT-мок (полный SAT из двух секций — один), IELTS Listening и Reading — по одному в месяц;
 *  части мока — без лимита. Правила общие с сайтом — lib/mocks/limits.ts. */
export function fullMockLock(section: SectionKey, plan: "pro" | "free" | undefined, history: MockHistoryItem[]): string | null {
  if (section === "writing" || section === "speaking") return null;
  return limitLock(section === "math" || section === "rw" ? "sat" : section, monthUsage(history), LIMITS[plan === "pro" ? "pro" : "free"]);
}

/** Балл строки истории: диапазон, band, уровень части или «прервано». */
export function scoreText(h: MockHistoryItem): { main: string; sub?: string; bad?: boolean } {
  if (h.status === "interrupted") return { main: "прервано", bad: true };
  if (h.part && (h.level != null || h.raw)) return { main: h.level != null ? `уровень ≈ ${fmtNum(h.level)}` : "часть", sub: h.raw ? `верно ${fmtOf(h.raw.correct, h.raw.total)}` : undefined };
  if (h.scoreLow) return { main: `≈ ${h.scoreLow}–${h.scoreHigh}` };
  if (h.band != null) return { main: `band ≈ ${fmtNum(h.band)}` };
  return { main: "сдано" };
}

export const glyphFor = (s: Section | "speaking"): GlyphName => (s === "math" ? "math" : s === "rw" ? "text" : s === "reading" ? "book" : s === "writing" ? "pen" : s === "listening" ? "headphones" : "mic");
export const toneFor = (s: Section | "speaking"): Tone => (s === "math" || s === "rw" ? "blue" : "orange");

export const shortDate = (iso: string) => fmtDate(iso, { day: "numeric", month: "short", timeZone: "Asia/Tashkent" });

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export { isPartial, scopeLabel };
