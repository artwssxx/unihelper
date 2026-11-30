// Вопросы уроков разных типов и их проверка (чистые функции). Типы и правила проверки перенесены из IHT LMS
// (ihsp-backend: lms/domain/step_content.py, learning/grading.py) с разрешения автора:
// один ответ, несколько ответов, текст, число, порядок, сопоставление, таблица, пропуски, число по формуле
// со случайными значениями и формула (сравнение выражений в случайных точках).
// Ответы проверяет сервер; клиент получает вопрос без правильных ответов (publicQuestion).

import { parse } from "@/lib/calc/parse";
import { Compiler } from "@/lib/calc/evaluate";

export const QUIZ_TYPES = ["single", "multiple", "text", "number", "sorting", "matching", "table", "blanks", "random_number", "formula"] as const;
export type QuizType = (typeof QUIZ_TYPES)[number];

export const QUIZ_TYPE_LABEL: Record<QuizType, string> = {
  single: "Один ответ", multiple: "Несколько ответов", text: "Ответ словом", number: "Число", sorting: "Порядок",
  matching: "Сопоставление", table: "Таблица", blanks: "Пропуски", random_number: "Задача с числами", formula: "Формула",
};

export interface QuizOption { id: string; text: string; correct?: boolean }
export interface QuizPair { id: string; left: string; right: string }
export interface QuizVar { name: string; min: number; max: number; integer?: boolean }

export interface QuizQuestion {
  id: string;
  type: QuizType;
  /** Условие. В «пропусках» места ответов — {{1}}, {{2}}…; в задаче с числами значения — {a}, {b}… */
  prompt: string;
  explanation?: string;
  domain?: string;
  /** single/multiple — варианты с отметкой correct; sorting — элементы в правильном порядке. */
  options?: QuizOption[];
  /** text — принимаемые ответы (без учёта регистра). */
  accepted?: string[];
  /** number — правильное значение и допуск. */
  value?: number;
  tolerance?: number;
  /** matching — левый элемент и его пара справа. */
  pairs?: QuizPair[];
  /** table — отметить ячейки: correct[строка][столбец]. */
  table?: { rows: string[]; columns: string[]; correct: boolean[][] };
  /** blanks — принимаемые ответы для каждого пропуска по порядку. */
  blanks?: { accepted: string[] }[];
  /** random_number — значения выпадают по сиду, ответ — формула от них. */
  random?: { variables: QuizVar[]; formula: string; tolerance?: number };
  /** formula — ожидаемое выражение (сравнивается в случайных точках). */
  formula?: { expression: string; variables?: string[] };
}

/** Ответ ученика: поле по типу вопроса. */
export interface QuizAnswer {
  optionIds?: string[];
  text?: string;
  number?: number | string;
  pairs?: Record<string, string>;
  cells?: string[];
  texts?: string[];
  /** Сид задачи с числами (из publicQuestion). */
  seed?: number;
}

/** Вопрос для клиента: без правильных ответов, порядок и пары справа перемешаны. */
export interface PublicQuizQuestion {
  id: string;
  type: QuizType;
  prompt: string;
  domain?: string;
  options?: { id: string; text: string }[];
  /** matching: левые элементы по порядку и перемешанные правые. */
  left?: { id: string; text: string }[];
  right?: { id: string; text: string }[];
  table?: { rows: string[]; columns: string[] };
  blanks?: number;
  seed?: number;
  variables?: string[];
}

export interface QuizGrade {
  id: string;
  correct: boolean;
  /** Доля верного (для порядка, сопоставления, таблицы, пропусков). */
  partial: number;
  /** Правильный ответ строкой и в форме ответа (для подсветки) — только после проверки. */
  expected: string;
  key: QuizAnswer;
  /** Пропуски: верно ли каждое поле (принимаются и другие формы, не только первая). */
  parts?: boolean[];
  explanation: string;
}

// ── Случайность по сиду ──

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(list: T[], seed: number): T[] {
  const r = rng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Порядок не должен совпасть с правильным (для 2+ элементов).
  if (out.length > 1 && out.every((x, i) => x === list[i])) out.push(out.shift()!);
  return out;
}

// ── Формулы ──

const evalCache = new Map<string, ((env: Record<string, number>) => number) | null>();
/** Выражение → функция от переменных (разбор калькулятора, без eval). null — не разбирается. */
export function compileExpr(src: string, vars: string[]): ((env: Record<string, number>) => number) | null {
  const key = `${vars.join(",")}|${src}`;
  if (evalCache.has(key)) return evalCache.get(key)!;
  let fn: ((env: Record<string, number>) => number) | null = null;
  try {
    const st = parse(src.replace(/·|×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, "."));
    if (st.op === null) {
      const f = new Compiler({ vars: new Map(), fns: new Map() }).compile(st.lhs, new Set(vars));
      fn = (env) => {
        const v = f(env);
        return typeof v === "number" ? v : NaN;
      };
    }
  } catch {
    fn = null;
  }
  if (evalCache.size > 500) evalCache.clear();
  evalCache.set(key, fn);
  return fn;
}

/** Значения переменных задачи с числами для сида. */
export function paramsFor(q: Pick<QuizQuestion, "id" | "random">, seed: number): Record<string, number> {
  const r = rng(hash(q.id) ^ seed);
  const out: Record<string, number> = {};
  for (const v of q.random?.variables ?? []) {
    const x = v.min + r() * (v.max - v.min);
    out[v.name] = v.integer === false ? Math.round(x * 100) / 100 : Math.round(x);
  }
  return out;
}
const fill = (prompt: string, params: Record<string, number>) => prompt.replace(/\{([a-z])\}/g, (m, n: string) => (n in params ? String(params[n]).replace(".", ",") : m));
const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000)).replace(".", ",");

// ── Для клиента ──

export function publicQuestion(q: QuizQuestion, seed = 1): PublicQuizQuestion {
  const base: PublicQuizQuestion = { id: q.id, type: q.type, prompt: q.prompt, ...(q.domain ? { domain: q.domain } : {}) };
  const opts = (q.options ?? []).map(({ id, text }) => ({ id, text }));
  switch (q.type) {
    case "single":
    case "multiple":
      return { ...base, options: opts };
    case "sorting":
      return { ...base, options: shuffled(opts, hash(q.id) ^ seed) };
    case "matching": {
      const pairs = q.pairs ?? [];
      return { ...base, left: pairs.map((p) => ({ id: p.id, text: p.left })), right: shuffled(pairs.map((p) => ({ id: p.id, text: p.right })), hash(q.id) ^ seed) };
    }
    case "table":
      return { ...base, table: { rows: q.table?.rows ?? [], columns: q.table?.columns ?? [] } };
    case "blanks":
      return { ...base, blanks: q.blanks?.length ?? 0 };
    case "random_number":
      return { ...base, prompt: fill(q.prompt, paramsFor(q, seed)), seed };
    case "formula":
      return { ...base, variables: q.formula?.variables ?? ["x"] };
    default:
      return base;
  }
}

// ── Проверка ──

const norm = (s: string) => s.trim().toLowerCase().replace(/ё/g, "е").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").replace(/[.!]$/, "");
const sameText = (a: string, accepted: string[]) => accepted.some((x) => norm(x) === norm(a));
/** Есть ли что проверять (кнопка «Проверить» активна, когда ответ есть на все вопросы). */
export function isAnswered(q: Pick<PublicQuizQuestion, "type" | "blanks" | "left">, a: QuizAnswer | undefined): boolean {
  if (q.type === "sorting" || q.type === "table") return true; // порядок и пустая таблица — тоже ответ
  if (!a) return false;
  switch (q.type) {
    case "single":
    case "multiple": return Boolean(a.optionIds?.length);
    case "matching": return Object.values(a.pairs ?? {}).filter(Boolean).length === (q.left?.length ?? 0);
    case "blanks": return (a.texts ?? []).filter((t) => t?.trim()).length === (q.blanks ?? 0);
    case "number":
    case "random_number": return toNumber(a.number ?? a.text) !== null;
    default: return Boolean(a.text?.trim());
  }
}

/** Число из ответа: запятая, минус «−», дробь «3/4». */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim().replace(/\s/g, "").replace(",", ".").replace("−", "-");
  const m = s.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  const n = m ? Number(m[1]) / Number(m[2]) : /^-?\d*\.?\d+(e-?\d+)?$/i.test(s) ? Number(s) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Правильный ответ строкой — показывается после проверки. */
export function expectedText(q: QuizQuestion, seed = 1): string {
  switch (q.type) {
    case "single":
    case "multiple":
      return (q.options ?? []).filter((o) => o.correct).map((o) => o.text).join("; ");
    case "text":
      return q.accepted?.[0] ?? "";
    case "number":
      return fmtNum(q.value ?? 0);
    case "sorting":
      return (q.options ?? []).map((o) => o.text).join(" → ");
    case "matching":
      return (q.pairs ?? []).map((p) => `${p.left} — ${p.right}`).join("; ");
    case "table":
      return (q.table?.rows ?? []).map((r, i) => `${r}: ${(q.table?.columns ?? []).filter((_, j) => q.table?.correct[i]?.[j]).join(", ") || "—"}`).join("; ");
    case "blanks":
      return (q.blanks ?? []).map((b, i) => `${i + 1}) ${b.accepted[0] ?? ""}`).join("; ");
    case "random_number": {
      const vars = (q.random?.variables ?? []).map((v) => v.name);
      const v = compileExpr(q.random?.formula ?? "", vars)?.(paramsFor(q, seed));
      return v === undefined || !Number.isFinite(v) ? "" : fmtNum(v);
    }
    case "formula":
      return q.formula?.expression ?? "";
  }
}

/** Правильный ответ в форме ответа ученика (как correct_answer_of в IHT). */
export function answerKey(q: QuizQuestion, seed = 1): QuizAnswer {
  switch (q.type) {
    case "single":
    case "multiple": return { optionIds: (q.options ?? []).filter((o) => o.correct).map((o) => o.id) };
    case "sorting": return { optionIds: (q.options ?? []).map((o) => o.id) };
    case "matching": return { pairs: Object.fromEntries((q.pairs ?? []).map((p) => [p.id, p.id])) };
    case "table": return { cells: (q.table?.correct ?? []).flatMap((row, i) => row.map((on, j) => (on ? `${i}:${j}` : "")).filter(Boolean)) };
    case "blanks": return { texts: (q.blanks ?? []).map((b) => b.accepted[0] ?? "") };
    case "number": return { number: q.value };
    case "random_number": return { number: expectedText(q, seed), seed };
    case "text":
    case "formula": return { text: expectedText(q, seed) };
  }
}

/** Проверка одного ответа: всё или ничего (как в IHT), плюс доля верного для подсказки. */
export function gradeQuestion(q: QuizQuestion, a: QuizAnswer | null | undefined): QuizGrade {
  const seed = typeof a?.seed === "number" ? a.seed : 1;
  const out = (correct: boolean, partial = correct ? 1 : 0): QuizGrade => ({ id: q.id, correct, partial: Math.max(0, Math.min(1, partial)), expected: expectedText(q, seed), key: answerKey(q, seed), explanation: q.explanation ?? "" });
  if (!a) return out(false);
  switch (q.type) {
    case "single":
    case "multiple": {
      const chosen = new Set(a.optionIds ?? []);
      const right = new Set((q.options ?? []).filter((o) => o.correct).map((o) => o.id));
      const hits = [...chosen].filter((x) => right.has(x)).length;
      const ok = chosen.size > 0 && hits === right.size && chosen.size === right.size;
      return out(ok, right.size ? (hits - (chosen.size - hits)) / right.size : 0);
    }
    case "text":
      return out(typeof a.text === "string" && sameText(a.text, q.accepted ?? []));
    case "number": {
      const n = toNumber(a.number ?? a.text);
      return out(n !== null && q.value !== undefined && Math.abs(n - q.value) <= Math.max(q.tolerance ?? 0, 1e-9));
    }
    case "sorting": {
      const want = (q.options ?? []).map((o) => o.id);
      const got = a.optionIds ?? [];
      const inPlace = want.filter((id, i) => got[i] === id).length;
      return out(want.length > 0 && got.length === want.length && inPlace === want.length, want.length ? inPlace / want.length : 0);
    }
    case "matching": {
      const pairs = q.pairs ?? [];
      const given = a.pairs ?? {};
      const hits = pairs.filter((p) => given[p.id] === p.id).length;
      return out(pairs.length > 0 && hits === pairs.length && Object.keys(given).length === pairs.length, pairs.length ? hits / pairs.length : 0);
    }
    case "table": {
      const want = new Set<string>();
      q.table?.correct.forEach((row, i) => row.forEach((on, j) => on && want.add(`${i}:${j}`)));
      const got = new Set(a.cells ?? []);
      const cells = (q.table?.rows.length ?? 0) * (q.table?.columns.length ?? 0);
      let same = 0;
      for (let i = 0; i < (q.table?.rows.length ?? 0); i++) for (let j = 0; j < (q.table?.columns.length ?? 0); j++) if (want.has(`${i}:${j}`) === got.has(`${i}:${j}`)) same++;
      return out(cells > 0 && same === cells && [...got].every((c) => /^\d+:\d+$/.test(c)), cells ? same / cells : 0);
    }
    case "blanks": {
      const blanks = q.blanks ?? [];
      const texts = a.texts ?? [];
      const parts = blanks.map((b, i) => typeof texts[i] === "string" && sameText(texts[i], b.accepted));
      const hits = parts.filter(Boolean).length;
      return { ...out(blanks.length > 0 && hits === blanks.length, blanks.length ? hits / blanks.length : 0), parts };
    }
    case "random_number": {
      const vars = (q.random?.variables ?? []).map((v) => v.name);
      const want = compileExpr(q.random?.formula ?? "", vars)?.(paramsFor(q, seed));
      const n = toNumber(a.number ?? a.text);
      return out(n !== null && want !== undefined && Number.isFinite(want) && Math.abs(n - want) <= Math.max(q.random?.tolerance ?? 0.01, 1e-9));
    }
    case "formula":
      return out(typeof a.text === "string" && sameExpression(q.formula?.expression ?? "", a.text, q.formula?.variables ?? ["x"], q.id));
  }
}

/** Два выражения равны, если совпадают в 8 случайных точках (сид — ID вопроса). */
export function sameExpression(expected: string, given: string, vars: string[], seedKey = "f"): boolean {
  const f = compileExpr(expected, vars), g = compileExpr(given, vars);
  if (!f || !g || !given.trim()) return false;
  const r = rng(hash(seedKey));
  let checked = 0;
  for (let k = 0; k < 40 && checked < 8; k++) {
    const env = Object.fromEntries(vars.map((v) => [v, Math.round((r() * 8 - 3) * 1000) / 1000 || 0.5]));
    const a = f(env), b = g(env);
    if (!Number.isFinite(a)) continue;
    if (!Number.isFinite(b) || Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a))) return false;
    checked++;
  }
  return checked >= 3;
}

/** Ошибки в вопросе урока (для админки и тестов контента); пусто — вопрос корректен. */
export function quizProblems(q: QuizQuestion): string[] {
  const p: string[] = [];
  const opts = q.options ?? [];
  if (!q.prompt.trim()) p.push("нет условия");
  if (q.type === "single" && opts.filter((o) => o.correct).length !== 1) p.push("нужен ровно один верный вариант");
  if (q.type === "multiple" && !opts.some((o) => o.correct)) p.push("нет верных вариантов");
  if ((q.type === "single" || q.type === "multiple") && opts.length < 2) p.push("меньше двух вариантов");
  if (q.type === "sorting" && opts.length < 2) p.push("в порядке меньше двух элементов");
  if (new Set(opts.map((o) => o.id)).size !== opts.length) p.push("повторяются ID вариантов");
  if (q.type === "text" && !q.accepted?.length) p.push("нет принимаемых ответов");
  if (q.type === "number" && typeof q.value !== "number") p.push("нет числа-ответа");
  if (q.type === "matching" && (q.pairs?.length ?? 0) < 2) p.push("в сопоставлении меньше двух пар");
  if (q.type === "table") {
    const t = q.table;
    if (!t || !t.rows.length || !t.columns.length || t.correct.length !== t.rows.length || t.correct.some((r) => r.length !== t.columns.length)) p.push("размер таблицы не совпадает с отметками");
  }
  if (q.type === "blanks") {
    const marks = [...q.prompt.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    if (!q.blanks?.length || marks.length !== q.blanks.length || marks.some((n, i) => n !== i + 1)) p.push("пропуски {{1}}, {{2}}… не совпадают со списком ответов");
    if (q.blanks?.some((b) => !b.accepted.length)) p.push("у пропуска нет ответа");
  }
  if (q.type === "random_number") {
    const vars = (q.random?.variables ?? []).map((v) => v.name);
    if (!vars.length || !q.random?.formula || !compileExpr(q.random.formula, vars)) p.push("формула ответа не разбирается");
    if (q.random?.variables.some((v) => v.min > v.max || !/^[a-z]$/.test(v.name))) p.push("переменные — одна латинская буква, min ≤ max");
  }
  if (q.type === "formula" && !compileExpr(q.formula?.expression ?? "", q.formula?.variables ?? ["x"])) p.push("формула не разбирается");
  return p;
}
