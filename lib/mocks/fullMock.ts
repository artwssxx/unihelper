// Итоги нескольких секций: Overall IELTS по официальному правилу округления и сумма SAT.

/**
 * Overall IELTS — среднее band секций, округлённое до половины балла: .25 → вверх до .5, .75 → вверх до целого
 * (ielts.org, «IELTS scoring in detail»: 6.25 → 6.5, 3.875 → 4.0, 6.125 → 6.0). Пустой список — null.
 */
export function ieltsOverall(bands: (number | null | undefined)[]): number | null {
  const xs = bands.filter((b): b is number => typeof b === "number" && Number.isFinite(b));
  if (!xs.length) return null;
  const avg = xs.reduce((s, b) => s + b, 0) / xs.length;
  return Math.floor(avg * 2 + 0.5 + 1e-9) / 2;
}

// ───── Полный мок: несколько секций одной попыткой ─────
// SAT: Reading and Writing → перерыв 10 минут → Math (порядок и перерыв — как на digital SAT, College Board);
// итог 400–1600 — сумма диапазонов секций, примерная оценка. IELTS: Listening → Reading → Writing (порядок письменной
// части экзамена), по желанию — Speaking в конце; Overall — по правилу округления ielts.org. У каждой секции —
// своя попытка и свой токен (mock_attempts.parent_id = ID полного мока). Состояние — store.fullMocks (синхронизируется).

export type FullKind = "sat" | "ielts";
export type FullSection = "rw" | "math" | "listening" | "reading" | "writing" | "speaking";
export interface FullStep {
  section: FullSection;
  status: "todo" | "done" | "interrupted";
  attemptId?: string;
  low?: number;
  high?: number;
  band?: number | null;
  finishedAt?: string;
}
export interface FullMock {
  id: string;
  kind: FullKind;
  mode: "light" | "hard";
  speaking: boolean;
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
  steps: FullStep[];
  /** SAT: перерыв между Reading and Writing и Math — до какого времени (ISO). */
  breakUntil?: string | null;
}

/** Перерыв между секциями digital SAT — 10 минут (College Board, «What to expect on test day»). */
export const SAT_BREAK_SEC = 600;
export const FULL_TITLE: Record<FullKind, string> = { sat: "Полный SAT", ielts: "Полный IELTS" };
export const STEP_TITLE: Record<FullSection, string> = {
  rw: "Reading and Writing", math: "Math", listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking",
};
export const sectionExam = (s: FullSection): "sat" | "ielts" => (s === "rw" || s === "math" ? "sat" : "ielts");

export function fullSections(kind: FullKind, speaking: boolean): FullSection[] {
  return kind === "sat" ? ["rw", "math"] : ["listening", "reading", "writing", ...(speaking ? (["speaking"] as const) : [])];
}

export function newFullMock(o: { id: string; kind: FullKind; mode: "light" | "hard"; speaking?: boolean; now?: Date }): FullMock {
  const at = (o.now ?? new Date()).toISOString();
  const speaking = o.kind === "ielts" && Boolean(o.speaking);
  return { id: o.id, kind: o.kind, mode: o.mode, speaking, startedAt: at, updatedAt: at, steps: fullSections(o.kind, speaking).map((section) => ({ section, status: "todo" })), breakUntil: null };
}

/** Номер текущей секции; null — мок закончен (все секции пройдены или одна прервана). */
export function currentStep(f: FullMock): number | null {
  if (f.finishedAt || f.steps.some((s) => s.status === "interrupted")) return null;
  const i = f.steps.findIndex((s) => s.status === "todo");
  return i < 0 ? null : i;
}

/**
 * Секция закончена (или прервана в хард-режиме). Прерванная секция завершает полный мок без итога. После Reading and
 * Writing у SAT начинается 10-минутный перерыв. Повторная запись той же попытки ничего не меняет.
 */
export function completeStep(f: FullMock, section: FullSection, rec: Omit<FullStep, "section" | "status"> & { status: "done" | "interrupted" }, now: Date = new Date()): FullMock {
  const i = f.steps.findIndex((s) => s.section === section);
  if (i < 0 || f.finishedAt || f.steps[i].status !== "todo") return f;
  const steps = f.steps.map((s, k) => (k === i ? { ...s, ...rec, section, finishedAt: rec.finishedAt ?? now.toISOString() } : s));
  const next: FullMock = { ...f, steps, updatedAt: now.toISOString() };
  if (rec.status === "interrupted" || steps.every((s) => s.status !== "todo")) next.finishedAt = now.toISOString();
  next.breakUntil = f.kind === "sat" && section === "rw" && rec.status === "done" ? new Date(now.getTime() + SAT_BREAK_SEC * 1000).toISOString() : null;
  return next;
}

/** Секунды до конца перерыва SAT (0 — перерыва нет или он кончился). */
export function breakLeft(f: FullMock, now: Date = new Date()): number {
  if (!f.breakUntil || currentStep(f) == null) return 0;
  return Math.max(0, Math.ceil((Date.parse(f.breakUntil) - now.getTime()) / 1000));
}

export interface FullSummary {
  finished: boolean;
  interrupted: FullSection | null;
  /** SAT: сумма диапазонов секций 400–1600 (только когда обе секции пройдены с баллом). */
  sat: { low: number; high: number } | null;
  /** IELTS: Overall по пройденным секциям с band; sections — сколько секций вошло; full — все четыре. */
  overall: { band: number; sections: number; full: boolean } | null;
}

export function fullSummary(f: FullMock): FullSummary {
  const interrupted = f.steps.find((s) => s.status === "interrupted")?.section ?? null;
  const finished = Boolean(f.finishedAt);
  const done = f.steps.filter((s) => s.status === "done");
  let sat: FullSummary["sat"] = null;
  let overall: FullSummary["overall"] = null;
  if (f.kind === "sat" && !interrupted) {
    const rw = done.find((s) => s.section === "rw"), math = done.find((s) => s.section === "math");
    if (rw?.low && rw.high && math?.low && math.high) sat = { low: rw.low + math.low, high: rw.high + math.high };
  }
  if (f.kind === "ielts" && !interrupted && finished) {
    const bands = done.map((s) => s.band).filter((b): b is number => typeof b === "number");
    const band = ieltsOverall(bands);
    if (band != null) overall = { band, sections: bands.length, full: bands.length === 4 };
  }
  return { finished, interrupted, sat, overall };
}

/** Подпись итога IELTS: все 4 секции — «Overall», иначе — честно, по скольким секциям и что это примерно. */
export function overallLabel(o: NonNullable<FullSummary["overall"]>): string {
  if (o.full) return "Overall — примерная оценка";
  return `Overall по ${o.sections} ${o.sections === 1 ? "секции" : "секциям"} — примерно`;
}

/** Адрес секции полного мока: мок на экране экзамена или Speaking на своей странице. */
export function stepHref(f: FullMock, i: number): string {
  const s = f.steps[i].section;
  if (s === "speaking") return `/mocks/speaking?full=${f.id}`;
  return `/mocks/run?exam=${sectionExam(s)}&section=${s}&mode=${f.mode}&full=${f.id}`;
}

/** Сколько полных моков храним (в браузере, в приложении и в аккаунте). */
export const FULL_KEEP = 20;
const SECTIONS: FullSection[] = ["rw", "math", "listening", "reading", "writing", "speaking"];
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);

/**
 * Полные моки из данных ученика: только записи нужной формы (старые и чужие поля не ломают экран — сайт и приложение
 * читают одни данные). Неизвестная секция или статус — запись отбрасывается целиком.
 */
export function cleanFullMocks(raw: unknown): FullMock[] {
  if (!Array.isArray(raw)) return [];
  const out: FullMock[] = [];
  for (const x of raw) {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o !== "object" || typeof o.id !== "string" || (o.kind !== "sat" && o.kind !== "ielts") || !Array.isArray(o.steps)) continue;
    if (typeof o.startedAt !== "string" || !Number.isFinite(Date.parse(o.startedAt))) continue;
    const steps: FullStep[] = [];
    for (const st of o.steps as Record<string, unknown>[]) {
      if (!st || !SECTIONS.includes(st.section as FullSection) || !["todo", "done", "interrupted"].includes(st.status as string)) break;
      steps.push({
        section: st.section as FullSection,
        status: st.status as FullStep["status"],
        ...(typeof st.attemptId === "string" ? { attemptId: st.attemptId } : {}),
        ...(num(st.low) != null ? { low: num(st.low) } : {}),
        ...(num(st.high) != null ? { high: num(st.high) } : {}),
        ...(st.band === null || num(st.band) != null ? { band: (st.band as number | null) } : {}),
        ...(typeof st.finishedAt === "string" ? { finishedAt: st.finishedAt } : {}),
      });
    }
    if (steps.length !== (o.steps as unknown[]).length || !steps.length) continue;
    out.push({
      id: o.id, kind: o.kind, mode: o.mode === "hard" ? "hard" : "light", speaking: o.speaking === true,
      startedAt: o.startedAt, updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : o.startedAt,
      ...(typeof o.finishedAt === "string" ? { finishedAt: o.finishedAt } : {}),
      steps, breakUntil: typeof o.breakUntil === "string" ? o.breakUntil : null,
    });
  }
  return out;
}

/**
 * Слияние двух копий (браузер или приложение и аккаунт): по id — более свежая запись целиком (шаги разных версий
 * не смешиваем), по времени начала, не больше FULL_KEEP последних.
 */
export function mergeFullMocks(a: unknown, b: unknown): FullMock[] {
  const m = new Map<string, FullMock>();
  for (const f of [...cleanFullMocks(a), ...cleanFullMocks(b)]) {
    const cur = m.get(f.id);
    if (!cur || f.updatedAt > cur.updatedAt) m.set(f.id, f);
  }
  return [...m.values()].sort((x, y) => x.startedAt.localeCompare(y.startedAt)).slice(-FULL_KEEP);
}

/** Незаконченный полный мок, начатый не раньше чем неделю назад (для карточки «Продолжить»). */
export function activeFull(list: FullMock[] | undefined, now: Date = new Date()): FullMock | null {
  return [...(list ?? [])].filter((f) => !f.finishedAt && now.getTime() - Date.parse(f.startedAt) < 7 * 86_400_000).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}
