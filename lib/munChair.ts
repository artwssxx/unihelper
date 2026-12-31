// Инструмент чеира uniMUNs (свой пульт для Model UN): перекличка, кворум и большинства, общий список выступающих
// (GSL) с уступкой времени, моушены в порядке «разрушительности», кокусы со своими таймерами, голосование по
// проектам резолюций, журнал заседания, статистика делегаций для наград и экспорт итогов.
//
// Состояние заседания — один JSON (ChairSession). Меняется только действиями (applyAction): чеир на пульте копит
// действия, и если сочеир успел сохранить раньше, те же действия переигрываются поверх свежего состояния с сервера
// (replay) — ничего не теряется. Время в действиях — момент «по часам сервера» (клиент поправляет свои часы).
// Таймеры — моментами времени (startedAt/pausedLeft), а не тиками, как в lib/studyTimer.ts: идут между
// перезагрузками и одинаково видны на пульте, у сочеира и на экране проектора.
// Чистые функции без часов, сети и хранилища, с тестами (lib/munChair.test.ts).

import { findNation } from "@/lib/munNations";

export const CHAIR_V = 1;

export const CHAIR_LIMITS = {
  delegations: 250,
  queue: 300,
  speeches: 3000,
  log: 1500,
  motions: 400,
  resolutions: 40,
  name: 80,
  committee: 120,
  agenda: 400,
  text: 400,
  /** Размер JSON заседания на сервере. */
  bytes: 600_000,
} as const;

export const DEFAULT_SPEECH_SEC = 90;
export const SPEECH_SEC_RANGE = [5, 900] as const;
/** Самый длинный таймер (перерыв на обед, неформальное обсуждение) — 3 часа. */
export const MAX_CLOCK_MS = 3 * 3_600_000;
/** Сколько «сверх времени» засчитывается выступлению, если таймер забыли. */
export const MAX_OVERTIME_MS = 10 * 60_000;

// ── Типы ───────────────────────────────────────────────────────────────────

export const ATTENDANCES = ["absent", "present", "voting"] as const;
export type Attendance = (typeof ATTENDANCES)[number];
export const ATTENDANCE_LABEL: Record<Attendance, string> = { absent: "Absent", present: "Present", voting: "Present and voting" };

export interface Delegation {
  id: string;
  name: string;
  /** Код ISO 3166-1 alpha-2 — плашка вместо флага; null — своя делегация. */
  iso: string | null;
  /** Наблюдатель: голосует по процедурным вопросам, по резолюциям — нет. */
  observer: boolean;
  attendance: Attendance;
}

/** Таймер моментами времени: идёт, если startedAt задан; осталось = pausedLeft − (сейчас − startedAt). */
export interface Clock {
  durationMs: number;
  startedAt: number | null;
  /** Оставалось на момент запуска или паузы, мс (меньше нуля — время вышло и идёт перебор). */
  pausedLeft: number;
}

export type FloorKind = "speech" | "yield" | "questions";
/** Кто сейчас говорит. speechId — запись выступления в статистике (у ответов на вопросы её нет). */
export interface Floor {
  delegationId: string;
  kind: FloorKind;
  speechId: string | null;
  /** Кто уступил время (kind = yield). */
  from: string | null;
}

export interface SpeakersList {
  queue: string[];
  floor: Floor | null;
  /** Таймер выступления. */
  clock: Clock;
}

export type CaucusKind = "mod" | "unmod";
export interface Caucus {
  id: string;
  kind: CaucusKind;
  topic: string;
  proposer: string | null;
  totalMs: number;
  /** Время на оратора (у moderated). */
  speakerMs: number;
  /** Общее время кокуса. У moderated идёт только вместе с таймером оратора. */
  clock: Clock;
  /** Свой список ораторов (у moderated). */
  list: SpeakersList;
  ended: boolean;
}

export const MOTION_KINDS = ["adjourn", "suspend", "close", "draft", "extend", "unmod", "mod", "speakingTime"] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];
export const MOTION_LABEL: Record<MotionKind, string> = {
  adjourn: "Adjourn the meeting",
  suspend: "Suspend the meeting",
  close: "Close debate",
  draft: "Introduce draft resolution",
  extend: "Extend caucus",
  unmod: "Unmoderated caucus",
  mod: "Moderated caucus",
  speakingTime: "Set speaking time",
};
export const MOTION_HINT: Record<MotionKind, string> = {
  adjourn: "закрыть заседание",
  suspend: "перерыв",
  close: "закончить дебаты и перейти к голосованию",
  draft: "внести проект резолюции",
  extend: "продлить последний кокус",
  unmod: "неформальное обсуждение",
  mod: "модерируемая дискуссия",
  speakingTime: "время выступления в GSL",
};
/** Порядок рассмотрения: меньше — «разрушительнее», голосуется раньше. */
export const DISRUPTIVENESS: Record<MotionKind, number> = { adjourn: 0, suspend: 1, close: 2, draft: 3, extend: 4, unmod: 5, mod: 6, speakingTime: 7 };
export type Majority = "simple" | "twoThirds";
export const MOTION_MAJORITY: Record<MotionKind, Majority> = {
  adjourn: "simple", suspend: "simple", close: "twoThirds", draft: "simple", extend: "simple", unmod: "simple", mod: "simple", speakingTime: "simple",
};
export const MAJORITY_LABEL: Record<Majority, string> = { simple: "простое большинство", twoThirds: "2/3" };
/** Какие поля у моушена. */
export const MOTION_FIELDS: Record<MotionKind, { total?: boolean; speaker?: boolean; topic?: boolean }> = {
  adjourn: {}, suspend: { total: true }, close: {}, draft: { topic: true }, extend: { total: true },
  unmod: { total: true, topic: true }, mod: { total: true, speaker: true, topic: true }, speakingTime: { speaker: true },
};

export type MotionStatus = "pending" | "passed" | "failed" | "dropped" | "withdrawn";
export interface Motion {
  id: string;
  kind: MotionKind;
  proposer: string | null;
  /** Общее время, с (кокусы, продление, перерыв). */
  totalSec: number;
  /** Время на оратора, с (moderated, время выступления). */
  speakerSec: number;
  /** Тема кокуса или название проекта резолюции. */
  topic: string;
  at: number;
  status: MotionStatus;
  yes: number | null;
  no: number | null;
  needed: number | null;
  decidedAt: number | null;
}

export type Vote = "yes" | "no" | "abstain";
export interface Tally {
  yes: number;
  no: number;
  abstain: number;
  /** От скольких считается большинство. */
  base: number;
  needed: number;
  passed: boolean;
}
export interface Resolution {
  id: string;
  title: string;
  sponsors: string;
  at: number;
  /** roll — поимённо по делегациям, count — только числа. */
  mode: "roll" | "count";
  majority: Majority;
  votes: Record<string, Vote>;
  counts: { yes: number; no: number; abstain: number };
  status: "open" | "passed" | "failed";
  result: Tally | null;
  decidedAt: number | null;
}

/** Итог последнего голосования — крупно на экране проектора, пока чеир не уберёт или не даст слово следующему. */
export interface ShownResult {
  kind: "motion" | "resolution";
  refId: string;
  title: string;
  yes: number;
  no: number;
  abstain: number | null;
  needed: number;
  passed: boolean;
  at: number;
  shown: boolean;
}

export const LOG_KINDS = ["order", "privilege", "inquiry", "information", "reply", "note", "motion", "vote", "roll", "session"] as const;
export type LogKind = (typeof LOG_KINDS)[number];
export const LOG_LABEL: Record<LogKind, string> = {
  order: "Point of order",
  privilege: "Point of personal privilege",
  inquiry: "Point of parliamentary inquiry",
  information: "Point of information",
  reply: "Right of reply",
  note: "Заметка",
  motion: "Моушен",
  vote: "Голосование",
  roll: "Перекличка",
  session: "Заседание",
};
/** Что чеир вносит в журнал руками; остальное пишет сам пульт. */
export const MANUAL_LOG_KINDS: LogKind[] = ["order", "privilege", "inquiry", "information", "reply", "note"];
export interface LogEntry {
  id: string;
  at: number;
  kind: LogKind;
  delegationId: string | null;
  text: string;
}

export type SpeechKind = "gsl" | "mod" | "yield";
export interface Speech {
  id: string;
  delegationId: string;
  at: number;
  /** Сколько говорил(а), мс; 0 — ещё говорит или таймер не запускали. */
  ms: number;
  kind: SpeechKind;
  /** Кокус, в котором выступали. */
  caucusId: string | null;
  topic: string;
  /** Оценка чеира 1–5. */
  score: number | null;
  note: string;
}

export type ScreenLang = "en" | "ru";
export interface ChairSettings {
  speechSec: number;
  sound: boolean;
  /** Кворум: треть членов (как для начала дебатов в ГА ООН) или больше половины. */
  quorum: "third" | "half";
  /** Большинство по резолюциям: от присутствующих или только от голосовавших «за» и «против». */
  base: "present" | "voting";
  screenLang: ScreenLang;
}

export const MODES = ["gsl", "caucus", "suspended", "voting", "adjourned"] as const;
export type ChairMode = (typeof MODES)[number];

export interface ChairSession {
  v: typeof CHAIR_V;
  committee: string;
  agenda: string;
  conference: string;
  createdAt: number;
  updatedAt: number;
  settings: ChairSettings;
  delegations: Delegation[];
  mode: ChairMode;
  gsl: SpeakersList;
  caucus: Caucus | null;
  /** Таймер перерыва (null — перерыв без времени). */
  pause: Clock | null;
  /** Таймер «просто так» — во время голосования и после закрытия. */
  free: Clock;
  motions: Motion[];
  resolutions: Resolution[];
  speeches: Speech[];
  log: LogEntry[];
  result: ShownResult | null;
  rollAt: number | null;
}

// ── Мелочи ─────────────────────────────────────────────────────────────────

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const int = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? clampN(Math.round(v), lo, hi) : def);
const cut = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
const ISO_RE = /^[A-Z]{2}$/;

export const simpleMajority = (n: number) => (n <= 0 ? 0 : Math.floor(n / 2) + 1);
export const twoThirds = (n: number) => (n <= 0 ? 0 : Math.ceil((n * 2) / 3));
export const neededFor = (m: Majority, n: number) => (m === "twoThirds" ? twoThirds(n) : simpleMajority(n));

/** «1:30», «12:05», «1:02:03». */
export function fmtClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** «90 с», «10 мин», «1 мин 30 с». */
export function durText(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} с`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} мин ${r} с` : `${m} мин`;
}

// ── Таймер ─────────────────────────────────────────────────────────────────

export const newClock = (ms: number): Clock => {
  const d = clampN(Math.round(ms) || 0, 0, MAX_CLOCK_MS);
  return { durationMs: d, startedAt: null, pausedLeft: d };
};
/** Осталось, мс; меньше нуля — перебор. */
export const clockRaw = (c: Clock, now: number) => (c.startedAt == null ? c.pausedLeft : c.pausedLeft - Math.max(0, now - c.startedAt));
export const clockLeft = (c: Clock, now: number) => Math.max(0, clockRaw(c, now));
export const clockOver = (c: Clock, now: number) => Math.max(0, -clockRaw(c, now));
export const clockRunning = (c: Clock | null | undefined) => Boolean(c && c.startedAt != null);
/** Сколько прошло с начала (вместе с перебором, но не больше 10 минут сверху). */
export const clockElapsed = (c: Clock, now: number) => clampN(c.durationMs - clockRaw(c, now), 0, c.durationMs + MAX_OVERTIME_MS);
export const clockStart = (c: Clock, now: number): Clock => (c.startedAt != null ? c : { ...c, startedAt: now });
export const clockPause = (c: Clock, now: number): Clock =>
  c.startedAt == null ? c : { ...c, startedAt: null, pausedLeft: Math.max(-MAX_OVERTIME_MS, clockRaw(c, now)) };
/** Добавить время (продление): идёт таймер или нет — неважно. */
export const clockAdd = (c: Clock, ms: number): Clock => ({ ...c, durationMs: clampN(c.durationMs + ms, 0, MAX_CLOCK_MS), pausedLeft: c.pausedLeft + ms });
/** Новый отрезок с остатком старого: тот же ход (идёт — идёт дальше). Для уступки времени. */
const clockRest = (c: Clock, now: number): Clock => {
  const left = clockLeft(c, now);
  return { durationMs: left, startedAt: c.startedAt != null ? now : null, pausedLeft: left };
};
/** Доля прошедшего времени 0…1 — для полоски. */
export const clockProgress = (c: Clock, now: number) => (c.durationMs > 0 ? clampN(1 - clockRaw(c, now) / c.durationMs, 0, 1) : 0);

// ── Создание ───────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: ChairSettings = { speechSec: DEFAULT_SPEECH_SEC, sound: true, quorum: "third", base: "present", screenLang: "en" };

const emptyList = (sec: number): SpeakersList => ({ queue: [], floor: null, clock: newClock(sec * 1000) });

/** Делегация из строки: название из списка ООН получает код ISO и официальное написание. */
export function delegationFrom(id: string, raw: string, observer?: boolean): Delegation | null {
  const name = cut(raw, CHAIR_LIMITS.name);
  if (!name) return null;
  const n = findNation(name);
  return { id, name: n ? n.name : name, iso: n ? n.iso : null, observer: observer ?? Boolean(n?.observer), attendance: "absent" };
}

export function newSession(
  input: { committee: string; agenda?: string; conference?: string; delegations?: string[]; speechSec?: number },
  at: number,
  makeId: () => string,
): ChairSession {
  const speechSec = int(input.speechSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], DEFAULT_SPEECH_SEC);
  let s: ChairSession = {
    v: CHAIR_V,
    committee: cut(input.committee, CHAIR_LIMITS.committee) || "Committee",
    agenda: cut(input.agenda, CHAIR_LIMITS.agenda),
    conference: cut(input.conference, CHAIR_LIMITS.committee),
    createdAt: at,
    updatedAt: at,
    settings: { ...DEFAULT_SETTINGS, speechSec },
    delegations: [],
    mode: "gsl",
    gsl: emptyList(speechSec),
    caucus: null,
    pause: null,
    free: newClock(60_000),
    motions: [],
    resolutions: [],
    speeches: [],
    log: [],
    result: null,
    rollAt: null,
  };
  const names = (input.delegations ?? []).map((x) => x.trim()).filter(Boolean);
  if (names.length) s = applyAction(s, { t: "delAdd", at, items: names.map((name) => ({ id: makeId(), name })) });
  return s;
}

/** Делегации из текста: по одной в строке, через запятую или точку с запятой. */
export const parseDelegationList = (text: string) =>
  text.split(/[\n;,]+/).map((x) => x.trim()).filter(Boolean).slice(0, CHAIR_LIMITS.delegations);

// ── Подсчёты ───────────────────────────────────────────────────────────────

export const delegationById = (s: ChairSession, id: string | null | undefined) => (id ? s.delegations.find((d) => d.id === id) ?? null : null);
export const delName = (s: ChairSession, id: string | null | undefined) => delegationById(s, id)?.name ?? (id ? "Делегация удалена" : "");
const isPresent = (d: Delegation) => d.attendance !== "absent";

export interface Quorum {
  /** Члены (без наблюдателей). */
  members: number;
  present: number;
  presentVoting: number;
  observersPresent: number;
  /** Сколько нужно для кворума. */
  need: number;
  ok: boolean;
  /** Процедурные голосования: все присутствующие, вместе с наблюдателями. */
  procedural: number;
  simple: number;
  twoThirds: number;
}

export function quorumInfo(s: ChairSession): Quorum {
  const members = s.delegations.filter((d) => !d.observer);
  const present = members.filter(isPresent);
  const observersPresent = s.delegations.filter((d) => d.observer && isPresent(d)).length;
  const need = members.length === 0 ? 0 : s.settings.quorum === "half" ? simpleMajority(members.length) : Math.ceil(members.length / 3);
  return {
    members: members.length,
    present: present.length,
    presentVoting: present.filter((d) => d.attendance === "voting").length,
    observersPresent,
    need,
    ok: members.length > 0 && present.length >= need,
    procedural: present.length + observersPresent,
    simple: simpleMajority(present.length),
    twoThirds: twoThirds(present.length),
  };
}

/** Голосование по моушену: большинство от присутствующих (с наблюдателями), воздержаться нельзя. */
export function motionTally(s: ChairSession, kind: MotionKind, yes: number, no: number): Tally {
  const q = quorumInfo(s);
  const base = q.procedural > 0 ? q.procedural : yes + no;
  const needed = neededFor(MOTION_MAJORITY[kind], base);
  return { yes, no, abstain: 0, base, needed, passed: yes > 0 && yes >= needed };
}

/** Кто может голосовать по резолюции: присутствующие члены (наблюдатели — нет). */
export const resolutionVoters = (s: ChairSession) => s.delegations.filter((d) => !d.observer && isPresent(d));

/** Можно ли делегации так проголосовать: «present and voting» не воздерживается, отсутствующие и наблюдатели — не голосуют. */
export function canVote(d: Delegation | null, vote: Vote): boolean {
  if (!d || d.observer || d.attendance === "absent") return false;
  return !(vote === "abstain" && d.attendance === "voting");
}

export function resolutionTally(s: ChairSession, r: Resolution): Tally {
  let yes = 0, no = 0, abstain = 0;
  const voters = resolutionVoters(s);
  if (r.mode === "roll") {
    for (const d of voters) {
      const v = r.votes[d.id];
      if (v === "yes") yes++;
      else if (v === "no") no++;
      else if (v === "abstain" && canVote(d, "abstain")) abstain++;
    }
  } else ({ yes, no, abstain } = r.counts);
  const base = s.settings.base === "voting" ? yes + no : voters.length > 0 && r.mode === "roll" ? voters.length : Math.max(voters.length, yes + no + abstain);
  const needed = neededFor(r.majority, base);
  return { yes, no, abstain, base, needed, passed: yes > 0 && yes >= needed };
}

/** Кто ещё не проголосовал поимённо. */
export const notVoted = (s: ChairSession, r: Resolution) => resolutionVoters(s).filter((d) => !r.votes[d.id]);

/** Моушены, ждущие голосования, в порядке рассмотрения: сначала самые разрушительные. */
export function motionOrder(motions: Motion[]): Motion[] {
  return motions
    .filter((m) => m.status === "pending")
    .slice()
    .sort((a, b) =>
      DISRUPTIVENESS[a.kind] - DISRUPTIVENESS[b.kind]
      // одного вида: дольше — разрушительнее; у moderated при равном общем времени — меньше ораторов (дольше на каждого)
      || b.totalSec - a.totalSec
      || (a.kind === "mod" ? b.speakerSec - a.speakerSec : 0)
      || a.at - b.at,
    );
}

/** Что сейчас на таймере: главный (оратор, кокус, перерыв) и общий (у moderated). */
export function activeClocks(s: ChairSession): { main: Clock | null; total: Clock | null; list: SpeakersList | null } {
  if (s.mode === "gsl") return { main: s.gsl.clock, total: null, list: s.gsl };
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) {
    return s.caucus.kind === "mod" ? { main: s.caucus.list.clock, total: s.caucus.clock, list: s.caucus.list } : { main: s.caucus.clock, total: null, list: null };
  }
  if (s.mode === "suspended") return { main: s.pause, total: null, list: null };
  return { main: s.free, total: null, list: null };
}

/** Сколько ораторов вмещает moderated caucus и сколько уже выступили. */
export function caucusSpeakers(s: ChairSession, c: Caucus): { spoke: number; max: number } {
  const spoke = s.speeches.filter((x) => x.caucusId === c.id).length;
  return { spoke, max: c.speakerMs > 0 ? Math.floor(c.totalMs / c.speakerMs) : 0 };
}

// ── Действия ───────────────────────────────────────────────────────────────

export type ListName = "gsl" | "caucus";

export type ChairActionBody =
  | { t: "meta"; committee?: string; agenda?: string; conference?: string }
  | { t: "settings"; patch: Partial<ChairSettings> }
  | { t: "delAdd"; items: { id: string; name: string; iso?: string | null; observer?: boolean }[] }
  | { t: "delRemove"; id: string }
  | { t: "delObserver"; id: string; observer: boolean }
  | { t: "attend"; id: string; attendance: Attendance }
  | { t: "attendAll"; attendance: Attendance }
  | { t: "rollDone" }
  | { t: "queueAdd"; list: ListName; delegationId: string }
  | { t: "queueRemove"; list: ListName; index: number }
  | { t: "queueMove"; list: ListName; index: number; dir: -1 | 1 }
  | { t: "queueClear"; list: ListName }
  /** Слово следующему в очереди; speechId — id новой записи выступления. */
  | { t: "next"; list: ListName; speechId: string }
  /** Закончить выступление без следующего. */
  | { t: "floorEnd"; list: ListName }
  | { t: "yield"; to: "chair" | "questions" | "delegation"; delegationId?: string; speechId?: string }
  | { t: "timer"; op: "start" | "pause" | "reset" }
  | { t: "timerSet"; ms: number }
  | { t: "motionAdd"; id: string; kind: MotionKind; proposer: string | null; totalSec?: number; speakerSec?: number; topic?: string }
  | { t: "motionWithdraw"; id: string }
  | { t: "motionRemove"; id: string }
  | { t: "motionVote"; id: string; yes: number; no: number; caucusId?: string }
  | { t: "caucusEnd" }
  | { t: "mode"; mode: ChairMode; ms?: number }
  | { t: "resAdd"; id: string; title: string; sponsors?: string }
  | { t: "resRemove"; id: string }
  | { t: "resMode"; id: string; mode: "roll" | "count" }
  | { t: "resMajority"; id: string; majority: Majority }
  | { t: "resVote"; id: string; delegationId: string; vote: Vote | null }
  | { t: "resCounts"; id: string; yes: number; no: number; abstain: number }
  | { t: "resClose"; id: string }
  | { t: "resReopen"; id: string }
  | { t: "log"; id: string; kind: LogKind; delegationId: string | null; text?: string }
  | { t: "logRemove"; id: string }
  | { t: "score"; speechId: string; score?: number | null; note?: string }
  | { t: "speechRemove"; id: string }
  | { t: "result"; shown: boolean };

export type ChairAction = ChairActionBody & { at: number };

/** Запись журнала. id авто-записей — из момента и номера записи в этот момент: при переигрывании те же. */
const logLine = (s: ChairSession, at: number, kind: LogKind, text: string, delegationId: string | null = null, id?: string): ChairSession => ({
  ...s,
  log: [...s.log, { id: id ?? `l${at.toString(36)}-${s.log.filter((l) => l.at === at).length}`, at, kind, delegationId, text: cut(text, CHAIR_LIMITS.text) }].slice(-CHAIR_LIMITS.log),
});

const withSpeeches = (s: ChairSession, speeches: Speech[]): ChairSession => ({ ...s, speeches: speeches.slice(-CHAIR_LIMITS.speeches) });

/** Закончить выступление на трибуне: записать, сколько говорил(а). */
function closeFloor(s: ChairSession, list: SpeakersList, at: number): ChairSession {
  const f = list.floor;
  if (!f?.speechId) return s;
  const ms = clockElapsed(list.clock, at);
  return { ...s, speeches: s.speeches.map((x) => (x.id === f.speechId ? { ...x, ms } : x)) };
}

const getList = (s: ChairSession, name: ListName): SpeakersList | null => (name === "gsl" ? s.gsl : s.caucus?.kind === "mod" ? s.caucus.list : null);
const setList = (s: ChairSession, name: ListName, list: SpeakersList): ChairSession =>
  name === "gsl" ? { ...s, gsl: list } : s.caucus ? { ...s, caucus: { ...s.caucus, list } } : s;

function listSpeechMs(s: ChairSession, name: ListName) {
  return name === "gsl" ? s.settings.speechSec * 1000 : s.caucus?.speakerMs ?? s.settings.speechSec * 1000;
}

/** Слово следующему в списке (или освободить трибуну, если очередь пуста / speechId не дан). */
function takeNext(s: ChairSession, name: ListName, at: number, speechId: string | null): ChairSession {
  const list = getList(s, name);
  if (!list) return s;
  let out = closeFloor(s, list, at);
  const [first, ...rest] = list.queue;
  const nextId = speechId && first && delegationById(out, first) ? first : null;
  const floor: Floor | null = nextId ? { delegationId: nextId, kind: "speech", speechId, from: null } : null;
  const clock = newClock(listSpeechMs(out, name));
  out = setList(out, name, { queue: speechId ? rest : list.queue, floor, clock });
  if (name === "caucus" && out.caucus) out = { ...out, caucus: { ...out.caucus, clock: clockPause(out.caucus.clock, at) } };
  if (floor && speechId) {
    const c = name === "caucus" ? out.caucus : null;
    out = withSpeeches(out, [...out.speeches, { id: speechId, delegationId: floor.delegationId, at, ms: 0, kind: name === "gsl" ? "gsl" : "mod", caucusId: c?.id ?? null, topic: c?.topic ?? "", score: null, note: "" }]);
  }
  if (out.result?.shown) out = { ...out, result: { ...out.result, shown: false } };
  return out;
}

function endCaucus(s: ChairSession, at: number, why: string): ChairSession {
  const c = s.caucus;
  if (!c || c.ended) return { ...s, mode: s.mode === "caucus" ? "gsl" : s.mode };
  let out = c.kind === "mod" ? closeFloor(s, c.list, at) : s;
  out = {
    ...out,
    mode: "gsl",
    caucus: { ...c, ended: true, clock: clockPause(c.clock, at), list: { ...c.list, floor: null, clock: clockPause(c.list.clock, at) } },
  };
  return logLine(out, at, "session", `${c.kind === "mod" ? "Moderated" : "Unmoderated"} caucus${c.topic ? ` «${c.topic}»` : ""} — ${why}. Возврат к General Speakers' List.`);
}

/** Применить к активному таймеру (оратор, кокус, перерыв, свободный). */
function onActiveClock(s: ChairSession, fn: (c: Clock) => Clock, opts: { total?: (c: Clock) => Clock } = {}): ChairSession {
  if (s.mode === "gsl") return { ...s, gsl: { ...s.gsl, clock: fn(s.gsl.clock) } };
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) {
    const c = s.caucus;
    if (c.kind === "mod") return { ...s, caucus: { ...c, list: { ...c.list, clock: fn(c.list.clock) }, clock: opts.total ? opts.total(c.clock) : c.clock } };
    return { ...s, caucus: { ...c, clock: fn(c.clock) } };
  }
  if (s.mode === "suspended") return s.pause ? { ...s, pause: fn(s.pause) } : s;
  return { ...s, free: fn(s.free) };
}

function motionText(s: ChairSession, m: Motion): string {
  const parts: string[] = [MOTION_LABEL[m.kind]];
  if (m.topic) parts.push(`«${m.topic}»`);
  if (m.kind === "mod") parts.push(`${durText(m.totalSec)}, по ${durText(m.speakerSec)} на оратора`);
  else if (m.kind === "speakingTime") parts.push(durText(m.speakerSec));
  else if (MOTION_FIELDS[m.kind].total && m.totalSec > 0) parts.push(durText(m.totalSec));
  if (m.proposer) parts.push(`предложила делегация ${delName(s, m.proposer)}`);
  return parts.join(", ");
}

/** Последствия принятого моушена. */
function applyMotion(s: ChairSession, m: Motion, at: number, caucusId: string): ChairSession {
  switch (m.kind) {
    case "mod":
    case "unmod": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "заменён новым кокусом") : s;
      const totalMs = clampN(m.totalSec * 1000, 0, MAX_CLOCK_MS);
      const speakerMs = clampN(m.speakerSec * 1000, 0, MAX_CLOCK_MS);
      const proposer = m.proposer && delegationById(out, m.proposer) ? m.proposer : null;
      const caucus: Caucus = {
        id: caucusId, kind: m.kind, topic: m.topic, proposer, totalMs, speakerMs,
        clock: newClock(totalMs),
        list: { queue: m.kind === "mod" && proposer ? [proposer] : [], floor: null, clock: newClock(speakerMs) },
        ended: false,
      };
      // GSL на паузе, пока идёт кокус
      out = { ...out, gsl: { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, caucus, mode: "caucus" };
      return out;
    }
    case "extend": {
      if (!s.caucus) return s;
      const add = clampN(m.totalSec * 1000, 0, MAX_CLOCK_MS);
      const c = s.caucus;
      // перебор (время вышло, ждали голосования) не съедает продление
      const base: Clock = clockRaw(c.clock, at) < 0 ? { ...c.clock, startedAt: c.clock.startedAt != null ? at : null, pausedLeft: 0 } : c.clock;
      return {
        ...s,
        gsl: { ...s.gsl, clock: clockPause(s.gsl.clock, at) },
        mode: "caucus",
        caucus: { ...c, ended: false, totalMs: c.totalMs + add, clock: clockAdd(base, add) },
      };
    }
    case "close": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "дебаты закрыты") : s;
      out = { ...out, gsl: { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, mode: "voting" };
      return out;
    }
    case "suspend": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "перерыв") : s;
      const ms = clampN(m.totalSec * 1000, 0, MAX_CLOCK_MS);
      out = { ...out, gsl: { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, mode: "suspended", pause: ms > 0 ? clockStart(newClock(ms), at) : null };
      return out;
    }
    case "adjourn": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "заседание закрыто") : s;
      out = closeFloor(out, out.gsl, at);
      return { ...out, gsl: { ...out.gsl, floor: null, clock: clockPause(out.gsl.clock, at) }, mode: "adjourned" };
    }
    case "draft": {
      if (s.resolutions.length >= CHAIR_LIMITS.resolutions) return s;
      const title = m.topic || `Draft Resolution ${s.resolutions.length + 1}`;
      const sponsors = m.proposer ? delName(s, m.proposer) : "";
      return { ...s, resolutions: [...s.resolutions, newResolution(m.id, title, sponsors, at)] };
    }
    case "speakingTime": {
      const sec = clampN(m.speakerSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1]);
      const gsl = s.gsl.floor || clockRunning(s.gsl.clock) ? s.gsl : { ...s.gsl, clock: newClock(sec * 1000) };
      return { ...s, settings: { ...s.settings, speechSec: sec }, gsl };
    }
  }
}

const newResolution = (id: string, title: string, sponsors: string, at: number): Resolution => ({
  id, title: cut(title, CHAIR_LIMITS.name * 2) || "Draft Resolution", sponsors: cut(sponsors, CHAIR_LIMITS.text), at,
  mode: "roll", majority: "simple", votes: {}, counts: { yes: 0, no: 0, abstain: 0 }, status: "open", result: null, decidedAt: null,
});

/** Изменить открытый проект резолюции; закрытый или чужой id — без изменений. */
const mapRes = (s: ChairSession, id: string, fn: (r: Resolution) => Resolution): ChairSession =>
  s.resolutions.some((r) => r.id === id && r.status === "open") ? { ...s, resolutions: s.resolutions.map((r) => (r.id === id && r.status === "open" ? fn(r) : r)) } : s;

/** Применить действие. Неверное действие (нет такой делегации, нельзя воздержаться…) ничего не меняет. */
export function applyAction(state: ChairSession, a: ChairAction): ChairSession {
  const at = a.at;
  const s = state;
  let out = reduce(s, a, at);
  if (out !== s) out = { ...out, updatedAt: Math.max(out.updatedAt, at) };
  return out;
}

function reduce(s: ChairSession, a: ChairAction, at: number): ChairSession {
  switch (a.t) {
    case "meta": {
      const committee = a.committee !== undefined ? cut(a.committee, CHAIR_LIMITS.committee) || s.committee : s.committee;
      const agenda = a.agenda !== undefined ? cut(a.agenda, CHAIR_LIMITS.agenda) : s.agenda;
      const conference = a.conference !== undefined ? cut(a.conference, CHAIR_LIMITS.committee) : s.conference;
      return { ...s, committee, agenda, conference };
    }
    case "settings": {
      const p = a.patch;
      const settings: ChairSettings = {
        speechSec: p.speechSec !== undefined ? int(p.speechSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], s.settings.speechSec) : s.settings.speechSec,
        sound: typeof p.sound === "boolean" ? p.sound : s.settings.sound,
        quorum: p.quorum === "third" || p.quorum === "half" ? p.quorum : s.settings.quorum,
        base: p.base === "present" || p.base === "voting" ? p.base : s.settings.base,
        screenLang: p.screenLang === "en" || p.screenLang === "ru" ? p.screenLang : s.settings.screenLang,
      };
      let out: ChairSession = { ...s, settings };
      // новое время выступления — сразу на свободном таймере GSL
      if (settings.speechSec !== s.settings.speechSec && !s.gsl.floor && !clockRunning(s.gsl.clock)) out = { ...out, gsl: { ...out.gsl, clock: newClock(settings.speechSec * 1000) } };
      return out;
    }
    case "delAdd": {
      const have = new Set(s.delegations.map((d) => d.name.toLowerCase()));
      const add: Delegation[] = [];
      for (const it of a.items) {
        if (s.delegations.length + add.length >= CHAIR_LIMITS.delegations) break;
        if (!isId(it.id) || s.delegations.some((d) => d.id === it.id)) continue;
        const d = delegationFrom(it.id, it.name, it.observer);
        if (!d || have.has(d.name.toLowerCase())) continue;
        if (it.iso !== undefined) d.iso = it.iso && ISO_RE.test(it.iso) ? it.iso : null;
        have.add(d.name.toLowerCase());
        add.push(d);
      }
      return add.length ? { ...s, delegations: [...s.delegations, ...add] } : s;
    }
    case "delRemove": {
      if (!delegationById(s, a.id)) return s;
      const dropQ = (l: SpeakersList): SpeakersList => ({ ...l, queue: l.queue.filter((x) => x !== a.id), floor: l.floor?.delegationId === a.id ? null : l.floor });
      return {
        ...s,
        delegations: s.delegations.filter((d) => d.id !== a.id),
        gsl: dropQ(s.gsl),
        caucus: s.caucus ? { ...s.caucus, list: dropQ(s.caucus.list) } : null,
        resolutions: s.resolutions.map((r) => {
          if (!(a.id in r.votes)) return r;
          const votes = { ...r.votes };
          delete votes[a.id];
          return { ...r, votes };
        }),
      };
    }
    case "delObserver":
      return delegationById(s, a.id) ? { ...s, delegations: s.delegations.map((d) => (d.id === a.id ? { ...d, observer: a.observer } : d)) } : s;
    case "attend": {
      if (!ATTENDANCES.includes(a.attendance) || !delegationById(s, a.id)) return s;
      const out = { ...s, delegations: s.delegations.map((d) => (d.id === a.id ? { ...d, attendance: a.attendance } : d)) };
      // «present and voting» не воздерживается: снятый голос «воздержался» надо отдать заново
      return a.attendance === "voting" ? dropAbstain(out, a.id) : out;
    }
    case "attendAll": {
      if (!ATTENDANCES.includes(a.attendance)) return s;
      let out = { ...s, delegations: s.delegations.map((d) => ({ ...d, attendance: a.attendance })) };
      if (a.attendance === "voting") for (const d of out.delegations) out = dropAbstain(out, d.id);
      return out;
    }
    case "rollDone": {
      const q = quorumInfo(s);
      const obs = q.observersPresent ? `, наблюдателей: ${q.observersPresent}` : "";
      const text = `Присутствуют ${q.present} из ${q.members} (present and voting: ${q.presentVoting}${obs}). Кворум ${q.ok ? "есть" : "не набран"} (нужно ${q.need}). Простое большинство — ${q.simple}, 2/3 — ${q.twoThirds}.`;
      return logLine({ ...s, rollAt: at }, at, "roll", text);
    }
    case "queueAdd": {
      const list = getList(s, a.list);
      if (!list || !delegationById(s, a.delegationId) || list.queue.includes(a.delegationId) || list.queue.length >= CHAIR_LIMITS.queue) return s;
      return setList(s, a.list, { ...list, queue: [...list.queue, a.delegationId] });
    }
    case "queueRemove": {
      const list = getList(s, a.list);
      if (!list || a.index < 0 || a.index >= list.queue.length) return s;
      return setList(s, a.list, { ...list, queue: list.queue.filter((_, i) => i !== a.index) });
    }
    case "queueMove": {
      const list = getList(s, a.list);
      const j = a.index + a.dir;
      if (!list || a.index < 0 || a.index >= list.queue.length || j < 0 || j >= list.queue.length) return s;
      const q = list.queue.slice();
      [q[a.index], q[j]] = [q[j], q[a.index]];
      return setList(s, a.list, { ...list, queue: q });
    }
    case "queueClear": {
      const list = getList(s, a.list);
      return list && list.queue.length ? setList(s, a.list, { ...list, queue: [] }) : s;
    }
    case "next":
      if (!isId(a.speechId) || s.speeches.some((x) => x.id === a.speechId)) return s;
      return takeNext(s, a.list, at, a.speechId);
    case "floorEnd": {
      const list = getList(s, a.list);
      return list?.floor ? takeNext(s, a.list, at, null) : s;
    }
    case "yield": {
      const f = s.gsl.floor;
      if (!f || f.kind !== "speech" || s.mode !== "gsl") return s;
      const who = delName(s, f.delegationId);
      if (a.to === "chair") {
        const out = takeNext(s, "gsl", at, null);
        return logLine(out, at, "session", `${who} уступает оставшееся время председателю.`, f.delegationId);
      }
      if (a.to === "questions") {
        const out = closeFloor(s, s.gsl, at);
        const gsl: SpeakersList = { ...s.gsl, floor: { delegationId: f.delegationId, kind: "questions", speechId: null, from: null }, clock: clockRest(s.gsl.clock, at) };
        return logLine({ ...out, gsl }, at, "session", `${who} уступает время на вопросы (points of information).`, f.delegationId);
      }
      const to = delegationById(s, a.delegationId);
      if (!to || to.id === f.delegationId || !isId(a.speechId) || s.speeches.some((x) => x.id === a.speechId)) return s;
      let out = closeFloor(s, s.gsl, at);
      const gsl: SpeakersList = { ...s.gsl, floor: { delegationId: to.id, kind: "yield", speechId: a.speechId, from: f.delegationId }, clock: clockRest(s.gsl.clock, at) };
      out = withSpeeches({ ...out, gsl }, [...out.speeches, { id: a.speechId, delegationId: to.id, at, ms: 0, kind: "yield", caucusId: null, topic: "", score: null, note: "" }]);
      return logLine(out, at, "session", `${who} уступает время делегации ${to.name}.`, f.delegationId);
    }
    case "timer": {
      if (a.op === "start") {
        // у moderated общий таймер идёт только вместе с выступлением
        return onActiveClock(s, (c) => clockStart(c, at), { total: (c) => clockStart(c, at) });
      }
      if (a.op === "pause") return onActiveClock(s, (c) => clockPause(c, at), { total: (c) => clockPause(c, at) });
      return onActiveClock(s, (c) => newClock(c.durationMs), { total: (c) => clockPause(c, at) });
    }
    case "timerSet": {
      const ms = clampN(Math.round(a.ms) || 0, 1000, MAX_CLOCK_MS);
      if (s.mode === "caucus" && s.caucus && !s.caucus.ended && s.caucus.kind === "unmod") {
        return { ...s, caucus: { ...s.caucus, totalMs: ms, clock: newClock(ms) } };
      }
      return onActiveClock(s, () => newClock(ms));
    }
    case "motionAdd": {
      if (!isId(a.id) || !MOTION_KINDS.includes(a.kind) || s.motions.some((m) => m.id === a.id)) return s;
      const f = MOTION_FIELDS[a.kind];
      const m: Motion = {
        id: a.id, kind: a.kind,
        proposer: a.proposer && delegationById(s, a.proposer) ? a.proposer : null,
        totalSec: f.total ? int(a.totalSec, 0, MAX_CLOCK_MS / 1000, 0) : 0,
        speakerSec: f.speaker ? int(a.speakerSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], 60) : 0,
        topic: f.topic ? cut(a.topic, CHAIR_LIMITS.text) : "",
        at, status: "pending", yes: null, no: null, needed: null, decidedAt: null,
      };
      if ((a.kind === "mod" || a.kind === "unmod" || a.kind === "extend") && m.totalSec <= 0) return s;
      if (a.kind === "mod" && m.speakerSec > m.totalSec) return s;
      return { ...s, motions: [...s.motions, m].slice(-CHAIR_LIMITS.motions) };
    }
    case "motionWithdraw":
      return s.motions.some((m) => m.id === a.id && m.status === "pending")
        ? { ...s, motions: s.motions.map((m) => (m.id === a.id ? { ...m, status: "withdrawn", decidedAt: at } : m)) }
        : s;
    case "motionRemove":
      return s.motions.some((m) => m.id === a.id) ? { ...s, motions: s.motions.filter((m) => m.id !== a.id) } : s;
    case "motionVote": {
      const m = s.motions.find((x) => x.id === a.id);
      if (!m || m.status !== "pending") return s;
      const yes = int(a.yes, 0, 999, 0);
      const no = int(a.no, 0, 999, 0);
      const t = motionTally(s, m.kind, yes, no);
      const decided: Motion = { ...m, status: t.passed ? "passed" : "failed", yes, no, needed: t.needed, decidedAt: at };
      let out: ChairSession = {
        ...s,
        // принятый моушен снимает остальные, ждущие голосования
        motions: s.motions.map((x) => (x.id === m.id ? decided : t.passed && x.status === "pending" ? { ...x, status: "dropped" as const, decidedAt: at } : x)),
        result: { kind: "motion", refId: m.id, title: MOTION_LABEL[m.kind] + (m.topic ? `: ${m.topic}` : ""), yes, no, abstain: null, needed: t.needed, passed: t.passed, at, shown: true },
      };
      out = logLine(out, at, "motion", `${motionText(s, m)} — ${t.passed ? "принят" : "отклонён"} (за ${yes}, против ${no}; нужно ${t.needed}, ${MAJORITY_LABEL[MOTION_MAJORITY[m.kind]]}).`, m.proposer);
      if (t.passed) out = applyMotion(out, decided, at, isId(a.caucusId) ? a.caucusId : `c${m.id}`);
      return out;
    }
    case "caucusEnd":
      return s.caucus && !s.caucus.ended ? endCaucus(s, at, "завершён") : s;
    case "mode": {
      if (!MODES.includes(a.mode) || a.mode === s.mode) return s;
      if (a.mode === "caucus") {
        // вернуться к прерванному кокусу можно только продлением; здесь — только если он не закончен
        return s.caucus && !s.caucus.ended ? { ...s, mode: "caucus" } : s;
      }
      let out = s.mode === "caucus" && s.caucus && !s.caucus.ended ? endCaucus(s, at, "завершён") : s;
      out = { ...out, gsl: a.mode === "gsl" ? out.gsl : { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, mode: a.mode };
      if (a.mode === "suspended") {
        const ms = clampN(Math.round(a.ms ?? 0), 0, MAX_CLOCK_MS);
        out = { ...out, pause: ms > 0 ? clockStart(newClock(ms), at) : null };
        out = logLine(out, at, "session", ms > 0 ? `Перерыв, ${durText(ms / 1000)}.` : "Перерыв.");
      } else if (a.mode === "gsl" && s.mode !== "caucus") out = logLine(out, at, "session", "Заседание продолжается: General Speakers' List.");
      else if (a.mode === "voting") out = logLine(out, at, "session", "Переход к голосованию (voting procedure).");
      else if (a.mode === "adjourned") out = logLine(out, at, "session", "Заседание закрыто.");
      return out;
    }
    case "resAdd":
      if (!isId(a.id) || s.resolutions.some((r) => r.id === a.id) || s.resolutions.length >= CHAIR_LIMITS.resolutions) return s;
      return { ...s, resolutions: [...s.resolutions, newResolution(a.id, a.title || `Draft Resolution ${s.resolutions.length + 1}`, a.sponsors ?? "", at)] };
    case "resRemove":
      return s.resolutions.some((r) => r.id === a.id) ? { ...s, resolutions: s.resolutions.filter((r) => r.id !== a.id) } : s;
    case "resMode":
      return a.mode === "roll" || a.mode === "count" ? mapRes(s, a.id, (r) => ({ ...r, mode: a.mode })) : s;
    case "resMajority":
      return a.majority === "simple" || a.majority === "twoThirds" ? mapRes(s, a.id, (r) => ({ ...r, majority: a.majority })) : s;
    case "resVote": {
      const d = delegationById(s, a.delegationId);
      if (a.vote !== null && !canVote(d, a.vote)) return s;
      if (!d) return s;
      return mapRes(s, a.id, (r) => {
        const votes = { ...r.votes };
        if (a.vote) votes[d.id] = a.vote;
        else delete votes[d.id];
        return { ...r, votes };
      });
    }
    case "resCounts":
      return mapRes(s, a.id, (r) => ({ ...r, counts: { yes: int(a.yes, 0, 999, 0), no: int(a.no, 0, 999, 0), abstain: int(a.abstain, 0, 999, 0) } }));
    case "resClose": {
      const r = s.resolutions.find((x) => x.id === a.id);
      if (!r || r.status !== "open") return s;
      const t = resolutionTally(s, r);
      const closed: Resolution = { ...r, status: t.passed ? "passed" : "failed", result: t, decidedAt: at };
      const out: ChairSession = {
        ...s,
        resolutions: s.resolutions.map((x) => (x.id === r.id ? closed : x)),
        result: { kind: "resolution", refId: r.id, title: r.title, yes: t.yes, no: t.no, abstain: t.abstain, needed: t.needed, passed: t.passed, at, shown: true },
      };
      const base = s.settings.base === "voting" ? "от голосовавших за и против" : "от присутствующих";
      return logLine(out, at, "vote", `${r.title} — ${t.passed ? "принят" : "не принят"}: за ${t.yes}, против ${t.no}, воздержались ${t.abstain}; нужно ${t.needed} (${MAJORITY_LABEL[r.majority]} ${base}).`);
    }
    case "resReopen": {
      const r = s.resolutions.find((x) => x.id === a.id);
      if (!r || r.status === "open") return s;
      return { ...s, resolutions: s.resolutions.map((x) => (x.id === r.id ? { ...x, status: "open", result: null, decidedAt: null } : x)) };
    }
    case "log":
      if (!isId(a.id) || !LOG_KINDS.includes(a.kind) || s.log.some((l) => l.id === a.id)) return s;
      if (!cut(a.text, CHAIR_LIMITS.text) && !a.delegationId && a.kind === "note") return s;
      return logLine(s, at, a.kind, a.text ?? "", a.delegationId && delegationById(s, a.delegationId) ? a.delegationId : null, a.id);
    case "logRemove":
      return s.log.some((l) => l.id === a.id) ? { ...s, log: s.log.filter((l) => l.id !== a.id) } : s;
    case "score": {
      if (!s.speeches.some((x) => x.id === a.speechId)) return s;
      return {
        ...s,
        speeches: s.speeches.map((x) =>
          x.id !== a.speechId ? x : {
            ...x,
            score: a.score === undefined ? x.score : a.score === null ? null : int(a.score, 1, 5, 3),
            note: a.note === undefined ? x.note : cut(a.note, CHAIR_LIMITS.text),
          }),
      };
    }
    case "speechRemove": {
      if (!s.speeches.some((x) => x.id === a.id)) return s;
      const unfloor = (l: SpeakersList): SpeakersList => (l.floor?.speechId === a.id ? { ...l, floor: { ...l.floor, speechId: null } } : l);
      return { ...s, speeches: s.speeches.filter((x) => x.id !== a.id), gsl: unfloor(s.gsl), caucus: s.caucus ? { ...s.caucus, list: unfloor(s.caucus.list) } : null };
    }
    case "result":
      return s.result && s.result.shown !== a.shown ? { ...s, result: { ...s.result, shown: a.shown } } : s;
  }
  return s;
}

function dropAbstain(s: ChairSession, id: string): ChairSession {
  if (!s.resolutions.some((r) => r.status === "open" && r.votes[id] === "abstain")) return s;
  return {
    ...s,
    resolutions: s.resolutions.map((r) => {
      if (r.status !== "open" || r.votes[id] !== "abstain") return r;
      const votes = { ...r.votes };
      delete votes[id];
      return { ...r, votes };
    }),
  };
}

/** Переиграть действия поверх состояния (свежего с сервера или сохранённого). */
export const replay = (s: ChairSession, actions: ChairAction[]) => actions.reduce(applyAction, s);

// ── Статистика ─────────────────────────────────────────────────────────────

export interface DelegationStats {
  id: string;
  name: string;
  iso: string | null;
  observer: boolean;
  speeches: number;
  ms: number;
  scored: number;
  /** Средняя оценка чеира, 1–5; null — оценок нет. */
  avg: number | null;
  points: number;
  replies: number;
  motions: number;
  motionsPassed: number;
}

/**
 * Статистика для наград. Порядок — подсказка для Best Delegate: средняя оценка чеира, потом число выступлений,
 * потом время и принятые моушены. Решает чеир.
 */
export function delegationStats(s: ChairSession): DelegationStats[] {
  const rows = new Map<string, DelegationStats>(
    s.delegations.map((d) => [d.id, { id: d.id, name: d.name, iso: d.iso, observer: d.observer, speeches: 0, ms: 0, scored: 0, avg: null, points: 0, replies: 0, motions: 0, motionsPassed: 0 }]),
  );
  const sums = new Map<string, number>();
  for (const x of s.speeches) {
    const r = rows.get(x.delegationId);
    if (!r) continue;
    r.speeches++;
    r.ms += x.ms;
    if (x.score != null) {
      r.scored++;
      sums.set(x.delegationId, (sums.get(x.delegationId) ?? 0) + x.score);
    }
  }
  for (const l of s.log) {
    const r = l.delegationId ? rows.get(l.delegationId) : null;
    if (!r) continue;
    if (l.kind === "reply") r.replies++;
    else if (l.kind === "order" || l.kind === "privilege" || l.kind === "inquiry" || l.kind === "information") r.points++;
  }
  for (const m of s.motions) {
    const r = m.proposer ? rows.get(m.proposer) : null;
    if (!r) continue;
    r.motions++;
    if (m.status === "passed") r.motionsPassed++;
  }
  for (const r of rows.values()) if (r.scored) r.avg = Math.round(((sums.get(r.id) ?? 0) / r.scored) * 10) / 10;
  return [...rows.values()].sort(
    (a, b) => (b.avg ?? 0) - (a.avg ?? 0) || b.speeches - a.speeches || b.ms - a.ms || b.motionsPassed - a.motionsPassed || a.name.localeCompare(b.name),
  );
}

// ── Экспорт ────────────────────────────────────────────────────────────────

const csvCell = (v: string | number | null) => {
  const t = v == null ? "" : String(v);
  return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** Статистика делегаций в CSV (с BOM — Excel откроет кириллицу). */
export function statsCsv(s: ChairSession): string {
  const head = ["Place", "Delegation", "ISO", "Observer", "Attendance", "Speeches", "Speaking time (s)", "Average score", "Scored speeches", "Points", "Rights of reply", "Motions", "Motions passed"];
  const att = new Map(s.delegations.map((d) => [d.id, ATTENDANCE_LABEL[d.attendance]]));
  const lines = delegationStats(s).map((r, i) =>
    [i + 1, r.name, r.iso ?? "", r.observer ? "yes" : "", att.get(r.id) ?? "", r.speeches, Math.round(r.ms / 1000), r.avg ?? "", r.scored, r.points, r.replies, r.motions, r.motionsPassed].map(csvCell).join(","),
  );
  return "\uFEFF" + [head.join(","), ...lines].join("\r\n") + "\r\n";
}

/** Итоги заседания текстом — для копирования в чат секретариата или отчёт. */
export function summaryText(s: ChairSession, fmt: { time: (ms: number) => string; date: (ms: number) => string }): string {
  const q = quorumInfo(s);
  const lines: string[] = [];
  lines.push(`${s.committee}${s.conference ? ` — ${s.conference}` : ""}`);
  if (s.agenda) lines.push(`Повестка: ${s.agenda}`);
  lines.push(`Дата: ${fmt.date(s.createdAt)}`);
  lines.push("");
  lines.push(`Делегаций: ${q.members}${q.observersPresent || s.delegations.some((d) => d.observer) ? ` (+ наблюдателей: ${s.delegations.filter((d) => d.observer).length})` : ""}. Присутствуют: ${q.present}, кворум ${q.ok ? "есть" : "не набран"}.`);
  const decided = s.motions.filter((m) => m.status === "passed" || m.status === "failed");
  if (decided.length) {
    lines.push("");
    lines.push("Моушены:");
    for (const m of decided) lines.push(`- ${fmt.time(m.decidedAt ?? m.at)} ${motionText(s, m)} — ${m.status === "passed" ? "принят" : "отклонён"} (за ${m.yes}, против ${m.no})`);
  }
  if (s.resolutions.length) {
    lines.push("");
    lines.push("Проекты резолюций:");
    for (const r of s.resolutions) {
      const t = r.result;
      lines.push(`- ${r.title}${r.sponsors ? ` (авторы: ${r.sponsors})` : ""}: ${r.status === "open" || !t ? "не голосовался" : `${r.status === "passed" ? "принят" : "не принят"} — за ${t.yes}, против ${t.no}, воздержались ${t.abstain}`}`);
    }
  }
  const stats = delegationStats(s).filter((r) => r.speeches || r.points || r.motions);
  if (stats.length) {
    lines.push("");
    lines.push("Активность делегаций (выступления · время · средняя оценка):");
    for (const r of stats.slice(0, 15)) lines.push(`- ${r.name}: ${r.speeches} · ${fmtClock(r.ms)}${r.avg != null ? ` · ${r.avg}` : ""}`);
  }
  const notes = s.log.filter((l) => l.kind !== "motion" && l.kind !== "vote");
  if (notes.length) {
    lines.push("");
    lines.push("Журнал:");
    for (const l of notes.slice(-40)) lines.push(`- ${fmt.time(l.at)} ${LOG_LABEL[l.kind]}${l.delegationId ? ` — ${delName(s, l.delegationId)}` : ""}${l.text ? `: ${l.text}` : ""}`);
  }
  lines.push("");
  lines.push("Сделано в инструменте чеира uniMUNs");
  return lines.join("\n");
}

// ── Проверка данных ────────────────────────────────────────────────────────

/** Код заседания: 6–8 знаков без похожих символов (нет 0/O, 1/I/L). */
export const CHAIR_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const isChairCode = (v: unknown): v is string => typeof v === "string" && /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6,8}$/.test(v);
/** Заседание только на этом устройстве (не удалось получить код). */
export const isLocalCode = (v: unknown): v is string => typeof v === "string" && /^local-[a-z0-9]{6,16}$/.test(v);

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : null);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const time = (v: unknown, def = 0) => int(v, 0, 8.64e15, def);
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);

function cleanClock(v: unknown, def: Clock): Clock {
  const o = obj(v);
  if (!o) return def;
  const durationMs = int(o.durationMs, 0, MAX_CLOCK_MS, def.durationMs);
  return { durationMs, startedAt: o.startedAt == null ? null : time(o.startedAt), pausedLeft: int(o.pausedLeft, -MAX_OVERTIME_MS, MAX_CLOCK_MS, durationMs) };
}

function cleanList(v: unknown, ids: Set<string>, speechIds: Set<string>, sec: number): SpeakersList {
  const o = obj(v) ?? {};
  const f = obj(o.floor);
  const floor: Floor | null =
    f && isId(f.delegationId) && ids.has(f.delegationId)
      ? {
          delegationId: f.delegationId,
          kind: oneOf(f.kind, ["speech", "yield", "questions"] as const, "speech"),
          speechId: isId(f.speechId) && speechIds.has(f.speechId) ? f.speechId : null,
          from: isId(f.from) && ids.has(f.from) ? f.from : null,
        }
      : null;
  return {
    queue: arr(o.queue).filter((x): x is string => isId(x) && ids.has(x)).slice(0, CHAIR_LIMITS.queue),
    floor,
    clock: cleanClock(o.clock, newClock(sec * 1000)),
  };
}

/** Привести что угодно (localStorage, тело запроса) к правильному заседанию; не похоже на заседание — null. */
export function sanitizeSession(v: unknown): ChairSession | null {
  const o = obj(v);
  if (!o || o.v !== CHAIR_V || typeof o.committee !== "string") return null;
  const st = obj(o.settings) ?? {};
  const settings: ChairSettings = {
    speechSec: int(st.speechSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], DEFAULT_SPEECH_SEC),
    sound: typeof st.sound === "boolean" ? st.sound : true,
    quorum: oneOf(st.quorum, ["third", "half"] as const, "third"),
    base: oneOf(st.base, ["present", "voting"] as const, "present"),
    screenLang: oneOf(st.screenLang, ["en", "ru"] as const, "en"),
  };
  const seen = new Set<string>();
  const delegations: Delegation[] = [];
  for (const x of arr(o.delegations).slice(0, CHAIR_LIMITS.delegations)) {
    const d = obj(x);
    const name = d ? cut(d.name, CHAIR_LIMITS.name) : "";
    if (!d || !isId(d.id) || seen.has(d.id) || !name) continue;
    seen.add(d.id);
    delegations.push({ id: d.id, name, iso: typeof d.iso === "string" && ISO_RE.test(d.iso) ? d.iso : null, observer: d.observer === true, attendance: oneOf(d.attendance, ATTENDANCES, "absent") });
  }
  const ids = new Set(delegations.map((d) => d.id));
  const speeches: Speech[] = [];
  const sIds = new Set<string>();
  for (const x of arr(o.speeches).slice(-CHAIR_LIMITS.speeches)) {
    const p = obj(x);
    if (!p || !isId(p.id) || sIds.has(p.id) || !isId(p.delegationId)) continue;
    sIds.add(p.id);
    speeches.push({
      id: p.id, delegationId: p.delegationId, at: time(p.at), ms: int(p.ms, 0, MAX_CLOCK_MS, 0),
      kind: oneOf(p.kind, ["gsl", "mod", "yield"] as const, "gsl"), caucusId: isId(p.caucusId) ? p.caucusId : null,
      topic: cut(p.topic, CHAIR_LIMITS.text), score: p.score == null ? null : int(p.score, 1, 5, 3), note: cut(p.note, CHAIR_LIMITS.text),
    });
  }
  const c = obj(o.caucus);
  const caucus: Caucus | null =
    c && isId(c.id)
      ? (() => {
          const totalMs = int(c.totalMs, 0, MAX_CLOCK_MS, 0);
          const speakerMs = int(c.speakerMs, 0, MAX_CLOCK_MS, 0);
          return {
            id: c.id, kind: oneOf(c.kind, ["mod", "unmod"] as const, "mod"), topic: cut(c.topic, CHAIR_LIMITS.text),
            proposer: isId(c.proposer) && ids.has(c.proposer) ? c.proposer : null, totalMs, speakerMs,
            clock: cleanClock(c.clock, newClock(totalMs)), list: cleanList(c.list, ids, sIds, speakerMs / 1000 || settings.speechSec), ended: c.ended === true,
          };
        })()
      : null;
  const motions: Motion[] = [];
  const mIds = new Set<string>();
  for (const x of arr(o.motions).slice(-CHAIR_LIMITS.motions)) {
    const m = obj(x);
    if (!m || !isId(m.id) || mIds.has(m.id) || !MOTION_KINDS.includes(m.kind as MotionKind)) continue;
    mIds.add(m.id);
    motions.push({
      id: m.id, kind: m.kind as MotionKind, proposer: isId(m.proposer) ? m.proposer : null,
      totalSec: int(m.totalSec, 0, MAX_CLOCK_MS / 1000, 0), speakerSec: int(m.speakerSec, 0, SPEECH_SEC_RANGE[1], 0), topic: cut(m.topic, CHAIR_LIMITS.text),
      at: time(m.at), status: oneOf(m.status, ["pending", "passed", "failed", "dropped", "withdrawn"] as const, "pending"),
      yes: m.yes == null ? null : int(m.yes, 0, 999, 0), no: m.no == null ? null : int(m.no, 0, 999, 0),
      needed: m.needed == null ? null : int(m.needed, 0, 999, 0), decidedAt: m.decidedAt == null ? null : time(m.decidedAt),
    });
  }
  const cleanTally = (v: unknown): Tally | null => {
    const t = obj(v);
    if (!t) return null;
    const n = (k: string) => int(t[k], 0, 999, 0);
    return { yes: n("yes"), no: n("no"), abstain: n("abstain"), base: n("base"), needed: n("needed"), passed: t.passed === true };
  };
  const resolutions: Resolution[] = [];
  for (const x of arr(o.resolutions).slice(0, CHAIR_LIMITS.resolutions)) {
    const r = obj(x);
    if (!r || !isId(r.id) || resolutions.some((y) => y.id === r.id)) continue;
    const votes: Record<string, Vote> = {};
    for (const [k, val] of Object.entries(obj(r.votes) ?? {})) if (ids.has(k) && (val === "yes" || val === "no" || val === "abstain")) votes[k] = val;
    const cn = obj(r.counts) ?? {};
    resolutions.push({
      id: r.id, title: cut(r.title, CHAIR_LIMITS.name * 2) || "Draft Resolution", sponsors: cut(r.sponsors, CHAIR_LIMITS.text), at: time(r.at),
      mode: oneOf(r.mode, ["roll", "count"] as const, "roll"), majority: oneOf(r.majority, ["simple", "twoThirds"] as const, "simple"), votes,
      counts: { yes: int(cn.yes, 0, 999, 0), no: int(cn.no, 0, 999, 0), abstain: int(cn.abstain, 0, 999, 0) },
      status: oneOf(r.status, ["open", "passed", "failed"] as const, "open"), result: cleanTally(r.result), decidedAt: r.decidedAt == null ? null : time(r.decidedAt),
    });
  }
  const log: LogEntry[] = [];
  const lIds = new Set<string>();
  for (const x of arr(o.log).slice(-CHAIR_LIMITS.log)) {
    const l = obj(x);
    if (!l || !isId(l.id) || lIds.has(l.id)) continue;
    lIds.add(l.id);
    log.push({ id: l.id, at: time(l.at), kind: oneOf(l.kind, LOG_KINDS, "note"), delegationId: isId(l.delegationId) ? l.delegationId : null, text: cut(l.text, CHAIR_LIMITS.text) });
  }
  const r = obj(o.result);
  const result: ShownResult | null =
    r && isId(r.refId)
      ? {
          kind: oneOf(r.kind, ["motion", "resolution"] as const, "motion"), refId: r.refId, title: cut(r.title, CHAIR_LIMITS.text),
          yes: int(r.yes, 0, 999, 0), no: int(r.no, 0, 999, 0), abstain: r.abstain == null ? null : int(r.abstain, 0, 999, 0),
          needed: int(r.needed, 0, 999, 0), passed: r.passed === true, at: time(r.at), shown: r.shown === true,
        }
      : null;
  const createdAt = time(o.createdAt);
  return {
    v: CHAIR_V,
    committee: cut(o.committee, CHAIR_LIMITS.committee) || "Committee",
    agenda: cut(o.agenda, CHAIR_LIMITS.agenda),
    conference: cut(o.conference, CHAIR_LIMITS.committee),
    createdAt,
    updatedAt: Math.max(createdAt, time(o.updatedAt)),
    settings,
    delegations,
    mode: oneOf(o.mode, MODES, "gsl"),
    gsl: cleanList(o.gsl, ids, sIds, settings.speechSec),
    caucus,
    pause: o.pause == null ? null : cleanClock(o.pause, newClock(0)),
    free: cleanClock(o.free, newClock(60_000)),
    motions,
    resolutions,
    speeches,
    log,
    result,
    rollAt: o.rollAt == null ? null : time(o.rollAt),
  };
}

/** Для экрана проектора и всех без ключа: без оценок и заметок чеира о выступлениях. */
export function publicView(s: ChairSession): ChairSession {
  return { ...s, speeches: s.speeches.map((x) => ({ ...x, score: null, note: "" })) };
}

/** Код и ключ из вставленной ссылки-приглашения или просто кода. */
export function parseChairInvite(input: string): { code: string; key: string | null } | null {
  const t = input.trim();
  const m = t.match(/\/chair\/([A-Za-z0-9-]{6,22})/);
  const code = (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!isChairCode(code)) return null;
  const k = t.match(/[?&]key=([A-Za-z0-9_-]{16,64})/);
  return { code, key: k ? k[1] : null };
}
