// Таймер учёбы: секундомер и помидоро (25/5 или свои длины), предмет занятия, сессии и статистика по дням Ташкента.
// Идущий таймер хранится моментами времени (когда запущен, сколько накоплено до паузы), а не тиками: он «идёт»
// между переходами, перезагрузками и закрытой вкладкой, а итог считается при следующем открытии (advance).
// ID сессии — из момента начала фазы: две вкладки, посчитавшие одну и ту же фазу, дают одну запись.
// Монет за время нет — его нельзя проверить. Чистые функции без часов и хранилища, с тестами.

export const SUBJECTS = ["sat-math", "sat-rw", "ielts", "essay", "school", "other"] as const;
export type Subject = (typeof SUBJECTS)[number];
export const SUBJECT_LABEL: Record<Subject, string> = { "sat-math": "SAT Math", "sat-rw": "SAT Reading and Writing", ielts: "IELTS", essay: "Эссе", school: "Школа", other: "Другое" };
export const isSubject = (v: unknown): v is Subject => typeof v === "string" && (SUBJECTS as readonly string[]).includes(v);

export type TimerMode = "stopwatch" | "pomodoro";

export interface StudySession {
  id: string;
  subject: Subject;
  /** Начало занятия, ISO. */
  start: string;
  /** Минуты занятия (перерывы помидоро не входят). */
  min: number;
  mode: TimerMode;
}

export interface TimerState {
  mode: TimerMode;
  subject: Subject;
  /** У секундомера — всегда focus. */
  phase: "focus" | "break";
  /** Момент, с которого идёт текущий отрезок (мс); null — пауза или ждёт старта следующего помидора. */
  runningSince: number | null;
  /** Накоплено в текущей фазе до паузы, мс. */
  acc: number;
  /** Начало текущей фазы (первый запуск), мс; null — фаза ещё не начиналась. */
  phaseStart: number | null;
  focusMin: number;
  breakMin: number;
  /** Сколько помидоров завершено подряд в этой серии. */
  rounds: number;
}

export const POMODORO = { focusMin: 25, breakMin: 5 };
export const FOCUS_RANGE = [5, 90] as const;
export const BREAK_RANGE = [1, 30] as const;
/** Секундомер, забытый включённым, останавливается сам через 6 часов (столько и записывается). */
export const MAX_SESSION_MIN = 360;
/** Сколько сессий храним (примерно год ежедневных занятий). */
export const MAX_SESSIONS = 1000;

const MIN = 60_000;
const DAY = 86_400_000;
const TASH = 5 * 3_600_000;
const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)));

/** День по Ташкенту, «2026-12-29». */
export const tashDay = (ms: number) => new Date(ms + TASH).toISOString().slice(0, 10);
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`) - TASH;

// ── Таймер ─────────────────────────────────────────────────────────────────

export function startTimer(mode: TimerMode, subject: Subject, now: number, opts: { focusMin?: number; breakMin?: number } = {}): TimerState {
  return {
    mode, subject, phase: "focus", runningSince: now, acc: 0, phaseStart: now,
    focusMin: clamp(opts.focusMin ?? POMODORO.focusMin, FOCUS_RANGE), breakMin: clamp(opts.breakMin ?? POMODORO.breakMin, BREAK_RANGE), rounds: 0,
  };
}

/** Прошло в текущей фазе, мс (у секундомера — не больше 6 часов). */
export function elapsedMs(s: TimerState, now: number): number {
  const e = Math.max(0, s.acc + (s.runningSince != null ? now - s.runningSince : 0));
  return Math.min(e, phaseLength(s));
}

/** Длина текущей фазы, мс: помидоро — фокус или перерыв, секундомер — предел 6 часов. */
export function phaseLength(s: Pick<TimerState, "mode" | "phase" | "focusMin" | "breakMin">): number {
  if (s.mode === "stopwatch") return MAX_SESSION_MIN * MIN;
  return (s.phase === "focus" ? s.focusMin : s.breakMin) * MIN;
}

export const remainingMs = (s: TimerState, now: number) => Math.max(0, phaseLength(s) - elapsedMs(s, now));
export const isRunning = (s: TimerState | null | undefined) => Boolean(s && s.runningSince != null);
/** Помидоро ждёт старта следующего фокуса (перерыв закончился). */
export const isWaiting = (s: TimerState | null | undefined) => Boolean(s && s.mode === "pomodoro" && s.runningSince == null && s.phaseStart == null);

export function pauseTimer(s: TimerState, now: number): TimerState {
  if (s.runningSince == null) return s;
  return { ...s, acc: elapsedMs(s, now), runningSince: null };
}

export function resumeTimer(s: TimerState, now: number): TimerState {
  if (s.runningSince != null) return s;
  return { ...s, runningSince: now, phaseStart: s.phaseStart ?? now };
}

const sessionOf = (s: TimerState, startMs: number, ms: number): StudySession | null => {
  const min = Math.min(MAX_SESSION_MIN, Math.floor(ms / MIN));
  return min >= 1 ? { id: `st-${startMs.toString(36)}`, subject: s.subject, start: new Date(startMs).toISOString(), min, mode: s.mode } : null;
};

export type TimerEvent = "focus_done" | "break_done" | "capped";

/**
 * Довести таймер до момента now: завершённый фокус помидоро — сессия и перерыв (с момента конца фокуса),
 * завершённый перерыв — ждём старта следующего фокуса; секундомер дольше 6 часов — сессия на 6 часов и стоп.
 */
export function advance(s: TimerState | null, now: number): { state: TimerState | null; sessions: StudySession[]; events: TimerEvent[] } {
  const sessions: StudySession[] = [];
  const events: TimerEvent[] = [];
  let cur = s;
  for (let guard = 0; cur && cur.runningSince != null && guard < 4; guard++) {
    const len = phaseLength(cur);
    const total = cur.acc + (now - cur.runningSince);
    if (total < len) break;
    const endAt = cur.runningSince + (len - cur.acc);
    if (cur.mode === "stopwatch") {
      const x = sessionOf(cur, cur.phaseStart ?? cur.runningSince, len);
      if (x) sessions.push(x);
      events.push("capped");
      cur = null;
      break;
    }
    if (cur.phase === "focus") {
      const x = sessionOf(cur, cur.phaseStart ?? cur.runningSince, len);
      if (x) sessions.push(x);
      events.push("focus_done");
      cur = { ...cur, phase: "break", runningSince: endAt, acc: 0, phaseStart: endAt, rounds: cur.rounds + 1 };
    } else {
      events.push("break_done");
      cur = { ...cur, phase: "focus", runningSince: null, acc: 0, phaseStart: null };
    }
  }
  return { state: cur, sessions, events };
}

/** Остановить: записываем, сколько успел позаниматься (от минуты), перерыв не считается. */
export function stopTimer(s: TimerState, now: number): StudySession[] {
  const { state, sessions } = advance(s, now);
  if (!state || state.phase !== "focus" || state.phaseStart == null) return sessions;
  const x = sessionOf(state, state.phaseStart, elapsedMs(state, now));
  return x ? [...sessions, x] : sessions;
}

/** Пропустить перерыв или начать следующий помидор сразу. */
export function nextFocus(s: TimerState, now: number): TimerState {
  return { ...s, phase: "focus", runningSince: now, acc: 0, phaseStart: now };
}

/** Минуты идущего сейчас фокуса — для «сегодня» до остановки. */
export function liveMinutes(s: TimerState | null | undefined, now: number): number {
  if (!s || s.phase !== "focus" || s.phaseStart == null) return 0;
  return Math.floor(elapsedMs(s, now) / MIN);
}

/** Сохранённый таймер из localStorage: только целые поля, иначе null. */
export function readTimer(raw: unknown): TimerState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  if ((r.mode !== "stopwatch" && r.mode !== "pomodoro") || !isSubject(r.subject) || (r.phase !== "focus" && r.phase !== "break")) return null;
  const acc = num(r.acc);
  if (acc == null || acc < 0) return null;
  return {
    mode: r.mode, subject: r.subject, phase: r.mode === "stopwatch" ? "focus" : r.phase, runningSince: num(r.runningSince), acc, phaseStart: num(r.phaseStart),
    focusMin: clamp(num(r.focusMin) ?? POMODORO.focusMin, FOCUS_RANGE), breakMin: clamp(num(r.breakMin) ?? POMODORO.breakMin, BREAK_RANGE), rounds: Math.max(0, Math.floor(num(r.rounds) ?? 0)),
  };
}

/** «1:05:09» / «25:00». */
export function clock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** «45 мин», «1 ч 20 мин», «2 ч». */
export function fmtMinutes(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} ч ${r} мин` : `${h} ч`;
}

// ── Сессии и статистика ────────────────────────────────────────────────────

/** Сессии из хранилища (в том числе с другого устройства): только целые записи. */
export function cleanSessions(xs: unknown): StudySession[] {
  if (!Array.isArray(xs)) return [];
  const out: StudySession[] = [];
  for (const x of xs) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    if (typeof r.id !== "string" || r.id.length > 40 || !isSubject(r.subject) || typeof r.start !== "string" || Number.isNaN(Date.parse(r.start))) continue;
    const min = typeof r.min === "number" ? Math.round(r.min) : NaN;
    if (!(min >= 1 && min <= MAX_SESSION_MIN)) continue;
    out.push({ id: r.id, subject: r.subject, start: new Date(Date.parse(r.start)).toISOString(), min, mode: r.mode === "pomodoro" ? "pomodoro" : "stopwatch" });
  }
  return out;
}

/** Слияние двух копий (браузер и аккаунт): объединяем по id, удалённые не возвращаем, последние MAX_SESSIONS по времени. */
export function mergeSessions(a: unknown, b: unknown, removed: readonly string[] = []): StudySession[] {
  const gone = new Set(removed);
  const m = new Map<string, StudySession>();
  for (const x of [...cleanSessions(a), ...cleanSessions(b)]) if (!gone.has(x.id)) m.set(x.id, x);
  return [...m.values()].sort((x, y) => x.start.localeCompare(y.start)).slice(-MAX_SESSIONS);
}

/** Понедельник недели (день Ташкента) для дня day. */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - dow * DAY).toISOString().slice(0, 10);
}

export interface StudyStats {
  today: number;
  week: number;
  /** Дней подряд с занятиями; сегодня ещё можно успеть — серия не обрывается. */
  streak: number;
  total: number;
  /** Минуты по предметам за эту неделю (по убыванию). */
  bySubject: { subject: Subject; min: number }[];
  /** Последние 7 дней, от старых к сегодня. */
  days: { day: string; min: number }[];
}

/** Статистика по дням Ташкента; live — минуты идущего сейчас фокуса (считаются сегодняшними). */
export function studyStats(sessions: readonly StudySession[], now: number, live: { subject: Subject; min: number } | null = null): StudyStats {
  const byDay = new Map<string, number>();
  const today = tashDay(now);
  const mon = weekStart(today);
  const weekSubj = new Map<Subject, number>();
  let total = 0;
  const add = (day: string, subject: Subject, min: number) => {
    byDay.set(day, (byDay.get(day) ?? 0) + min);
    total += min;
    if (day >= mon && day <= today) weekSubj.set(subject, (weekSubj.get(subject) ?? 0) + min);
  };
  for (const x of sessions) add(tashDay(Date.parse(x.start)), x.subject, x.min);
  if (live && live.min > 0) add(today, live.subject, live.min);

  let week = 0;
  for (const [d, n] of byDay) if (d >= mon && d <= today) week += n;
  let streak = 0;
  let t = dayMs(today);
  if (!byDay.get(today)) t -= DAY;
  while (byDay.get(tashDay(t))) {
    streak++;
    t -= DAY;
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = tashDay(dayMs(today) - (6 - i) * DAY);
    return { day, min: byDay.get(day) ?? 0 };
  });
  const bySubject = [...weekSubj].map(([subject, min]) => ({ subject, min })).sort((a, b) => b.min - a.min);
  return { today: byDay.get(today) ?? 0, week, streak, total, bySubject, days };
}
