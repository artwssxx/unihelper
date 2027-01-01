// Инструмент чеира uniMUNs (свой пульт для Model UN, как MUN Command): перекличка, кворум и большинства, общий
// список выступающих (GSL) с уступкой времени и вопросами (POI), кокусы (moderated, unmoderated, consultation of
// the whole) со своими таймерами, моушены в порядке рассмотрения с нужным большинством, right of reply, рабочие
// документы и проекты резолюций с авторами и подписавшими, поправки (дружественные и нет), голосования (быстрый
// подсчёт и поимённое с «pass»), журнал заседания, статистика делегаций для наград и экспорт итогов.
//
// Состояние заседания — один JSON (ChairSession). Меняется только действиями (applyAction): чеир на пульте копит
// действия, и если сочеир успел сохранить раньше, те же действия переигрываются поверх свежего состояния с сервера
// (replay) — ничего не теряется. Время в действиях — момент «по часам сервера» (клиент поправляет свои часы).
// Таймеры — моментами времени (startedAt/pausedLeft), а не тиками, как в lib/studyTimer.ts: идут между
// перезагрузками и одинаково видны на пульте, у сочеира и на экране проектора.
// Чистые функции без часов, сети и хранилища, с тестами (lib/munChair.test.ts).
//
// Версии: v1 — первая (резолюции с голосами внутри); v2 — голосования отдельно (votes), поправки, подписавшие,
// POI и right of reply, заметки и награды. Старое заседание переводится в v2 при чтении (migrateV1).
// Экран зала (проектор) — тоже из состояния: перекличка по одной (rollCall), настройки экрана, объявление,
// затемнение, документ на обсуждении (screen) и короткие вспышки-события (flash). Что показать — displayStage().
// Эти поля необязательны для старых сохранений v2 (sanitize подставит значения по умолчанию).

import { P5, findNation } from "@/lib/munNations";

export const CHAIR_V = 2;

export const CHAIR_LIMITS = {
  delegations: 250,
  queue: 300,
  speeches: 3000,
  log: 1500,
  motions: 400,
  resolutions: 60,
  amendments: 200,
  votes: 150,
  name: 80,
  committee: 120,
  agenda: 400,
  text: 400,
  amendText: 1500,
  note: 1000,
  code: 24,
  announce: 280,
  /** Размер JSON заседания на сервере. */
  bytes: 900_000,
} as const;

export const DEFAULT_SPEECH_SEC = 60;
export const SPEECH_SEC_RANGE = [5, 900] as const;
/** Самый длинный таймер (перерыв на обед, неформальное обсуждение) — 3 часа. */
export const MAX_CLOCK_MS = 3 * 3_600_000;
/** Сколько «сверх времени» засчитывается выступлению, если таймер забыли. */
export const MAX_OVERTIME_MS = 10 * 60_000;
/** Consultation of the whole — не дольше 15 минут. */
export const CONSULT_MAX_SEC = 15 * 60;
/** Подсказки: неформальное обсуждение обычно до 20 минут, moderated — 5–20 минут по 30–120 с на оратора. */
export const UNMOD_HINT_MAX_SEC = 20 * 60;
export const MOD_TOTAL_HINT = [5 * 60, 20 * 60] as const;
export const MOD_SPEAKER_HINT = [30, 120] as const;
/** Ожидание после конца времени перед автопереходом к следующему оратору. */
export const AUTO_NEXT_GRACE_MS = 2000;

// ── Типы ───────────────────────────────────────────────────────────────────

export const ATTENDANCES = ["absent", "present", "voting"] as const;
export type Attendance = (typeof ATTENDANCES)[number];
export const ATTENDANCE_LABEL: Record<Attendance, string> = { absent: "Absent", present: "Present", voting: "Present and voting" };

export interface Delegation {
  id: string;
  name: string;
  /** Код ISO 3166-1 alpha-2 — флаг; null — своя делегация (историческая, персона кризисного комитета). */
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
  /** Сколько вопросов (points of information) уже задали оратору. */
  pois: number;
  /** Сколько вопросов оратор готов принять; 0 — без ограничения. */
  poiMax: number;
  /** Идёт вопрос: таймер оратора на паузе (время на ответы — его, на вопросы — нет). */
  asking: boolean;
  /** Кто задаёт вопрос. */
  asker: string | null;
}

export interface SpeakersList {
  queue: string[];
  floor: Floor | null;
  /** Таймер выступления. */
  clock: Clock;
  /** Таймер вопроса (если в настройках задано время на вопрос). */
  aux: Clock | null;
}

export type CaucusKind = "mod" | "unmod" | "consult";
export type ProposerPos = "first" | "last" | "none";
export interface Caucus {
  id: string;
  kind: CaucusKind;
  topic: string;
  proposer: string | null;
  /** Автор моушена выступает первым, последним или как все. */
  proposerPos: ProposerPos;
  totalMs: number;
  /** Время на оратора (у moderated). */
  speakerMs: number;
  /** Общее время кокуса. У moderated идёт только вместе с таймером оратора. */
  clock: Clock;
  /** Свой список ораторов (у moderated). */
  list: SpeakersList;
  ended: boolean;
  /** Сколько раз продлевали. */
  extended: number;
}

/** Right of reply на трибуне: свой таймер, остальное на паузе. */
export interface ReplyFloor {
  speechId: string;
  delegationId: string;
  /** Чьё выступление задело делегацию. */
  against: string | null;
  clock: Clock;
}

export const MOTION_KINDS = ["adjourn", "suspend", "close", "draft", "amendment", "extend", "unmod", "consult", "mod", "speakingTime"] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];
export type Majority = "simple" | "twoThirds";

export interface MotionRule {
  /** Как моушен звучит на заседании. */
  label: string;
  /** Коротко по-русски, что он делает. */
  hint: string;
  /** Порядок рассмотрения: меньше — «разрушительнее», голосуется раньше. */
  rank: number;
  majority: Majority;
  fields: { total?: boolean; speaker?: boolean; topic?: boolean; ref?: "resolution" | "amendment"; proposerPos?: boolean };
}

/**
 * Моушены: порядок рассмотрения (от самого «разрушительного») и нужное большинство. Все — процедурные
 * (воздержаться нельзя). Закрытие дебатов — 2/3, остальное — простое большинство присутствующих.
 * Кокусы одного вида: дольше общее время — раньше; у moderated при равном времени — дольше на оратора.
 */
export const MOTION_RULES: Record<MotionKind, MotionRule> = {
  adjourn: { label: "Adjourn the meeting", hint: "закрыть заседание до следующей сессии", rank: 1, majority: "simple", fields: {} },
  suspend: { label: "Suspend the meeting", hint: "перерыв: обед, конец дня", rank: 2, majority: "simple", fields: { total: true } },
  close: { label: "Close debate", hint: "закончить дебаты и перейти к голосованию", rank: 3, majority: "twoThirds", fields: {} },
  draft: { label: "Introduce draft resolution", hint: "внести проект резолюции на обсуждение", rank: 4, majority: "simple", fields: { ref: "resolution", topic: true } },
  amendment: { label: "Introduce amendment", hint: "обсудить недружественную поправку", rank: 5, majority: "simple", fields: { ref: "amendment" } },
  extend: { label: "Extend caucus", hint: "продлить последний кокус", rank: 6, majority: "simple", fields: { total: true } },
  unmod: { label: "Unmoderated caucus", hint: "неформальное обсуждение, обычно до 20 мин", rank: 7, majority: "simple", fields: { total: true, topic: true } },
  consult: { label: "Consultation of the Whole", hint: "обсуждение без списка ораторов, до 15 мин", rank: 8, majority: "simple", fields: { total: true, topic: true } },
  mod: { label: "Moderated caucus", hint: "дискуссия по теме со своим списком", rank: 9, majority: "simple", fields: { total: true, speaker: true, topic: true, proposerPos: true } },
  speakingTime: { label: "Set speaking time", hint: "время выступления в GSL", rank: 10, majority: "simple", fields: { speaker: true } },
};
export const MOTION_LABEL = Object.fromEntries(MOTION_KINDS.map((k) => [k, MOTION_RULES[k].label])) as Record<MotionKind, string>;
export const MOTION_HINT = Object.fromEntries(MOTION_KINDS.map((k) => [k, MOTION_RULES[k].hint])) as Record<MotionKind, string>;
export const MOTION_MAJORITY = Object.fromEntries(MOTION_KINDS.map((k) => [k, MOTION_RULES[k].majority])) as Record<MotionKind, Majority>;
export const DISRUPTIVENESS = Object.fromEntries(MOTION_KINDS.map((k) => [k, MOTION_RULES[k].rank])) as Record<MotionKind, number>;
export const MOTION_FIELDS = Object.fromEntries(MOTION_KINDS.map((k) => [k, MOTION_RULES[k].fields])) as Record<MotionKind, MotionRule["fields"]>;
export const MAJORITY_LABEL: Record<Majority, string> = { simple: "простое большинство", twoThirds: "2/3" };
export const MAJORITY_LABEL_EN: Record<Majority, string> = { simple: "Simple majority", twoThirds: "Two-thirds majority" };

export type MotionStatus = "pending" | "passed" | "failed" | "dropped" | "withdrawn" | "ruled";
export interface Motion {
  id: string;
  kind: MotionKind;
  proposer: string | null;
  /** Общее время, с (кокусы, продление, перерыв). */
  totalSec: number;
  /** Время на оратора, с (moderated, время выступления). */
  speakerSec: number;
  /** Тема кокуса или название нового проекта резолюции. */
  topic: string;
  /** Проект резолюции или поправка, о которой моушен. */
  refId: string | null;
  proposerPos: ProposerPos;
  at: number;
  status: MotionStatus;
  yes: number | null;
  no: number | null;
  needed: number | null;
  decidedAt: number | null;
}

export type VoteType = "procedural" | "substantive";
export type VoteChoice = "yes" | "no" | "abstain" | "pass";
export type Vote = Exclude<VoteChoice, "pass">;
export interface Tally {
  yes: number;
  no: number;
  abstain: number;
  /** От скольких считается большинство. */
  base: number;
  needed: number;
  passed: boolean;
  /** Вето постоянного члена СБ. */
  veto: boolean;
}
export type VoteSubject = "resolution" | "amendment" | "motion" | "other";
export interface VoteRec {
  id: string;
  subject: VoteSubject;
  refId: string | null;
  title: string;
  type: VoteType;
  /** count — только числа (быстрый подсчёт), roll — поимённо по алфавиту. */
  mode: "count" | "roll";
  majority: Majority;
  /** Порядок поимённого голосования — по алфавиту на момент начала. */
  order: string[];
  votes: Record<string, VoteChoice>;
  /** Кто сказал «pass» в первом круге: во втором — только «за» или «против». */
  passed: string[];
  counts: { yes: number; no: number; abstain: number };
  /** Вето отмечено вручную (быстрый подсчёт в Совете Безопасности). */
  veto: boolean;
  status: "open" | "closed";
  result: Tally | null;
  at: number;
  decidedAt: number | null;
}

export type ResStage = "wp" | "draft" | "introduced" | "voting" | "passed" | "failed";
export const RES_STAGE_LABEL: Record<ResStage, string> = {
  wp: "рабочий документ", draft: "проект", introduced: "на обсуждении", voting: "голосование", passed: "принят", failed: "не принят",
};
export interface Resolution {
  id: string;
  /** «WP 1», «DR 1.1». */
  code: string;
  title: string;
  stage: ResStage;
  /** Авторы (sponsors) — обычно 2–3 делегации. */
  sponsors: string[];
  /** Подписавшие (signatories) — хотят видеть документ на обсуждении, не обязательно согласны. */
  signatories: string[];
  /** Своя пометка (у старых заседаний — авторы текстом). */
  note: string;
  at: number;
  voteId: string | null;
  decidedAt: number | null;
}

export type AmendStage = "pending" | "accepted" | "debate" | "voting" | "passed" | "failed" | "withdrawn";
export const AMEND_STAGE_LABEL: Record<AmendStage, string> = {
  pending: "ждёт моушена", accepted: "принята (дружественная)", debate: "обсуждение", voting: "голосование", passed: "принята", failed: "отклонена", withdrawn: "отозвана",
};
export interface Amendment {
  id: string;
  resId: string;
  /** «A1», «A2» — по порядку у проекта. */
  code: string;
  text: string;
  proposer: string | null;
  /** Дружественная: все авторы проекта согласны — принимается сразу. */
  friendly: boolean;
  stage: AmendStage;
  at: number;
  voteId: string | null;
  decidedAt: number | null;
}

/** Итог последнего голосования — крупно на экране проектора, пока чеир не уберёт или не даст слово следующему. */
export interface ShownResult {
  kind: "motion" | "vote";
  refId: string;
  title: string;
  yes: number;
  no: number;
  abstain: number | null;
  needed: number;
  passed: boolean;
  veto: boolean;
  at: number;
  shown: boolean;
}

export const LOG_KINDS = ["order", "privilege", "inquiry", "information", "reply", "note", "motion", "vote", "roll", "session", "doc"] as const;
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
  doc: "Документы",
};
/** Что чеир вносит в журнал руками; остальное пишет сам пульт. POI — только через вопрос оратору. */
export const MANUAL_LOG_KINDS: LogKind[] = ["order", "privilege", "inquiry", "note"];
/** Записи о делегациях, которые можно удалить из журнала. */
export const REMOVABLE_LOG_KINDS: LogKind[] = ["order", "privilege", "inquiry", "information", "reply", "note"];
export interface LogEntry {
  id: string;
  at: number;
  kind: LogKind;
  delegationId: string | null;
  /** К кому обращено: оратор для POI, задевшая делегация для right of reply. */
  target: string | null;
  text: string;
}

export type SpeechKind = "gsl" | "mod" | "yield" | "reply";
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

export const AWARDS = ["bd", "od", "hm", "vm"] as const;
export type Award = (typeof AWARDS)[number];
export const AWARD_LABEL: Record<Award, string> = { bd: "Best Delegate", od: "Outstanding Delegate", hm: "Honourable Mention", vm: "Verbal Mention" };

export type ScreenLang = "en" | "ru";
export interface ChairSettings {
  speechSec: number;
  sound: boolean;
  /** Кворум: треть членов (как для начала дебатов в ГА ООН) или больше половины. */
  quorum: "third" | "half";
  /** Большинство по резолюциям: от присутствующих или только от голосовавших «за» и «против». */
  base: "present" | "voting";
  screenLang: ScreenLang;
  /** «Следующий» сразу запускает таймер. */
  autoStart: boolean;
  /** Время вышло — слово следующему само (через пару секунд). */
  autoNext: boolean;
  /** Время на вопрос (POI), с; 0 — без таймера. */
  poiSec: number;
  /** Время на right of reply, с. */
  replySec: number;
  /** Сколько нужно авторов и подписавших вместе — процент членов комитета. */
  signPct: number;
  sponsorsMin: number;
  sponsorsMax: number;
  /** Правила Совета Безопасности: 9 голосов «за» из 15 и вето постоянных членов по существу. */
  council: boolean;
}

/** Экран зала: тема, размер текста, поля от края, затемнение, объявление и документ на обсуждении. */
export type ScreenTheme = "dark" | "light";
export type ScreenScale = "s" | "m" | "l";
export const SCREEN_SCALE: Record<ScreenScale, number> = { s: 0.88, m: 1, l: 1.14 };
export interface Announcement {
  text: string;
  /** Во весь экран (иначе — полоса внизу). */
  full: boolean;
  at: number;
}
export interface ScreenState {
  theme: ScreenTheme;
  scale: ScreenScale;
  /** Поля от края для проекторов, которые обрезают картинку (overscan). */
  safe: boolean;
  blackout: boolean;
  announce: Announcement | null;
  /** Проект резолюции, который сейчас обсуждают, — карточка на экране. */
  doc: string | null;
}
export const DEFAULT_SCREEN: ScreenState = { theme: "dark", scale: "m", safe: false, blackout: false, announce: null, doc: null };

/** Перекличка по одной: порядок (по алфавиту на момент начала), кого вызывают, кого уже отметили. */
export interface RollCall {
  order: string[];
  cursor: number;
  marked: string[];
  startedAt: number;
}

/** Короткое событие для экрана: point, уступка времени, отказ в right of reply (видно FLASH_MS). */
export const FLASH_KINDS = ["order", "privilege", "inquiry", "information", "yieldChair", "yieldDelegation", "yieldQuestions", "replyDenied", "replyOut", "ruled"] as const;
export type FlashKind = (typeof FLASH_KINDS)[number];
export interface Flash {
  kind: FlashKind;
  delegationId: string | null;
  target: string | null;
  at: number;
}
export const FLASH_MS = 7000;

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
  reply: ReplyFloor | null;
  /** Таймер перерыва (null — перерыв без времени). */
  pause: Clock | null;
  /** Таймер «просто так» — во время голосования и после закрытия. */
  free: Clock;
  motions: Motion[];
  /** Моушен, по которому сейчас голосуют (виден на проекторе). */
  floorMotion: string | null;
  resolutions: Resolution[];
  amendments: Amendment[];
  votes: VoteRec[];
  /** Открытое голосование (одно за раз). */
  activeVote: string | null;
  speeches: Speech[];
  log: LogEntry[];
  result: ShownResult | null;
  rollAt: number | null;
  /** Заметки чеира о делегациях — только у чеиров, на проектор не попадают. */
  notes: Record<string, string>;
  /** Кандидаты на награды — только у чеиров. */
  awards: Record<string, Award>;
  /** Экран зала. */
  screen: ScreenState;
  /** Идёт перекличка по одной. */
  rollCall: RollCall | null;
  /** Последнее короткое событие для экрана. */
  flash: Flash | null;
}

// ── Мелочи ─────────────────────────────────────────────────────────────────

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const int = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? clampN(Math.round(v), lo, hi) : def);
const cut = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Многострочный текст (поправка): пробелы внутри строк сжимаются, строки сохраняются. */
const cutText = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
const ISO_RE = /^[A-Z]{2}$/;
const uniq = <T,>(xs: T[]) => [...new Set(xs)];

export const simpleMajority = (n: number) => (n <= 0 ? 0 : Math.floor(n / 2) + 1);
export const twoThirds = (n: number) => (n <= 0 ? 0 : Math.ceil((n * 2) / 3));
export const neededFor = (m: Majority, n: number) => (m === "twoThirds" ? twoThirds(n) : simpleMajority(n));
/** Совет Безопасности: 9 из 15 (Устав ООН, ст. 27); в комитете другого размера — те же 3/5 членов. */
export const councilNeed = (members: number) => (members <= 0 ? 0 : members === 15 ? 9 : Math.ceil((members * 3) / 5));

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

/** То же по-английски — для экрана проектора и отчёта: «90 s», «10 min», «1 min 30 s». */
export function durTextEn(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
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
/** Добавить время (продление, +15 с): идёт таймер или нет — неважно. */
export const clockAdd = (c: Clock, ms: number): Clock => ({ ...c, durationMs: clampN(c.durationMs + ms, 0, MAX_CLOCK_MS), pausedLeft: Math.min(MAX_CLOCK_MS, c.pausedLeft + ms) });
/** Новый отрезок с остатком старого: тот же ход (идёт — идёт дальше). Для уступки времени. */
const clockRest = (c: Clock, now: number): Clock => {
  const left = clockLeft(c, now);
  return { durationMs: left, startedAt: c.startedAt != null ? now : null, pausedLeft: left };
};
/** Доля прошедшего времени 0…1 — для полоски. */
export const clockProgress = (c: Clock, now: number) => (c.durationMs > 0 ? clampN(1 - clockRaw(c, now) / c.durationMs, 0, 1) : 0);

// ── Создание ───────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: ChairSettings = {
  speechSec: DEFAULT_SPEECH_SEC, sound: true, quorum: "third", base: "present", screenLang: "en",
  autoStart: false, autoNext: false, poiSec: 0, replySec: 30, signPct: 25, sponsorsMin: 2, sponsorsMax: 3, council: false,
};

const emptyList = (sec: number): SpeakersList => ({ queue: [], floor: null, clock: newClock(sec * 1000), aux: null });
const newFloor = (delegationId: string, kind: FloorKind, speechId: string | null, from: string | null = null): Floor =>
  ({ delegationId, kind, speechId, from, pois: 0, poiMax: 0, asking: false, asker: null });

/** Делегация из строки: название из списка ООН получает код ISO и официальное написание. */
export function delegationFrom(id: string, raw: string, observer?: boolean): Delegation | null {
  const name = cut(raw, CHAIR_LIMITS.name);
  if (!name) return null;
  const n = findNation(name);
  return { id, name: n ? n.name : name, iso: n ? n.iso : null, observer: observer ?? Boolean(n?.observer), attendance: "absent" };
}

export type NewDelegationInput = string | { name: string; iso?: string | null; observer?: boolean };

export function newSession(
  input: { committee: string; agenda?: string; conference?: string; delegations?: NewDelegationInput[]; speechSec?: number; council?: boolean },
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
    settings: { ...DEFAULT_SETTINGS, speechSec, council: input.council === true },
    delegations: [],
    mode: "gsl",
    gsl: emptyList(speechSec),
    caucus: null,
    reply: null,
    pause: null,
    free: newClock(60_000),
    motions: [],
    floorMotion: null,
    resolutions: [],
    amendments: [],
    votes: [],
    activeVote: null,
    speeches: [],
    log: [],
    result: null,
    rollAt: null,
    notes: {},
    awards: {},
    screen: { ...DEFAULT_SCREEN },
    rollCall: null,
    flash: null,
  };
  const items = (input.delegations ?? [])
    .map((x) => (typeof x === "string" ? { name: x.trim() } : { ...x, name: (x.name ?? "").trim() }))
    .filter((x) => x.name);
  if (items.length) s = applyAction(s, { t: "delAdd", at, items: items.map((x) => ({ ...x, id: makeId() })) });
  return s;
}

/** Делегации из текста: по одной в строке, через запятую или точку с запятой. */
export const parseDelegationList = (text: string) =>
  text.split(/[\n;,]+/).map((x) => x.trim()).filter(Boolean).slice(0, CHAIR_LIMITS.delegations);

/** Инициалы своей делегации для значка вместо флага: «Winston Churchill» → «WC», «Hogwarts» → «HO». */
export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

// ── Подсчёты ───────────────────────────────────────────────────────────────

export const delegationById = (s: ChairSession, id: string | null | undefined) => (id ? s.delegations.find((d) => d.id === id) ?? null : null);
export const delName = (s: ChairSession, id: string | null | undefined) => delegationById(s, id)?.name ?? (id ? "Делегация удалена" : "");
const isPresent = (d: Delegation) => d.attendance !== "absent";
const members = (s: ChairSession) => s.delegations.filter((d) => !d.observer);
/** По алфавиту (как на перекличке и поимённом голосовании). */
export const alphabetical = (a: Delegation, b: Delegation) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });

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
  const m = members(s);
  const present = m.filter(isPresent);
  const observersPresent = s.delegations.filter((d) => d.observer && isPresent(d)).length;
  const need = m.length === 0 ? 0 : s.settings.quorum === "half" ? simpleMajority(m.length) : Math.ceil(m.length / 3);
  return {
    members: m.length,
    present: present.length,
    presentVoting: present.filter((d) => d.attendance === "voting").length,
    observersPresent,
    need,
    ok: m.length > 0 && present.length >= need,
    procedural: present.length + observersPresent,
    simple: simpleMajority(present.length),
    twoThirds: twoThirds(present.length),
  };
}

/** Кто голосует: по существу — присутствующие члены; по процедуре — все присутствующие, с наблюдателями. */
export const votersFor = (s: ChairSession, type: VoteType) => s.delegations.filter((d) => isPresent(d) && (type === "procedural" || !d.observer));
/** Для совместимости: голосующие по резолюции. */
export const resolutionVoters = (s: ChairSession) => votersFor(s, "substantive");

/**
 * Можно ли делегации так проголосовать. Отсутствующие не голосуют; наблюдатели — только по процедуре; по процедуре
 * воздержаться и «pass» нельзя; «present and voting» не воздерживается; «pass» — только в первом круге поимённого
 * голосования; сказавший «pass» во втором круге голосует только «за» или «против».
 */
export function canVote(d: Delegation | null, vote: VoteChoice, opts: { type?: VoteType; round?: 1 | 2; passedBefore?: boolean } = {}): boolean {
  const type = opts.type ?? "substantive";
  if (!d || d.attendance === "absent") return false;
  if (type === "substantive" && d.observer) return false;
  if (type === "procedural") return vote === "yes" || vote === "no";
  if (vote === "abstain") return d.attendance !== "voting" && !opts.passedBefore;
  if (vote === "pass") return opts.round !== 2;
  return true;
}

/** Большинство и вето по правилам заседания. */
function tallyOf(s: ChairSession, type: VoteType, majority: Majority, yes: number, no: number, abstain: number, veto: boolean): Tally {
  const q = quorumInfo(s);
  let base: number;
  let needed: number;
  if (s.settings.council && q.members > 0) {
    base = q.members;
    needed = councilNeed(q.members);
  } else if (type === "procedural") {
    base = q.procedural > 0 ? q.procedural : yes + no;
    needed = neededFor(majority, base);
  } else {
    base = s.settings.base === "voting" ? yes + no : q.present > 0 ? Math.max(q.present, yes + no + abstain) : yes + no + abstain;
    needed = neededFor(majority, base);
  }
  const vetoed = veto && type === "substantive";
  return { yes, no, abstain, base, needed, passed: yes > 0 && yes >= needed && !vetoed, veto: vetoed };
}

/** Голосование по моушену: процедурное — большинство от присутствующих (с наблюдателями), воздержаться нельзя. */
export function motionTally(s: ChairSession, kind: MotionKind, yes: number, no: number): Tally {
  return tallyOf(s, "procedural", MOTION_MAJORITY[kind], yes, no, 0, false);
}

/** Порядок поимённого голосования: закреплённый при начале + новые присутствующие в конце (по алфавиту). */
export function rollOrder(s: ChairSession, v: VoteRec): Delegation[] {
  const eligible = votersFor(s, v.type);
  const ids = new Set(eligible.map((d) => d.id));
  const fixed = v.order.filter((id) => ids.has(id)).map((id) => delegationById(s, id)!);
  const inFixed = new Set(fixed.map((d) => d.id));
  return [...fixed, ...eligible.filter((d) => !inFixed.has(d.id)).sort(alphabetical)];
}

export interface RollState {
  /** 1 — первый круг, 2 — второй (сказавшие «pass»), 0 — все проголосовали. */
  round: 0 | 1 | 2;
  /** Кого вызывать сейчас. */
  current: string | null;
  missing: string[];
  passes: string[];
}

export function rollState(s: ChairSession, v: VoteRec): RollState {
  const order = rollOrder(s, v);
  const missing = order.filter((d) => !v.votes[d.id]).map((d) => d.id);
  const passes = order.filter((d) => v.votes[d.id] === "pass").map((d) => d.id);
  const round = missing.length ? 1 : passes.length ? 2 : 0;
  return { round, current: round === 1 ? missing[0] : round === 2 ? passes[0] : null, missing, passes };
}

export function voteTally(s: ChairSession, v: VoteRec): Tally {
  if (v.status === "closed" && v.result) return v.result;
  let yes = 0, no = 0, abstain = 0;
  let veto = v.veto;
  if (v.mode === "roll") {
    for (const d of rollOrder(s, v)) {
      const x = v.votes[d.id];
      if (x === "yes") yes++;
      else if (x === "no") {
        no++;
        if (s.settings.council && !d.observer && d.iso && P5.includes(d.iso)) veto = true;
      } else if (x === "abstain") abstain++;
    }
  } else ({ yes, no, abstain } = v.counts);
  if (v.type === "procedural") abstain = 0;
  return tallyOf(s, v.type, v.majority, yes, no, abstain, veto);
}

/** Постоянные члены СБ, проголосовавшие «против» (вето), — для подписи. */
export function vetoedBy(s: ChairSession, v: VoteRec): string[] {
  if (!s.settings.council || v.type !== "substantive" || v.mode !== "roll") return [];
  return rollOrder(s, v).filter((d) => v.votes[d.id] === "no" && d.iso && P5.includes(d.iso)).map((d) => d.id);
}

export const activeVoteOf = (s: ChairSession) => (s.activeVote ? s.votes.find((v) => v.id === s.activeVote && v.status === "open") ?? null : null);

/** Моушены, ждущие голосования, в порядке рассмотрения: сначала самые разрушительные. */
export function motionOrder(motions: Motion[]): Motion[] {
  return motions
    .filter((m) => m.status === "pending")
    .slice()
    .sort((a, b) =>
      DISRUPTIVENESS[a.kind] - DISRUPTIVENESS[b.kind]
      // одного вида: дольше — разрушительнее; у moderated при равном общем времени — дольше на оратора
      || b.totalSec - a.totalSec
      || (a.kind === "mod" ? b.speakerSec - a.speakerSec : 0)
      || a.at - b.at,
    );
}

/** Подсказки к моушену (не запрещают): кокус длиннее обычного и т. п. */
export function motionWarnings(kind: MotionKind, totalSec: number, speakerSec: number): string[] {
  const w: string[] = [];
  if (kind === "unmod" && totalSec > UNMOD_HINT_MAX_SEC) w.push("Неформальное обсуждение обычно не дольше 20 минут.");
  if (kind === "mod") {
    if (totalSec && (totalSec < MOD_TOTAL_HINT[0] || totalSec > MOD_TOTAL_HINT[1])) w.push("Moderated caucus обычно 5–20 минут.");
    if (speakerSec && (speakerSec < MOD_SPEAKER_HINT[0] || speakerSec > MOD_SPEAKER_HINT[1])) w.push("На оратора обычно 30–120 секунд.");
    if (totalSec && speakerSec && totalSec % speakerSec) w.push("Общее время не делится на время оратора — последнему достанется меньше.");
  }
  return w;
}

/** Почему моушен нельзя внести (null — можно). */
export function motionProblem(s: ChairSession, kind: MotionKind, totalSec: number, speakerSec: number, refId: string | null): string | null {
  const f = MOTION_FIELDS[kind];
  if ((kind === "mod" || kind === "unmod" || kind === "consult" || kind === "extend") && totalSec <= 0) return "Укажите время.";
  if (kind === "consult" && totalSec > CONSULT_MAX_SEC) return "Consultation of the whole — не дольше 15 минут.";
  if (kind === "mod" && speakerSec > totalSec) return "Время на оратора больше общего времени.";
  if (kind === "extend" && !s.caucus) return "Продлевать нечего: кокусов ещё не было.";
  if (f.ref === "amendment") {
    const a = s.amendments.find((x) => x.id === refId);
    if (!a || a.stage !== "pending") return "Выберите недружественную поправку, которая ждёт моушена.";
  }
  if (f.ref === "resolution" && refId) {
    const r = s.resolutions.find((x) => x.id === refId);
    if (!r || (r.stage !== "draft" && r.stage !== "wp")) return "Этот документ уже внесён или проголосован.";
  }
  return null;
}

/** Что сейчас на таймере: главный (оратор, кокус, перерыв, right of reply) и общий (у moderated). */
export function activeClocks(s: ChairSession): { main: Clock | null; total: Clock | null; list: SpeakersList | null; listName: ListName | null; reply: boolean } {
  if (s.reply) return { main: s.reply.clock, total: null, list: null, listName: null, reply: true };
  if (s.mode === "gsl") return { main: s.gsl.clock, total: null, list: s.gsl, listName: "gsl", reply: false };
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) {
    return s.caucus.kind === "mod"
      ? { main: s.caucus.list.clock, total: s.caucus.clock, list: s.caucus.list, listName: "caucus", reply: false }
      : { main: s.caucus.clock, total: null, list: null, listName: null, reply: false };
  }
  if (s.mode === "suspended") return { main: s.pause, total: null, list: null, listName: null, reply: false };
  return { main: s.free, total: null, list: null, listName: null, reply: false };
}

/** Сколько ораторов вмещает moderated caucus и сколько уже выступили. */
export function caucusSpeakers(s: ChairSession, c: Caucus): { spoke: number; max: number } {
  const spoke = s.speeches.filter((x) => x.caucusId === c.id).length;
  return { spoke, max: c.speakerMs > 0 ? Math.floor(c.totalMs / c.speakerMs) : 0 };
}

/** Можно ли сейчас задать вопрос оратору: в GSL — только если оратор уступил время на вопросы; в moderated — да. */
export function poiAllowed(s: ChairSession): boolean {
  if (s.reply) return false;
  const { list, listName } = activeClocks(s);
  const f = list?.floor;
  if (!f || f.asking) return false;
  if (f.poiMax > 0 && f.pois >= f.poiMax) return false;
  return listName === "gsl" ? f.kind === "questions" : listName === "caucus";
}

/** Right of reply на right of reply не допускается: последнее выступление задевшей делегации — ответ. */
export function replyOutOfOrder(s: ChairSession, against: string | null): boolean {
  if (!against) return false;
  const last = s.speeches.filter((x) => x.delegationId === against).reduce<Speech | null>((a, b) => (!a || b.at >= a.at ? b : a), null);
  return last?.kind === "reply";
}

// ── Документы ──────────────────────────────────────────────────────────────

/** Сколько нужно авторов и подписавших вместе (процент членов комитета, вверх). */
export const signaturesNeeded = (s: ChairSession) => Math.ceil((members(s).length * s.settings.signPct) / 100);

export interface ResCheck {
  sponsors: number;
  signed: number;
  needed: number;
  problems: string[];
  ok: boolean;
}

/** Проверка рабочего документа перед тем, как принять его как проект резолюции. */
export function resolutionCheck(s: ChairSession, r: Resolution): ResCheck {
  const ids = new Set(s.delegations.map((d) => d.id));
  const sponsors = r.sponsors.filter((x) => ids.has(x)).length;
  const signed = uniq([...r.sponsors, ...r.signatories].filter((x) => ids.has(x))).length;
  const needed = signaturesNeeded(s);
  const { sponsorsMin: min, sponsorsMax: max } = s.settings;
  const problems: string[] = [];
  if (sponsors < min) problems.push(`Авторов ${sponsors}, нужно не меньше ${min}.`);
  if (sponsors > max) problems.push(`Авторов ${sponsors}, можно не больше ${max}.`);
  if (signed < needed) problems.push(`Авторов и подписавших ${signed}, нужно ${needed} (${s.settings.signPct}% комитета).`);
  return { sponsors, signed, needed, problems, ok: problems.length === 0 };
}

export const resLabel = (r: Resolution) => (r.code && r.title ? `${r.code}: ${r.title}` : r.code || r.title || "Draft Resolution");
export const amendLabel = (s: ChairSession, a: Amendment) => {
  const r = s.resolutions.find((x) => x.id === a.resId);
  return `${r ? `${r.code || r.title} ` : ""}Amendment ${a.code}`.trim();
};

/** Следующий номер: «WP 3», «DR 1.2» (у проектов — номер темы повестки 1). */
export function nextCode(s: ChairSession, stage: "wp" | "draft"): string {
  const re = stage === "wp" ? /^WP\s*(\d+)$/i : /^DR\s*\d+\.(\d+)$/i;
  const n = s.resolutions.reduce((m, r) => Math.max(m, Number(r.code.match(re)?.[1] ?? 0)), 0) + 1;
  return stage === "wp" ? `WP ${n}` : `DR 1.${n}`;
}

// ── Действия ───────────────────────────────────────────────────────────────

export type ListName = "gsl" | "caucus";

export type ChairActionBody =
  | { t: "meta"; committee?: string; agenda?: string; conference?: string }
  | { t: "settings"; patch: Partial<ChairSettings> }
  | { t: "delAdd"; items: { id: string; name: string; iso?: string | null; observer?: boolean }[] }
  | { t: "delRemove"; id: string }
  | { t: "delObserver"; id: string; observer: boolean }
  | { t: "delEdit"; id: string; name?: string; iso?: string | null }
  | { t: "attend"; id: string; attendance: Attendance }
  | { t: "attendAll"; attendance: Attendance }
  | { t: "rollDone" }
  /** Перекличка по одной: начать, отметить (и дальше), перейти к номеру, закончить (record — записать в журнал). */
  | { t: "rollStart" }
  | { t: "rollMark"; id: string; attendance: Attendance }
  | { t: "rollGoto"; index: number }
  | { t: "rollEnd"; record?: boolean }
  | { t: "screen"; patch: Partial<Pick<ScreenState, "theme" | "scale" | "safe" | "blackout" | "doc">> }
  | { t: "announce"; text: string; full?: boolean }
  | { t: "announceClear" }
  | { t: "queueAdd"; list: ListName; delegationId: string }
  | { t: "queueRemove"; list: ListName; index: number }
  | { t: "queueMove"; list: ListName; index: number; dir: -1 | 1 }
  | { t: "queueMoveTo"; list: ListName; from: number; to: number }
  | { t: "queueClear"; list: ListName }
  /** Слово следующему в очереди; speechId — id новой записи выступления. ifFloor — кто должен быть на трибуне (защита от двойного нажатия и автоперехода на двух устройствах). */
  | { t: "next"; list: ListName; speechId: string; ifFloor?: string | null }
  /** Закончить выступление без следующего. */
  | { t: "floorEnd"; list: ListName }
  | { t: "yield"; to: "chair" | "questions" | "delegation"; delegationId?: string; speechId?: string; max?: number }
  | { t: "poiAsk"; id: string; delegationId: string | null }
  | { t: "poiAnswer" }
  /** Таймер. «Старт», когда на трибуне никого, а в очереди есть делегации, сначала даёт слово первой (speechId — id записи выступления). */
  | { t: "timer"; op: "start" | "pause" | "reset"; speechId?: string }
  | { t: "timerSet"; ms: number }
  | { t: "timerAdd"; ms: number }
  | { t: "motionAdd"; id: string; kind: MotionKind; proposer: string | null; totalSec?: number; speakerSec?: number; topic?: string; refId?: string | null; proposerPos?: ProposerPos }
  | { t: "motionWithdraw"; id: string }
  | { t: "motionRule"; id: string }
  | { t: "motionRemove"; id: string }
  | { t: "motionFloor"; id: string | null }
  | { t: "motionVote"; id: string; yes: number; no: number; caucusId?: string; voteId?: string }
  | { t: "caucusEnd" }
  | { t: "caucusExtend"; sec: number }
  | { t: "mode"; mode: ChairMode; ms?: number }
  | { t: "reply"; id: string; delegationId: string; against: string | null; grant: boolean; sec?: number }
  | { t: "replyEnd" }
  | { t: "resAdd"; id: string; code?: string; title?: string; stage?: "wp" | "draft"; sponsors?: string[] | string; signatories?: string[]; note?: string }
  | { t: "resEdit"; id: string; code?: string; title?: string; note?: string }
  | { t: "resSign"; id: string; delegationId: string; role: "sponsor" | "signatory" | null }
  | { t: "resStage"; id: string; stage: "wp" | "draft" | "introduced"; force?: boolean }
  | { t: "resRemove"; id: string }
  | { t: "amendAdd"; id: string; resId: string; text: string; proposer: string | null; friendly: boolean }
  | { t: "amendStage"; id: string; stage: "pending" | "debate" | "withdrawn" }
  | { t: "amendRemove"; id: string }
  | { t: "voteOpen"; id: string; subject: VoteSubject; refId?: string | null; title?: string; type?: VoteType; mode?: "count" | "roll"; majority?: Majority }
  | { t: "voteMode"; id: string; mode: "count" | "roll" }
  | { t: "voteMajority"; id: string; majority: Majority }
  | { t: "voteCast"; id: string; delegationId: string; vote: VoteChoice | null }
  | { t: "voteCounts"; id: string; yes: number; no: number; abstain: number }
  | { t: "voteVeto"; id: string; veto: boolean }
  | { t: "voteClose"; id: string }
  | { t: "voteCancel"; id: string }
  | { t: "voteReopen"; id: string }
  | { t: "log"; id: string; kind: LogKind; delegationId: string | null; text?: string }
  | { t: "logRemove"; id: string }
  | { t: "score"; speechId: string; score?: number | null; note?: string }
  | { t: "speechRemove"; id: string }
  | { t: "note"; delegationId: string; text: string }
  | { t: "award"; delegationId: string; award: Award | null }
  | { t: "result"; shown: boolean };

export type ChairAction = ChairActionBody & { at: number };

/** Запись журнала. id авто-записей — из момента и номера записи в этот момент: при переигрывании те же. */
const logLine = (s: ChairSession, at: number, kind: LogKind, text: string, delegationId: string | null = null, id?: string, target: string | null = null): ChairSession => ({
  ...s,
  log: [...s.log, { id: id ?? `l${at.toString(36)}-${s.log.filter((l) => l.at === at).length}`, at, kind, delegationId, target, text: cut(text, CHAIR_LIMITS.text) }].slice(-CHAIR_LIMITS.log),
});

const flashOf = (s: ChairSession, kind: FlashKind, at: number, delegationId: string | null = null, target: string | null = null): ChairSession => ({ ...s, flash: { kind, delegationId, target, at } });

const withSpeeches = (s: ChairSession, speeches: Speech[]): ChairSession => ({ ...s, speeches: speeches.slice(-CHAIR_LIMITS.speeches) });
const addSpeech = (s: ChairSession, x: Omit<Speech, "ms" | "score" | "note">): ChairSession => withSpeeches(s, [...s.speeches, { ...x, ms: 0, score: null, note: "" }]);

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

const hideResult = (s: ChairSession): ChairSession => (s.result?.shown ? { ...s, result: { ...s.result, shown: false } } : s);

/** Слово следующему в списке (или освободить трибуну, если очередь пуста / speechId не дан). */
function takeNext(s: ChairSession, name: ListName, at: number, speechId: string | null): ChairSession {
  const list = getList(s, name);
  if (!list) return s;
  let out = closeFloor(s, list, at);
  const [first, ...rest] = list.queue;
  const nextId = speechId && first && delegationById(out, first) ? first : null;
  const floor: Floor | null = nextId ? newFloor(nextId, "speech", speechId) : null;
  const start = Boolean(floor && out.settings.autoStart);
  const fresh = newClock(listSpeechMs(out, name));
  const clock = start ? clockStart(fresh, at) : fresh;
  out = setList(out, name, { queue: speechId ? rest : list.queue, floor, clock, aux: null });
  if (name === "caucus" && out.caucus) out = { ...out, caucus: { ...out.caucus, clock: start ? clockStart(out.caucus.clock, at) : clockPause(out.caucus.clock, at) } };
  if (floor && speechId) {
    const c = name === "caucus" ? out.caucus : null;
    out = addSpeech(out, { id: speechId, delegationId: floor.delegationId, at, kind: name === "gsl" ? "gsl" : "mod", caucusId: c?.id ?? null, topic: c?.topic ?? "" });
  }
  return hideResult(out);
}

const CAUCUS_NAME: Record<CaucusKind, string> = { mod: "Moderated caucus", unmod: "Unmoderated caucus", consult: "Consultation of the whole" };

function endCaucus(s: ChairSession, at: number, why: string): ChairSession {
  const c = s.caucus;
  if (!c || c.ended) return { ...s, mode: s.mode === "caucus" ? "gsl" : s.mode };
  let out = c.kind === "mod" ? closeFloor(s, c.list, at) : s;
  out = {
    ...out,
    mode: "gsl",
    caucus: { ...c, ended: true, clock: clockPause(c.clock, at), list: { ...c.list, floor: null, clock: clockPause(c.list.clock, at), aux: null } },
  };
  return logLine(out, at, "session", `${CAUCUS_NAME[c.kind]}${c.topic ? ` «${c.topic}»` : ""} — ${why}. Возврат к General Speakers' List.`);
}

function endReply(s: ChairSession, at: number): ChairSession {
  const r = s.reply;
  if (!r) return s;
  const ms = clockElapsed(r.clock, at);
  return { ...s, reply: null, speeches: s.speeches.map((x) => (x.id === r.speechId ? { ...x, ms } : x)) };
}

/** Применить к активному таймеру (right of reply, оратор, кокус, перерыв, свободный). */
function onActiveClock(s: ChairSession, fn: (c: Clock) => Clock, opts: { total?: (c: Clock) => Clock } = {}): ChairSession {
  if (s.reply) return { ...s, reply: { ...s.reply, clock: fn(s.reply.clock) } };
  if (s.mode === "gsl") return { ...s, gsl: { ...s.gsl, clock: fn(s.gsl.clock) } };
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) {
    const c = s.caucus;
    if (c.kind === "mod") return { ...s, caucus: { ...c, list: { ...c.list, clock: fn(c.list.clock) }, clock: opts.total ? opts.total(c.clock) : c.clock } };
    return { ...s, caucus: { ...c, clock: fn(c.clock) } };
  }
  if (s.mode === "suspended") return s.pause ? { ...s, pause: fn(s.pause) } : s;
  return { ...s, free: fn(s.free) };
}

/** Поставить на паузу выступление в текущем списке (когда дают right of reply). */
function pauseLists(s: ChairSession, at: number): ChairSession {
  let out: ChairSession = { ...s, gsl: { ...s.gsl, clock: clockPause(s.gsl.clock, at) } };
  if (out.caucus && !out.caucus.ended) out = { ...out, caucus: { ...out.caucus, clock: clockPause(out.caucus.clock, at), list: { ...out.caucus.list, clock: clockPause(out.caucus.list.clock, at) } } };
  return out;
}

export function motionText(s: ChairSession, m: Motion): string {
  const parts: string[] = [MOTION_LABEL[m.kind]];
  const ref = m.refId ? s.resolutions.find((r) => r.id === m.refId) ?? null : null;
  const am = m.kind === "amendment" && m.refId ? s.amendments.find((a) => a.id === m.refId) ?? null : null;
  if (ref) parts.push(`«${resLabel(ref)}»`);
  else if (am) parts.push(`«${amendLabel(s, am)}»`);
  else if (m.topic) parts.push(`«${m.topic}»`);
  if (m.kind === "mod") parts.push(`${durText(m.totalSec)}, по ${durText(m.speakerSec)} на оратора`);
  else if (m.kind === "speakingTime") parts.push(durText(m.speakerSec));
  else if (MOTION_FIELDS[m.kind].total && m.totalSec > 0) parts.push(durText(m.totalSec));
  if (m.proposer) parts.push(`предложила делегация ${delName(s, m.proposer)}`);
  return parts.join(", ");
}

const newResolution = (id: string, code: string, title: string, stage: ResStage, at: number, extra: Partial<Resolution> = {}): Resolution => ({
  id, code: cut(code, CHAIR_LIMITS.code), title: cut(title, CHAIR_LIMITS.name * 2), stage, sponsors: [], signatories: [], note: "", at, voteId: null, decidedAt: null, ...extra,
});

/** Продлить кокус (моушен или решение чеира): перебор не съедает продление. */
function extendCaucus(s: ChairSession, addMs: number, at: number): ChairSession {
  if (!s.caucus) return s;
  const add = clampN(addMs, 0, MAX_CLOCK_MS);
  const c = s.caucus;
  const base: Clock = clockRaw(c.clock, at) < 0 ? { ...c.clock, startedAt: c.clock.startedAt != null ? at : null, pausedLeft: 0 } : c.clock;
  return {
    ...s,
    gsl: { ...s.gsl, clock: clockPause(s.gsl.clock, at) },
    mode: "caucus",
    caucus: { ...c, ended: false, extended: c.extended + 1, totalMs: c.totalMs + add, clock: clockAdd(base, add) },
  };
}

/** Последствия принятого моушена. */
function applyMotion(s: ChairSession, m: Motion, at: number, caucusId: string): ChairSession {
  switch (m.kind) {
    case "mod":
    case "unmod":
    case "consult": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "заменён новым кокусом") : s;
      out = endReply(out, at);
      const totalMs = clampN(m.totalSec * 1000, 0, MAX_CLOCK_MS);
      const speakerMs = m.kind === "mod" ? clampN(m.speakerSec * 1000, 0, MAX_CLOCK_MS) : 0;
      const proposer = m.proposer && delegationById(out, m.proposer) ? m.proposer : null;
      const proposerPos: ProposerPos = m.kind === "mod" && proposer ? m.proposerPos : "none";
      const caucus: Caucus = {
        id: caucusId, kind: m.kind, topic: m.topic, proposer, proposerPos, totalMs, speakerMs,
        clock: newClock(totalMs),
        list: { queue: proposer && proposerPos !== "none" ? [proposer] : [], floor: null, clock: newClock(speakerMs), aux: null },
        ended: false,
        extended: 0,
      };
      // GSL на паузе, пока идёт кокус
      return { ...out, gsl: { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, caucus, mode: "caucus" };
    }
    case "extend":
      return extendCaucus(s, m.totalSec * 1000, at);
    case "close": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "дебаты закрыты") : s;
      out = endReply(out, at);
      return { ...out, gsl: { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, mode: "voting" };
    }
    case "suspend": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "перерыв") : s;
      out = endReply(out, at);
      const ms = clampN(m.totalSec * 1000, 0, MAX_CLOCK_MS);
      return { ...out, gsl: { ...out.gsl, clock: clockPause(out.gsl.clock, at) }, mode: "suspended", pause: ms > 0 ? clockStart(newClock(ms), at) : null };
    }
    case "adjourn": {
      let out = s.caucus && !s.caucus.ended ? endCaucus(s, at, "заседание закрыто") : s;
      out = endReply(out, at);
      out = closeFloor(out, out.gsl, at);
      return { ...out, gsl: { ...out.gsl, floor: null, aux: null, clock: clockPause(out.gsl.clock, at) }, mode: "adjourned" };
    }
    case "draft": {
      const r = m.refId ? s.resolutions.find((x) => x.id === m.refId) : null;
      if (r) return logLine({ ...s, resolutions: s.resolutions.map((x) => (x.id === r.id ? { ...x, stage: "introduced" } : x)), screen: { ...s.screen, doc: r.id } }, at, "doc", `${resLabel(r)} внесён на обсуждение.`);
      if (s.resolutions.length >= CHAIR_LIMITS.resolutions) return s;
      // короткая тема — это номер («DR 1.1»), длинная — название
      const short = m.topic.length <= CHAIR_LIMITS.code;
      const code = short && m.topic ? m.topic : nextCode(s, "draft");
      const sponsors = m.proposer && delegationById(s, m.proposer) ? [m.proposer] : [];
      const fresh = newResolution(m.id, code, short ? "" : m.topic, "introduced", at, { sponsors });
      return logLine({ ...s, resolutions: [...s.resolutions, fresh], screen: { ...s.screen, doc: fresh.id } }, at, "doc", `${resLabel(fresh)} внесён на обсуждение.`);
    }
    case "amendment": {
      const a = s.amendments.find((x) => x.id === m.refId);
      if (!a || a.stage !== "pending") return s;
      return { ...s, amendments: s.amendments.map((x) => (x.id === a.id ? { ...x, stage: "debate" } : x)) };
    }
    case "speakingTime": {
      const sec = clampN(m.speakerSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1]);
      const gsl = s.gsl.floor || clockRunning(s.gsl.clock) ? s.gsl : { ...s.gsl, clock: newClock(sec * 1000) };
      return { ...s, settings: { ...s.settings, speechSec: sec }, gsl };
    }
  }
}

/** Изменить документ (проект, рабочий документ) — только до голосования. */
const mapRes = (s: ChairSession, id: string, fn: (r: Resolution) => Resolution): ChairSession => {
  const r = s.resolutions.find((x) => x.id === id);
  if (!r || r.stage === "voting" || r.stage === "passed" || r.stage === "failed") return s;
  const next = fn(r);
  return next === r ? s : { ...s, resolutions: s.resolutions.map((x) => (x.id === id ? next : x)) };
};

/** Изменить открытое голосование. */
const mapVote = (s: ChairSession, id: string, fn: (v: VoteRec) => VoteRec | null): ChairSession => {
  const v = s.votes.find((x) => x.id === id);
  if (!v || v.status !== "open") return s;
  const next = fn(v);
  return !next || next === v ? s : { ...s, votes: s.votes.map((x) => (x.id === id ? next : x)) };
};

const withVotes = (s: ChairSession, votes: VoteRec[]): ChairSession => {
  if (votes.length <= CHAIR_LIMITS.votes) return { ...s, votes };
  // старые закрытые голосования уходят первыми, открытые остаются
  const closed = votes.filter((v) => v.status === "closed");
  const drop = new Set(closed.slice(0, votes.length - CHAIR_LIMITS.votes).map((v) => v.id));
  return { ...s, votes: votes.filter((v) => !drop.has(v.id)) };
};

/** Подпись голосования по предмету. */
function subjectTitle(s: ChairSession, subject: VoteSubject, refId: string | null, title: string): string {
  if (subject === "resolution") {
    const r = s.resolutions.find((x) => x.id === refId);
    return r ? resLabel(r) : title;
  }
  if (subject === "amendment") {
    const a = s.amendments.find((x) => x.id === refId);
    return a ? amendLabel(s, a) : title;
  }
  return title;
}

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
      const p = a.patch ?? {};
      const o = s.settings;
      const bool = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);
      const settings: ChairSettings = {
        speechSec: p.speechSec !== undefined ? int(p.speechSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], o.speechSec) : o.speechSec,
        sound: bool(p.sound, o.sound),
        quorum: p.quorum === "third" || p.quorum === "half" ? p.quorum : o.quorum,
        base: p.base === "present" || p.base === "voting" ? p.base : o.base,
        screenLang: p.screenLang === "en" || p.screenLang === "ru" ? p.screenLang : o.screenLang,
        autoStart: bool(p.autoStart, o.autoStart),
        autoNext: bool(p.autoNext, o.autoNext),
        poiSec: p.poiSec !== undefined ? int(p.poiSec, 0, 300, o.poiSec) : o.poiSec,
        replySec: p.replySec !== undefined ? int(p.replySec, 10, 300, o.replySec) : o.replySec,
        signPct: p.signPct !== undefined ? int(p.signPct, 0, 100, o.signPct) : o.signPct,
        sponsorsMin: p.sponsorsMin !== undefined ? int(p.sponsorsMin, 1, 10, o.sponsorsMin) : o.sponsorsMin,
        sponsorsMax: p.sponsorsMax !== undefined ? int(p.sponsorsMax, 1, 10, o.sponsorsMax) : o.sponsorsMax,
        council: bool(p.council, o.council),
      };
      if (settings.sponsorsMax < settings.sponsorsMin) {
        if (p.sponsorsMin !== undefined) settings.sponsorsMax = settings.sponsorsMin;
        else settings.sponsorsMin = settings.sponsorsMax;
      }
      let out: ChairSession = { ...s, settings };
      // новое время выступления — сразу на свободном таймере GSL
      if (settings.speechSec !== o.speechSec && !s.gsl.floor && !clockRunning(s.gsl.clock)) out = { ...out, gsl: { ...out.gsl, clock: newClock(settings.speechSec * 1000) } };
      return out;
    }
    case "delAdd": {
      const have = new Set(s.delegations.map((d) => d.name.toLowerCase()));
      const add: Delegation[] = [];
      for (const it of a.items ?? []) {
        if (s.delegations.length + add.length >= CHAIR_LIMITS.delegations) break;
        if (!it || !isId(it.id) || s.delegations.some((d) => d.id === it.id) || add.some((d) => d.id === it.id)) continue;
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
      const notes = { ...s.notes };
      delete notes[a.id];
      const awards = { ...s.awards };
      delete awards[a.id];
      return {
        ...s,
        delegations: s.delegations.filter((d) => d.id !== a.id),
        gsl: dropQ(s.gsl),
        caucus: s.caucus ? { ...s.caucus, list: dropQ(s.caucus.list) } : null,
        reply: s.reply?.delegationId === a.id ? null : s.reply,
        resolutions: s.resolutions.map((r) =>
          r.sponsors.includes(a.id) || r.signatories.includes(a.id) ? { ...r, sponsors: r.sponsors.filter((x) => x !== a.id), signatories: r.signatories.filter((x) => x !== a.id) } : r),
        votes: s.votes.map((v) => {
          if (v.status !== "open" || !(a.id in v.votes)) return v;
          const votes = { ...v.votes };
          delete votes[a.id];
          return { ...v, votes };
        }),
        notes,
        awards,
        rollCall: s.rollCall ? dropFromRoll(s.rollCall, a.id) : null,
        flash: s.flash && (s.flash.delegationId === a.id || s.flash.target === a.id) ? null : s.flash,
      };
    }
    case "delObserver":
      return delegationById(s, a.id) ? { ...s, delegations: s.delegations.map((d) => (d.id === a.id ? { ...d, observer: a.observer === true } : d)) } : s;
    case "delEdit": {
      const d = delegationById(s, a.id);
      if (!d) return s;
      const name = a.name !== undefined ? cut(a.name, CHAIR_LIMITS.name) : d.name;
      if (!name || s.delegations.some((x) => x.id !== d.id && x.name.toLowerCase() === name.toLowerCase())) return s;
      const iso = a.iso === undefined ? d.iso : a.iso && ISO_RE.test(a.iso) ? a.iso : null;
      if (name === d.name && iso === d.iso) return s;
      return { ...s, delegations: s.delegations.map((x) => (x.id === d.id ? { ...x, name, iso } : x)) };
    }
    case "attend":
    case "rollMark": {
      if (!ATTENDANCES.includes(a.attendance) || !delegationById(s, a.id)) return s;
      let out = { ...s, delegations: s.delegations.map((d) => (d.id === a.id ? { ...d, attendance: a.attendance } : d)) };
      // «present and voting» не воздерживается: снятый голос «воздержался» надо отдать заново
      if (a.attendance === "voting") out = dropAbstain(out, a.id);
      // во время переклички по одной отметка засчитывается, а если отметили того, кого вызывали, — дальше
      if (out.rollCall) out = { ...out, rollCall: markRoll(out, out.rollCall, a.id) };
      return out;
    }
    case "attendAll": {
      if (!ATTENDANCES.includes(a.attendance)) return s;
      let out = { ...s, delegations: s.delegations.map((d) => ({ ...d, attendance: a.attendance })) };
      if (a.attendance === "voting") for (const d of out.delegations) out = dropAbstain(out, d.id);
      if (out.rollCall) {
        const order = rollCallOrder(out).map((d) => d.id);
        out = { ...out, rollCall: { ...out.rollCall, order, marked: order, cursor: order.length } };
      }
      return out;
    }
    case "rollStart": {
      if (!s.delegations.length) return s;
      const order = s.delegations.slice().sort(alphabetical).map((d) => d.id);
      return hideResult({ ...s, rollCall: { order, cursor: 0, marked: [], startedAt: at } });
    }
    case "rollGoto": {
      if (!s.rollCall || !Number.isInteger(a.index)) return s;
      const n = rollCallOrder(s).length;
      const cursor = clampN(a.index, 0, n);
      return cursor === s.rollCall.cursor ? s : { ...s, rollCall: { ...s.rollCall, order: rollCallOrder(s).map((d) => d.id), cursor } };
    }
    case "rollEnd": {
      if (!s.rollCall) return s;
      const out: ChairSession = { ...s, rollCall: null };
      return a.record ? reduce(out, { t: "rollDone", at }, at) : out;
    }
    case "screen": {
      const p = a.patch ?? {};
      const o = s.screen;
      const screen: ScreenState = {
        ...o,
        theme: p.theme === "dark" || p.theme === "light" ? p.theme : o.theme,
        scale: p.scale === "s" || p.scale === "m" || p.scale === "l" ? p.scale : o.scale,
        safe: typeof p.safe === "boolean" ? p.safe : o.safe,
        blackout: typeof p.blackout === "boolean" ? p.blackout : o.blackout,
        doc: p.doc === undefined ? o.doc : p.doc === null ? null : s.resolutions.some((r) => r.id === p.doc) ? p.doc : o.doc,
      };
      const same = (Object.keys(screen) as (keyof ScreenState)[]).every((k) => screen[k] === o[k]);
      return same ? s : { ...s, screen };
    }
    case "announce": {
      const text = cutText(a.text, CHAIR_LIMITS.announce);
      if (!text) return s.screen.announce ? { ...s, screen: { ...s.screen, announce: null } } : s;
      return { ...s, screen: { ...s.screen, announce: { text, full: a.full === true, at } } };
    }
    case "announceClear":
      return s.screen.announce ? { ...s, screen: { ...s.screen, announce: null } } : s;
    case "rollDone": {
      const q = quorumInfo(s);
      const obs = q.observersPresent ? `, наблюдателей: ${q.observersPresent}` : "";
      const text = `Присутствуют ${q.present} из ${q.members} (present and voting: ${q.presentVoting}${obs}). Кворум ${q.ok ? "есть" : "не набран"} (нужно ${q.need}). Простое большинство — ${q.simple}, 2/3 — ${q.twoThirds}.`;
      return logLine({ ...s, rollAt: at }, at, "roll", text);
    }
    case "queueAdd": {
      const list = getList(s, a.list);
      if (!list || !delegationById(s, a.delegationId) || list.queue.includes(a.delegationId) || list.queue.length >= CHAIR_LIMITS.queue) return s;
      const c = a.list === "caucus" ? s.caucus : null;
      // автор moderated caucus выступает последним: новые встают перед ним
      if (c && c.proposerPos === "last" && c.proposer && list.queue.at(-1) === c.proposer && a.delegationId !== c.proposer) {
        return setList(s, a.list, { ...list, queue: [...list.queue.slice(0, -1), a.delegationId, c.proposer] });
      }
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
    case "queueMoveTo": {
      const list = getList(s, a.list);
      const n = list?.queue.length ?? 0;
      if (!list || !Number.isInteger(a.from) || !Number.isInteger(a.to) || a.from < 0 || a.from >= n || a.to < 0 || a.to >= n || a.from === a.to) return s;
      const q = list.queue.slice();
      const [x] = q.splice(a.from, 1);
      q.splice(a.to, 0, x);
      return setList(s, a.list, { ...list, queue: q });
    }
    case "queueClear": {
      const list = getList(s, a.list);
      return list && list.queue.length ? setList(s, a.list, { ...list, queue: [] }) : s;
    }
    case "next": {
      if (!isId(a.speechId) || s.speeches.some((x) => x.id === a.speechId) || s.reply) return s;
      const list = getList(s, a.list);
      if (!list) return s;
      if (a.ifFloor !== undefined && (list.floor?.speechId ?? null) !== a.ifFloor) return s;
      if (!list.floor && !list.queue.length) return s;
      return takeNext(s, a.list, at, a.speechId);
    }
    case "floorEnd": {
      const list = getList(s, a.list);
      return list?.floor ? takeNext(s, a.list, at, null) : s;
    }
    case "yield": {
      const f = s.gsl.floor;
      if (!f || f.kind !== "speech" || s.mode !== "gsl" || s.reply) return s;
      const who = delName(s, f.delegationId);
      if (a.to === "chair") {
        const out = flashOf(takeNext(s, "gsl", at, null), "yieldChair", at, f.delegationId);
        return logLine(out, at, "session", `${who} уступает оставшееся время председателю.`, f.delegationId);
      }
      if (a.to === "questions") {
        const out = closeFloor(s, s.gsl, at);
        const max = int(a.max, 0, 20, 0);
        const gsl: SpeakersList = { ...s.gsl, floor: { ...newFloor(f.delegationId, "questions", null), poiMax: max }, clock: clockRest(s.gsl.clock, at), aux: null };
        return logLine(flashOf({ ...out, gsl }, "yieldQuestions", at, f.delegationId), at, "session", `${who} уступает время на вопросы (points of information)${max ? `, не больше ${max}` : ""}.`, f.delegationId);
      }
      const to = delegationById(s, a.delegationId);
      if (!to || to.id === f.delegationId || !isId(a.speechId) || s.speeches.some((x) => x.id === a.speechId)) return s;
      let out = closeFloor(s, s.gsl, at);
      const gsl: SpeakersList = { ...s.gsl, floor: newFloor(to.id, "yield", a.speechId, f.delegationId), clock: clockRest(s.gsl.clock, at), aux: null };
      out = addSpeech({ ...out, gsl }, { id: a.speechId, delegationId: to.id, at, kind: "yield", caucusId: null, topic: "" });
      return logLine(flashOf(out, "yieldDelegation", at, f.delegationId, to.id), at, "session", `${who} уступает время делегации ${to.name}.`, f.delegationId);
    }
    case "poiAsk": {
      if (!isId(a.id) || s.log.some((l) => l.id === a.id) || !poiAllowed(s)) return s;
      const { list, listName } = activeClocks(s);
      const f = list!.floor!;
      const asker = a.delegationId && delegationById(s, a.delegationId) && a.delegationId !== f.delegationId ? a.delegationId : null;
      if (a.delegationId && !asker) return s;
      const poiMs = s.settings.poiSec * 1000;
      const next: SpeakersList = {
        ...list!,
        floor: { ...f, pois: f.pois + 1, asking: true, asker },
        clock: clockPause(list!.clock, at),
        aux: poiMs > 0 ? clockStart(newClock(poiMs), at) : null,
      };
      let out = setList(s, listName!, next);
      if (listName === "caucus" && out.caucus) out = { ...out, caucus: { ...out.caucus, clock: clockPause(out.caucus.clock, at) } };
      return logLine(flashOf(out, "information", at, asker, f.delegationId), at, "information", `Вопрос к делегации ${delName(s, f.delegationId)}.`, asker, a.id, f.delegationId);
    }
    case "poiAnswer": {
      const { list, listName } = activeClocks(s);
      const f = list?.floor;
      if (!f?.asking || !listName) return s;
      let out = setList(s, listName, { ...list!, floor: { ...f, asking: false, asker: null }, clock: clockStart(list!.clock, at), aux: null });
      if (listName === "caucus" && out.caucus) out = { ...out, caucus: { ...out.caucus, clock: clockStart(out.caucus.clock, at) } };
      return out;
    }
    case "timer": {
      if (a.op === "start") {
        // Трибуна пуста, а очередь есть — «Старт» даёт слово первому в очереди, чтобы зал видел, кто говорит.
        const name: ListName | null = s.reply ? null : s.mode === "gsl" ? "gsl" : s.mode === "caucus" && s.caucus && !s.caucus.ended && s.caucus.kind === "mod" ? "caucus" : null;
        const list = name ? getList(s, name) : null;
        let from = s;
        if (name && list && !list.floor && list.queue.length && isId(a.speechId) && !s.speeches.some((x) => x.id === a.speechId)) {
          from = takeNext(s, name, at, a.speechId!);
        }
        // у moderated общий таймер идёт только вместе с выступлением
        return onActiveClock(from, (c) => clockStart(c, at), { total: (c) => clockStart(c, at) });
      }
      if (a.op === "pause") return onActiveClock(s, (c) => clockPause(c, at), { total: (c) => clockPause(c, at) });
      if (a.op === "reset") return onActiveClock(s, (c) => newClock(c.durationMs), { total: (c) => clockPause(c, at) });
      return s;
    }
    case "timerSet": {
      const ms = clampN(Math.round(a.ms) || 0, 1000, MAX_CLOCK_MS);
      if (!s.reply && s.mode === "caucus" && s.caucus && !s.caucus.ended && s.caucus.kind !== "mod") {
        const cap = s.caucus.kind === "consult" ? Math.min(ms, CONSULT_MAX_SEC * 1000) : ms;
        return { ...s, caucus: { ...s.caucus, totalMs: cap, clock: newClock(cap) } };
      }
      return onActiveClock(s, () => newClock(ms));
    }
    case "timerAdd": {
      const ms = clampN(Math.round(a.ms) || 0, -MAX_CLOCK_MS, MAX_CLOCK_MS);
      if (!ms) return s;
      if (!s.reply && s.mode === "caucus" && s.caucus && !s.caucus.ended && s.caucus.kind !== "mod") {
        const c = s.caucus;
        return { ...s, caucus: { ...c, totalMs: clampN(c.totalMs + ms, 0, MAX_CLOCK_MS), clock: clockAdd(c.clock, ms) } };
      }
      return onActiveClock(s, (c) => clockAdd(c, ms));
    }
    case "motionAdd": {
      if (!isId(a.id) || !MOTION_KINDS.includes(a.kind) || s.motions.some((m) => m.id === a.id)) return s;
      const f = MOTION_FIELDS[a.kind];
      const refId = f.ref && isId(a.refId) ? a.refId : null;
      const m: Motion = {
        id: a.id, kind: a.kind,
        proposer: a.proposer && delegationById(s, a.proposer) ? a.proposer : null,
        totalSec: f.total ? int(a.totalSec, 0, MAX_CLOCK_MS / 1000, 0) : 0,
        speakerSec: f.speaker ? int(a.speakerSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], 60) : 0,
        topic: f.topic ? cut(a.topic, CHAIR_LIMITS.text) : "",
        refId,
        proposerPos: f.proposerPos ? (a.proposerPos === "last" || a.proposerPos === "none" ? a.proposerPos : "first") : "none",
        at, status: "pending", yes: null, no: null, needed: null, decidedAt: null,
      };
      if (motionProblem(s, m.kind, m.totalSec, m.speakerSec, m.refId)) return s;
      return { ...s, motions: [...s.motions, m].slice(-CHAIR_LIMITS.motions) };
    }
    case "motionWithdraw":
    case "motionRule": {
      const m = s.motions.find((x) => x.id === a.id);
      if (!m || m.status !== "pending") return s;
      const status: MotionStatus = a.t === "motionRule" ? "ruled" : "withdrawn";
      let out: ChairSession = { ...s, floorMotion: s.floorMotion === m.id ? null : s.floorMotion, motions: s.motions.map((x) => (x.id === m.id ? { ...x, status, decidedAt: at } : x)) };
      if (status === "ruled") out = flashOf(out, "ruled", at, m.proposer);
      return logLine(out, at, "motion", `${motionText(s, m)} — ${status === "ruled" ? "признан не по порядку (dilatory / out of order)" : "отозван"}.`, m.proposer);
    }
    case "motionRemove":
      return s.motions.some((m) => m.id === a.id) ? { ...s, floorMotion: s.floorMotion === a.id ? null : s.floorMotion, motions: s.motions.filter((m) => m.id !== a.id) } : s;
    case "motionFloor": {
      if (a.id === null) return s.floorMotion ? { ...s, floorMotion: null } : s;
      const first = motionOrder(s.motions)[0];
      return first && first.id === a.id && s.floorMotion !== a.id ? hideResult({ ...s, floorMotion: a.id }) : s;
    }
    case "motionVote": {
      const m = s.motions.find((x) => x.id === a.id);
      // голосуются строго по порядку рассмотрения
      if (!m || m.status !== "pending" || motionOrder(s.motions)[0]?.id !== m.id) return s;
      const yes = int(a.yes, 0, 999, 0);
      const no = int(a.no, 0, 999, 0);
      const t = motionTally(s, m.kind, yes, no);
      const decided: Motion = { ...m, status: t.passed ? "passed" : "failed", yes, no, needed: t.needed, decidedAt: at };
      const voteId = isId(a.voteId) && !s.votes.some((v) => v.id === a.voteId) ? a.voteId : `vm${m.id}`.slice(0, 40);
      const rec: VoteRec = {
        id: voteId, subject: "motion", refId: m.id, title: motionText(s, m), type: "procedural", mode: "count", majority: MOTION_MAJORITY[m.kind],
        order: [], votes: {}, passed: [], counts: { yes, no, abstain: 0 }, veto: false, status: "closed", result: t, at, decidedAt: at,
      };
      let out: ChairSession = {
        ...s,
        floorMotion: null,
        // принятый моушен снимает остальные, ждущие голосования
        motions: s.motions.map((x) => (x.id === m.id ? decided : t.passed && x.status === "pending" ? { ...x, status: "dropped" as const, decidedAt: at } : x)),
        result: { kind: "motion", refId: m.id, title: MOTION_LABEL[m.kind] + (m.topic ? `: ${m.topic}` : ""), yes, no, abstain: null, needed: t.needed, passed: t.passed, veto: false, at, shown: true },
      };
      out = s.votes.some((v) => v.id === voteId) ? out : withVotes(out, [...out.votes, rec]);
      out = logLine(out, at, "motion", `${motionText(s, m)} — ${t.passed ? "принят" : "отклонён"} (за ${yes}, против ${no}; нужно ${t.needed}, ${s.settings.council ? "9 голосов СБ" : MAJORITY_LABEL[MOTION_MAJORITY[m.kind]]}).`, m.proposer);
      if (t.passed) out = applyMotion(out, decided, at, isId(a.caucusId) ? a.caucusId : `c${m.id}`.slice(0, 40));
      else if (!out.motions.some((x) => x.status === "pending")) {
        out = logLine(out, at, "session", "Моушенов на рассмотрении нет — продолжается General Speakers' List.");
        if (out.mode === "caucus" && (!out.caucus || out.caucus.ended)) out = { ...out, mode: "gsl" };
      }
      return out;
    }
    case "caucusEnd":
      return s.caucus && !s.caucus.ended ? endCaucus(s, at, "завершён") : s;
    case "caucusExtend": {
      const sec = int(a.sec, 0, MAX_CLOCK_MS / 1000, 0);
      if (!s.caucus || sec <= 0 || s.mode === "adjourned") return s;
      const c = s.caucus;
      const out = extendCaucus(s, sec * 1000, at);
      return logLine(out, at, "session", `${CAUCUS_NAME[c.kind]}${c.topic ? ` «${c.topic}»` : ""} продлён на ${durText(sec)} решением председателя.`);
    }
    case "mode": {
      if (!MODES.includes(a.mode) || a.mode === s.mode) return s;
      if (a.mode === "caucus") {
        // вернуться к прерванному кокусу можно только продлением; здесь — только если он не закончен
        return s.caucus && !s.caucus.ended ? { ...s, mode: "caucus" } : s;
      }
      let out = s.mode === "caucus" && s.caucus && !s.caucus.ended ? endCaucus(s, at, "завершён") : s;
      if (a.mode !== "gsl") out = endReply(out, at);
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
    case "reply": {
      const d = delegationById(s, a.delegationId);
      const against = a.against && delegationById(s, a.against) ? a.against : null;
      if (!d || !isId(a.id) || s.speeches.some((x) => x.id === a.id) || s.log.some((l) => l.id === a.id) || against === d.id) return s;
      const to = against ? ` на выступление делегации ${delName(s, against)}` : "";
      if (!a.grant) return logLine(flashOf(s, "replyDenied", at, d.id, against), at, "reply", `Отклонено председателем${to}.`, d.id, a.id, against);
      if (s.reply) return s;
      if (replyOutOfOrder(s, against)) return logLine(flashOf(s, "replyOut", at, d.id, against), at, "reply", `Не по порядку: ответ на right of reply не допускается${to}.`, d.id, a.id, against);
      const sec = int(a.sec, 10, 300, s.settings.replySec);
      let out = pauseLists(s, at);
      const clock = s.settings.autoStart ? clockStart(newClock(sec * 1000), at) : newClock(sec * 1000);
      out = { ...out, reply: { speechId: a.id, delegationId: d.id, against, clock } };
      out = addSpeech(out, { id: a.id, delegationId: d.id, at, kind: "reply", caucusId: null, topic: "" });
      return hideResult(logLine(out, at, "reply", `Предоставлено, ${durText(sec)}${to}.`, d.id, undefined, against));
    }
    case "replyEnd":
      return s.reply ? endReply(s, at) : s;
    case "resAdd": {
      if (!isId(a.id) || s.resolutions.some((r) => r.id === a.id) || s.resolutions.length >= CHAIR_LIMITS.resolutions) return s;
      const stage = a.stage === "wp" ? "wp" : "draft";
      const ids = new Set(s.delegations.map((d) => d.id));
      const sponsors = Array.isArray(a.sponsors) ? uniq(a.sponsors.filter((x) => ids.has(x))) : [];
      const signatories = Array.isArray(a.signatories) ? uniq(a.signatories.filter((x) => ids.has(x) && !sponsors.includes(x))) : [];
      const note = cut(a.note ?? (typeof a.sponsors === "string" ? a.sponsors : ""), CHAIR_LIMITS.text);
      const code = cut(a.code, CHAIR_LIMITS.code) || nextCode(s, stage);
      const r = newResolution(a.id, code, a.title ?? "", stage, at, { sponsors, signatories, note });
      return logLine({ ...s, resolutions: [...s.resolutions, r] }, at, "doc", `${stage === "wp" ? "Рабочий документ" : "Проект резолюции"} ${resLabel(r)} зарегистрирован.`);
    }
    case "resEdit":
      return mapRes(s, a.id, (r) => {
        const code = a.code !== undefined ? cut(a.code, CHAIR_LIMITS.code) || r.code : r.code;
        const title = a.title !== undefined ? cut(a.title, CHAIR_LIMITS.name * 2) : r.title;
        const note = a.note !== undefined ? cut(a.note, CHAIR_LIMITS.text) : r.note;
        return code === r.code && title === r.title && note === r.note ? r : { ...r, code, title, note };
      });
    case "resSign": {
      if (!delegationById(s, a.delegationId)) return s;
      return mapRes(s, a.id, (r) => {
        const id = a.delegationId;
        const sponsors = r.sponsors.filter((x) => x !== id);
        const signatories = r.signatories.filter((x) => x !== id);
        if (a.role === "sponsor") sponsors.push(id);
        else if (a.role === "signatory") signatories.push(id);
        else if (a.role !== null) return r;
        return { ...r, sponsors, signatories };
      });
    }
    case "resStage": {
      const r = s.resolutions.find((x) => x.id === a.id);
      if (!r || r.stage === a.stage) return s;
      if (a.stage === "draft") {
        if (r.stage !== "wp" && r.stage !== "introduced") return s;
        if (r.stage === "wp" && !resolutionCheck(s, r).ok && !a.force) return s;
        // рабочий документ получает номер проекта, если номер был рабочим
        const code = r.stage === "wp" && /^WP\s*\d+$/i.test(r.code) ? nextCode(s, "draft") : r.code;
        const out = { ...s, resolutions: s.resolutions.map((x) => (x.id === r.id ? { ...x, stage: "draft" as const, code } : x)) };
        return r.stage === "wp" ? logLine(out, at, "doc", `${resLabel(r)} принят как проект резолюции ${code}.`) : out;
      }
      if (a.stage === "introduced") {
        if (r.stage !== "draft" && !(a.force && r.stage === "wp")) return s;
        return logLine({ ...s, resolutions: s.resolutions.map((x) => (x.id === r.id ? { ...x, stage: "introduced" } : x)), screen: { ...s.screen, doc: r.id } }, at, "doc", `${resLabel(r)} внесён на обсуждение.`);
      }
      if (a.stage === "wp") return r.stage === "draft" ? { ...s, resolutions: s.resolutions.map((x) => (x.id === r.id ? { ...x, stage: "wp" } : x)) } : s;
      return s;
    }
    case "resRemove": {
      const r = s.resolutions.find((x) => x.id === a.id);
      if (!r) return s;
      const amendIds = new Set(s.amendments.filter((x) => x.resId === r.id).map((x) => x.id));
      const dropVote = (v: VoteRec) => v.status === "open" && ((v.subject === "resolution" && v.refId === r.id) || (v.subject === "amendment" && v.refId && amendIds.has(v.refId)));
      const open = s.votes.filter(dropVote).map((v) => v.id);
      return {
        ...s,
        resolutions: s.resolutions.filter((x) => x.id !== r.id),
        amendments: s.amendments.filter((x) => x.resId !== r.id),
        votes: s.votes.filter((v) => !dropVote(v)),
        activeVote: s.activeVote && open.includes(s.activeVote) ? null : s.activeVote,
        screen: s.screen.doc === r.id ? { ...s.screen, doc: null } : s.screen,
      };
    }
    case "amendAdd": {
      const r = s.resolutions.find((x) => x.id === a.resId);
      const text = cutText(a.text, CHAIR_LIMITS.amendText);
      if (!isId(a.id) || !r || (r.stage !== "draft" && r.stage !== "introduced") || !text || s.amendments.some((x) => x.id === a.id) || s.amendments.length >= CHAIR_LIMITS.amendments) return s;
      const n = s.amendments.filter((x) => x.resId === r.id).reduce((m, x) => Math.max(m, Number(x.code.replace(/\D/g, "")) || 0), 0) + 1;
      const proposer = a.proposer && delegationById(s, a.proposer) ? a.proposer : null;
      const am: Amendment = { id: a.id, resId: r.id, code: `A${n}`, text, proposer, friendly: a.friendly === true, stage: a.friendly ? "accepted" : "pending", at, voteId: null, decidedAt: a.friendly ? at : null };
      const out = { ...s, amendments: [...s.amendments, am] };
      return logLine(out, at, "doc", a.friendly
        ? `Дружественная поправка ${am.code} к ${resLabel(r)}: все авторы согласны — принята без голосования.`
        : `Недружественная поправка ${am.code} к ${resLabel(r)} — нужен моушен, обсуждение и голосование.`, proposer);
    }
    case "amendStage": {
      const am = s.amendments.find((x) => x.id === a.id);
      if (!am) return s;
      const ok = (a.stage === "debate" && am.stage === "pending") || (a.stage === "withdrawn" && (am.stage === "pending" || am.stage === "debate")) || (a.stage === "pending" && am.stage === "withdrawn");
      if (!ok) return s;
      return { ...s, amendments: s.amendments.map((x) => (x.id === am.id ? { ...x, stage: a.stage, decidedAt: a.stage === "withdrawn" ? at : null } : x)) };
    }
    case "amendRemove": {
      const am = s.amendments.find((x) => x.id === a.id);
      if (!am || am.stage === "voting") return s;
      return { ...s, amendments: s.amendments.filter((x) => x.id !== am.id) };
    }
    case "voteOpen": {
      if (!isId(a.id) || s.votes.some((v) => v.id === a.id) || s.votes.some((v) => v.status === "open")) return s;
      const subject: VoteSubject = a.subject === "resolution" || a.subject === "amendment" || a.subject === "other" ? a.subject : "other";
      let out = s;
      let refId: string | null = null;
      let type: VoteType = a.type === "procedural" ? "procedural" : "substantive";
      if (subject === "resolution") {
        const r = s.resolutions.find((x) => x.id === a.refId);
        if (!r || (r.stage !== "draft" && r.stage !== "introduced")) return s;
        // сначала голосуют поправки
        if (s.amendments.some((x) => x.resId === r.id && x.stage === "voting")) return s;
        refId = r.id;
        type = "substantive";
        out = { ...out, resolutions: out.resolutions.map((x) => (x.id === r.id ? { ...x, stage: "voting", voteId: a.id } : x)) };
      } else if (subject === "amendment") {
        const am = s.amendments.find((x) => x.id === a.refId);
        if (!am || (am.stage !== "pending" && am.stage !== "debate")) return s;
        refId = am.id;
        type = "substantive";
        out = { ...out, amendments: out.amendments.map((x) => (x.id === am.id ? { ...x, stage: "voting", voteId: a.id } : x)) };
      }
      const title = subjectTitle(s, subject, refId, cut(a.title, CHAIR_LIMITS.name * 2) || "Vote");
      const mode = a.mode === "roll" || a.mode === "count" ? a.mode : subject === "resolution" ? "roll" : "count";
      const rec: VoteRec = {
        id: a.id, subject, refId, title, type, mode, majority: a.majority === "twoThirds" ? "twoThirds" : "simple",
        order: votersFor(s, type).sort(alphabetical).map((d) => d.id), votes: {}, passed: [], counts: { yes: 0, no: 0, abstain: 0 }, veto: false,
        status: "open", result: null, at, decidedAt: null,
      };
      out = hideResult({ ...withVotes(out, [...out.votes, rec]), activeVote: a.id, floorMotion: null });
      return logLine(out, at, "vote", `Начато голосование: ${title} (${type === "procedural" ? "процедурное" : "по существу"}, ${mode === "roll" ? "поимённо" : "подсчёт"}).`);
    }
    case "voteMode":
      return a.mode === "roll" || a.mode === "count" ? mapVote(s, a.id, (v) => (v.mode === a.mode ? v : { ...v, mode: a.mode })) : s;
    case "voteMajority":
      return a.majority === "simple" || a.majority === "twoThirds" ? mapVote(s, a.id, (v) => (v.majority === a.majority ? v : { ...v, majority: a.majority })) : s;
    case "voteCast": {
      const d = delegationById(s, a.delegationId);
      if (!d) return s;
      return mapVote(s, a.id, (v) => {
        const votes = { ...v.votes };
        let passed = v.passed;
        if (a.vote === null) {
          if (!(d.id in votes)) return null;
          if (votes[d.id] === "pass") passed = passed.filter((x) => x !== d.id);
          delete votes[d.id];
          return { ...v, votes, passed };
        }
        if (!["yes", "no", "abstain", "pass"].includes(a.vote)) return null;
        if (!votersFor(s, v.type).some((x) => x.id === d.id)) return null;
        // второй круг: все, кроме сказавших «pass», уже проголосовали
        const round: 1 | 2 = rollState(s, v).round === 2 ? 2 : 1;
        if (a.vote === "pass" && v.mode !== "roll") return null;
        if (!canVote(d, a.vote, { type: v.type, round, passedBefore: passed.includes(d.id) })) return null;
        if (votes[d.id] === a.vote) return null;
        votes[d.id] = a.vote;
        if (a.vote === "pass" && !passed.includes(d.id)) passed = [...passed, d.id];
        return { ...v, votes, passed };
      });
    }
    case "voteCounts":
      return mapVote(s, a.id, (v) => {
        const counts = { yes: int(a.yes, 0, 999, 0), no: int(a.no, 0, 999, 0), abstain: v.type === "procedural" ? 0 : int(a.abstain, 0, 999, 0) };
        return counts.yes === v.counts.yes && counts.no === v.counts.no && counts.abstain === v.counts.abstain ? v : { ...v, counts };
      });
    case "voteVeto":
      return mapVote(s, a.id, (v) => (v.veto === (a.veto === true) ? v : { ...v, veto: a.veto === true }));
    case "voteClose": {
      const v = s.votes.find((x) => x.id === a.id);
      if (!v || v.status !== "open") return s;
      const t = voteTally(s, v);
      const closed: VoteRec = { ...v, status: "closed", result: t, decidedAt: at };
      let out: ChairSession = {
        ...s,
        votes: s.votes.map((x) => (x.id === v.id ? closed : x)),
        activeVote: s.activeVote === v.id ? null : s.activeVote,
        result: { kind: "vote", refId: v.id, title: v.title, yes: t.yes, no: t.no, abstain: v.type === "procedural" ? null : t.abstain, needed: t.needed, passed: t.passed, veto: t.veto, at, shown: true },
      };
      const stage = t.passed ? "passed" : "failed";
      if (v.subject === "resolution") {
        out = { ...out, resolutions: out.resolutions.map((r) => (r.id === v.refId ? { ...r, stage, decidedAt: at, voteId: v.id } : r)) };
        if (out.screen.doc === v.refId) out = { ...out, screen: { ...out.screen, doc: null } };
      }
      if (v.subject === "amendment") out = { ...out, amendments: out.amendments.map((x) => (x.id === v.refId ? { ...x, stage, decidedAt: at, voteId: v.id } : x)) };
      const base = s.settings.council ? "правила Совета Безопасности" : v.type === "procedural" ? "от присутствующих" : s.settings.base === "voting" ? "от голосовавших за и против" : "от присутствующих";
      const vetoText = t.veto ? `; вето: ${vetoedBy(s, v).map((id) => delName(s, id)).join(", ") || "постоянный член СБ"}` : "";
      return logLine(out, at, "vote", `${v.title} — ${t.passed ? "принят" : "не принят"}: за ${t.yes}, против ${t.no}${v.type === "substantive" ? `, воздержались ${t.abstain}` : ""}; нужно ${t.needed} (${s.settings.council ? "" : `${MAJORITY_LABEL[v.majority]} `}${base})${vetoText}.`);
    }
    case "voteCancel": {
      const v = s.votes.find((x) => x.id === a.id);
      if (!v || v.status !== "open") return s;
      return {
        ...s,
        votes: s.votes.filter((x) => x.id !== v.id),
        activeVote: s.activeVote === v.id ? null : s.activeVote,
        resolutions: v.subject === "resolution" ? s.resolutions.map((r) => (r.id === v.refId ? { ...r, stage: "introduced", voteId: null } : r)) : s.resolutions,
        amendments: v.subject === "amendment" ? s.amendments.map((x) => (x.id === v.refId ? { ...x, stage: "debate", voteId: null } : x)) : s.amendments,
      };
    }
    case "voteReopen": {
      const v = s.votes.find((x) => x.id === a.id);
      if (!v || v.status !== "closed" || v.subject === "motion" || s.votes.some((x) => x.status === "open")) return s;
      return {
        ...s,
        votes: s.votes.map((x) => (x.id === v.id ? { ...x, status: "open", result: null, decidedAt: null } : x)),
        activeVote: v.id,
        result: s.result?.refId === v.id ? null : s.result,
        resolutions: v.subject === "resolution" ? s.resolutions.map((r) => (r.id === v.refId ? { ...r, stage: "voting", decidedAt: null } : r)) : s.resolutions,
        amendments: v.subject === "amendment" ? s.amendments.map((x) => (x.id === v.refId ? { ...x, stage: "voting", decidedAt: null } : x)) : s.amendments,
      };
    }
    case "log": {
      if (!isId(a.id) || !LOG_KINDS.includes(a.kind) || s.log.some((l) => l.id === a.id)) return s;
      // POI — только вопросом оратору (poiAsk), right of reply — своим действием
      if (!MANUAL_LOG_KINDS.includes(a.kind)) return s;
      if (!cut(a.text, CHAIR_LIMITS.text) && !a.delegationId && a.kind === "note") return s;
      const who = a.delegationId && delegationById(s, a.delegationId) ? a.delegationId : null;
      const out = a.kind === "order" || a.kind === "privilege" || a.kind === "inquiry" ? flashOf(s, a.kind, at, who) : s;
      return logLine(out, at, a.kind, a.text ?? "", who, a.id);
    }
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
    case "note": {
      if (!delegationById(s, a.delegationId)) return s;
      const text = cutText(a.text, CHAIR_LIMITS.note);
      if ((s.notes[a.delegationId] ?? "") === text) return s;
      const notes = { ...s.notes };
      if (text) notes[a.delegationId] = text;
      else delete notes[a.delegationId];
      return { ...s, notes };
    }
    case "award": {
      if (!delegationById(s, a.delegationId) || (a.award !== null && !AWARDS.includes(a.award))) return s;
      if ((s.awards[a.delegationId] ?? null) === a.award) return s;
      const awards = { ...s.awards };
      if (a.award) awards[a.delegationId] = a.award;
      else delete awards[a.delegationId];
      return { ...s, awards };
    }
    case "result":
      return s.result && s.result.shown !== a.shown ? { ...s, result: { ...s.result, shown: a.shown } } : s;
  }
  return s;
}

// ── Перекличка по одной ────────────────────────────────────────────────────

/** Порядок переклички: закреплённый при начале + добавленные позже делегации в конце (по алфавиту). */
export function rollCallOrder(s: ChairSession): Delegation[] {
  const rc = s.rollCall;
  if (!rc) return [];
  const fixed = rc.order.map((id) => delegationById(s, id)).filter((d): d is Delegation => Boolean(d));
  const inFixed = new Set(fixed.map((d) => d.id));
  return [...fixed, ...s.delegations.filter((d) => !inFixed.has(d.id)).sort(alphabetical)];
}

/** Отметить делегацию в перекличке; если это та, кого вызывали, — курсор к следующей неотмеченной. */
function markRoll(s: ChairSession, rc: RollCall, id: string): RollCall {
  const order = rollCallOrder(s).map((d) => d.id);
  const marked = rc.marked.includes(id) ? rc.marked : [...rc.marked, id];
  const idx = order.indexOf(id);
  if (idx < 0 || idx !== rc.cursor) return { ...rc, order, marked };
  const done = new Set(marked);
  let cursor = order.findIndex((x, i) => i > idx && !done.has(x));
  // дошли до конца — вернуться к пропущенным
  if (cursor < 0) cursor = order.findIndex((x) => !done.has(x));
  return { ...rc, order, marked, cursor: cursor < 0 ? order.length : cursor };
}

function dropFromRoll(rc: RollCall, id: string): RollCall {
  const idx = rc.order.indexOf(id);
  if (idx < 0) return { ...rc, marked: rc.marked.filter((x) => x !== id) };
  return { ...rc, order: rc.order.filter((x) => x !== id), marked: rc.marked.filter((x) => x !== id), cursor: idx < rc.cursor ? rc.cursor - 1 : rc.cursor };
}

export type RollTileStatus = Attendance | "pending";
export interface RollCallView {
  total: number;
  /** Сколько отметили. */
  done: number;
  /** Номер вызываемой, с 1 (0 — все отмечены). */
  index: number;
  current: Delegation | null;
  next: Delegation[];
  tiles: { d: Delegation; status: RollTileStatus }[];
  finished: boolean;
}

/** Что показать о перекличке: кого вызывают, кто следующий, у всех — статус («ещё не вызывали» / Present / P&V / Absent). */
export function rollCallView(s: ChairSession, nextCount = 3): RollCallView | null {
  const rc = s.rollCall;
  if (!rc) return null;
  const order = rollCallOrder(s);
  const marked = new Set(rc.marked);
  const current = rc.cursor < order.length ? order[rc.cursor] : null;
  const next: Delegation[] = [];
  for (let i = rc.cursor + 1; i < order.length && next.length < nextCount; i++) if (!marked.has(order[i].id)) next.push(order[i]);
  return {
    total: order.length,
    done: order.filter((d) => marked.has(d.id)).length,
    index: current ? rc.cursor + 1 : 0,
    current,
    next,
    tiles: order.map((d) => ({ d, status: marked.has(d.id) ? d.attendance : "pending" })),
    finished: !current,
  };
}

// ── Экран зала ─────────────────────────────────────────────────────────────

/** Когда закончится идущий таймер (момент по часам сервера); стоит — null. */
export const clockEndsAt = (c: Clock | null | undefined, now: number) => (c && c.startedAt != null ? now + Math.max(0, clockRaw(c, now)) : null);

/** Вспышка ещё видна на экране. */
export const flashVisible = (s: ChairSession, now: number) => Boolean(s.flash && now >= s.flash.at - 2000 && now - s.flash.at < FLASH_MS);

/** Моушены для экрана: решённые в этом круге (по порядку решения) и ждущие — по порядку рассмотрения. */
export function motionBatch(s: ChairSession): { decided: Motion[]; pending: Motion[] } {
  const pending = motionOrder(s.motions);
  if (!pending.length) return { decided: [], pending };
  const since = Math.min(...pending.map((m) => m.at)) - 5 * 60_000;
  const decided = s.motions
    .filter((m) => m.status !== "pending" && m.status !== "dropped" && m.decidedAt != null && m.decidedAt >= since)
    .sort((a, b) => (a.decidedAt ?? 0) - (b.decidedAt ?? 0));
  return { decided, pending };
}

export type StageKind = "blackout" | "announcement" | "roll" | "vote" | "motions" | "reply" | "speech" | "caucus" | "suspended" | "adjourned" | "voting" | "welcome";
export interface DisplayStage {
  kind: StageKind;
  /** Для «speech»: чей список. */
  list: ListName | null;
  /** Объявление полосой внизу (во весь экран — kind «announcement»). */
  banner: Announcement | null;
  /** Короткое событие поверх (point, уступка…). */
  flash: Flash | null;
  /** Итог голосования поверх. */
  result: ShownResult | null;
  /** Проект резолюции на обсуждении. */
  doc: Resolution | null;
}

/**
 * Что показывает экран зала. Порядок важности: затемнение, объявление во весь экран, перекличка, голосование,
 * моушен на голосовании, right of reply, закрытие, перерыв, кокус, voting procedure, GSL (кто-то говорит или
 * ждут моушены), иначе — заставка с комитетом и повесткой.
 */
export function displayStage(s: ChairSession, now: number): DisplayStage {
  const doc = s.screen.doc ? s.resolutions.find((r) => r.id === s.screen.doc && r.stage !== "passed" && r.stage !== "failed") ?? null : null;
  const base: DisplayStage = {
    kind: "welcome",
    list: null,
    banner: s.screen.announce && !s.screen.announce.full ? s.screen.announce : null,
    flash: flashVisible(s, now) ? s.flash : null,
    result: s.result?.shown ? s.result : null,
    doc,
  };
  const at = (kind: StageKind, list: ListName | null = null): DisplayStage => ({ ...base, kind, list });
  if (s.screen.blackout) return { ...base, kind: "blackout", banner: null, flash: null, result: null };
  if (s.screen.announce?.full) return { ...base, kind: "announcement", banner: null, flash: null, result: null };
  if (s.rollCall) return at("roll");
  if (activeVoteOf(s)) return at("vote");
  if (s.floorMotion && s.motions.some((m) => m.id === s.floorMotion && m.status === "pending")) return at("motions");
  if (s.reply) return at("reply");
  if (s.mode === "adjourned") return at("adjourned");
  if (s.mode === "suspended") return at("suspended");
  if (s.mode === "caucus" && s.caucus && !s.caucus.ended) return s.caucus.kind === "mod" ? at("speech", "caucus") : at("caucus");
  if (s.mode === "voting") return at("voting");
  if (s.gsl.floor) return at("speech", "gsl");
  if (s.motions.some((m) => m.status === "pending")) return at("motions");
  if (s.gsl.queue.length) return at("speech", "gsl");
  return at("welcome");
}

/** Сетка делегаций на экране: столбцов и строк так, чтобы читалось с последнего ряда (большие комитеты — страницами). */
export function gridLayout(n: number): { cols: number; rows: number } {
  if (n <= 8) return { cols: 2, rows: Math.ceil(n / 2) };
  if (n <= 15) return { cols: 3, rows: Math.ceil(n / 3) };
  if (n <= 24) return { cols: 4, rows: Math.ceil(n / 4) };
  if (n <= 40) return { cols: 5, rows: Math.ceil(n / 5) };
  if (n <= 60) return { cols: 6, rows: Math.ceil(n / 6) };
  return { cols: 6, rows: 12 };
}

/** Окно сетки вокруг текущей делегации: строка с ней — третьей сверху (если не в начале или конце). */
export function gridWindow(total: number, focus: number, cols: number, rows: number): { start: number; end: number } {
  if (total <= cols * rows) return { start: 0, end: total };
  const totalRows = Math.ceil(total / cols);
  const row = Math.floor(clampN(focus, 0, total - 1) / cols);
  const startRow = clampN(row - 2, 0, totalRows - rows);
  const start = startRow * cols;
  return { start, end: Math.min(total, start + cols * rows) };
}

function dropAbstain(s: ChairSession, id: string): ChairSession {
  if (!s.votes.some((v) => v.status === "open" && v.votes[id] === "abstain")) return s;
  return {
    ...s,
    votes: s.votes.map((v) => {
      if (v.status !== "open" || v.votes[id] !== "abstain") return v;
      const votes = { ...v.votes };
      delete votes[id];
      return { ...v, votes };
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
  /** Вопросы (POI), которые задала делегация. */
  pois: number;
  /** Вопросы, на которые делегация отвечала. */
  poisAnswered: number;
  /** Points of order / personal privilege / parliamentary inquiry. */
  points: number;
  /** Right of reply: предоставлено. */
  replies: number;
  motions: number;
  motionsPassed: number;
  amendments: number;
  sponsored: number;
  signed: number;
  award: Award | null;
}

/**
 * Статистика для наград. Порядок — подсказка для Best Delegate: средняя оценка чеира, потом число выступлений,
 * потом время и принятые моушены. Решает чеир.
 */
export function delegationStats(s: ChairSession): DelegationStats[] {
  const rows = new Map<string, DelegationStats>(
    s.delegations.map((d) => [d.id, {
      id: d.id, name: d.name, iso: d.iso, observer: d.observer, speeches: 0, ms: 0, scored: 0, avg: null, pois: 0, poisAnswered: 0, points: 0, replies: 0,
      motions: 0, motionsPassed: 0, amendments: 0, sponsored: 0, signed: 0, award: s.awards[d.id] ?? null,
    }]),
  );
  const sums = new Map<string, number>();
  for (const x of s.speeches) {
    const r = rows.get(x.delegationId);
    if (!r) continue;
    if (x.kind === "reply") r.replies++;
    else r.speeches++;
    r.ms += x.ms;
    if (x.score != null) {
      r.scored++;
      sums.set(x.delegationId, (sums.get(x.delegationId) ?? 0) + x.score);
    }
  }
  for (const l of s.log) {
    if (l.kind === "information") {
      const asker = l.delegationId ? rows.get(l.delegationId) : null;
      if (asker) asker.pois++;
      const to = l.target ? rows.get(l.target) : null;
      if (to) to.poisAnswered++;
      continue;
    }
    const r = l.delegationId ? rows.get(l.delegationId) : null;
    if (r && (l.kind === "order" || l.kind === "privilege" || l.kind === "inquiry")) r.points++;
  }
  for (const m of s.motions) {
    const r = m.proposer ? rows.get(m.proposer) : null;
    if (!r) continue;
    r.motions++;
    if (m.status === "passed") r.motionsPassed++;
  }
  for (const a of s.amendments) {
    const r = a.proposer ? rows.get(a.proposer) : null;
    if (r) r.amendments++;
  }
  for (const res of s.resolutions) {
    for (const id of res.sponsors) {
      const r = rows.get(id);
      if (r) r.sponsored++;
    }
    for (const id of res.signatories) {
      const r = rows.get(id);
      if (r) r.signed++;
    }
  }
  for (const r of rows.values()) if (r.scored) r.avg = Math.round(((sums.get(r.id) ?? 0) / r.scored) * 10) / 10;
  return [...rows.values()].sort(
    (a, b) => (b.avg ?? 0) - (a.avg ?? 0) || b.speeches - a.speeches || b.ms - a.ms || b.motionsPassed - a.motionsPassed || a.name.localeCompare(b.name),
  );
}

export type StatsSortKey = "rank" | "name" | "speeches" | "ms" | "avg" | "pois" | "points" | "motions" | "amendments" | "sponsored";
/** Сортировка таблицы статистики по столбцу (rank — порядок подсказки для наград). */
export function sortStats(rows: DelegationStats[], key: StatsSortKey, dir: 1 | -1 = -1): DelegationStats[] {
  if (key === "rank") return dir === -1 ? rows.slice() : rows.slice().reverse();
  const val = (r: DelegationStats): number | string => {
    switch (key) {
      case "name": return r.name;
      case "avg": return r.avg ?? -1;
      case "motions": return r.motions * 1000 + r.motionsPassed;
      case "sponsored": return r.sponsored * 1000 + r.signed;
      case "points": return r.points + r.replies;
      default: return r[key];
    }
  };
  return rows.slice().sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const asc = typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y;
    return (dir === 1 ? asc : -asc) || a.name.localeCompare(b.name);
  });
}

// ── Экспорт ────────────────────────────────────────────────────────────────

const csvCell = (v: string | number | null) => {
  const t = v == null ? "" : String(v);
  return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** Статистика делегаций в CSV (с BOM — Excel откроет кириллицу). Заметки чеира — последним столбцом. */
export function statsCsv(s: ChairSession): string {
  const head = [
    "Place", "Delegation", "ISO", "Observer", "Attendance", "Speeches", "Speaking time (s)", "Average score", "Scored speeches",
    "POIs asked", "POIs answered", "Points", "Rights of reply", "Motions", "Motions passed", "Amendments", "Sponsored", "Signed", "Award", "Chair notes",
  ];
  const att = new Map(s.delegations.map((d) => [d.id, ATTENDANCE_LABEL[d.attendance]]));
  const lines = delegationStats(s).map((r, i) =>
    [
      i + 1, r.name, r.iso ?? "", r.observer ? "yes" : "", att.get(r.id) ?? "", r.speeches, Math.round(r.ms / 1000), r.avg ?? "", r.scored,
      r.pois, r.poisAnswered, r.points, r.replies, r.motions, r.motionsPassed, r.amendments, r.sponsored, r.signed, r.award ? AWARD_LABEL[r.award] : "", s.notes[r.id] ?? "",
    ].map(csvCell).join(","),
  );
  return "\uFEFF" + [head.join(","), ...lines].join("\r\n") + "\r\n";
}

const voteLine = (v: VoteRec) => {
  const t = v.result;
  if (!t) return "не голосовался";
  return `${t.passed ? "принят" : "не принят"} — за ${t.yes}, против ${t.no}${v.type === "substantive" ? `, воздержались ${t.abstain}` : ""}${t.veto ? ", вето" : ""}`;
};

/** Итоги заседания текстом — для копирования в чат секретариата или отчёт. */
export function summaryText(s: ChairSession, fmt: { time: (ms: number) => string; date: (ms: number) => string }): string {
  const q = quorumInfo(s);
  const lines: string[] = [];
  lines.push(`${s.committee}${s.conference ? ` — ${s.conference}` : ""}`);
  if (s.agenda) lines.push(`Повестка: ${s.agenda}`);
  lines.push(`Дата: ${fmt.date(s.createdAt)}`);
  lines.push("");
  lines.push(`Делегаций: ${q.members}${s.delegations.some((d) => d.observer) ? ` (+ наблюдателей: ${s.delegations.filter((d) => d.observer).length})` : ""}. Присутствуют: ${q.present}, кворум ${q.ok ? "есть" : "не набран"}.`);
  const decided = s.motions.filter((m) => m.status === "passed" || m.status === "failed");
  if (decided.length) {
    lines.push("");
    lines.push("Моушены:");
    for (const m of decided) lines.push(`- ${fmt.time(m.decidedAt ?? m.at)} ${motionText(s, m)} — ${m.status === "passed" ? "принят" : "отклонён"} (за ${m.yes}, против ${m.no})`);
  }
  if (s.resolutions.length) {
    lines.push("");
    lines.push("Документы:");
    for (const r of s.resolutions) {
      const v = r.voteId ? s.votes.find((x) => x.id === r.voteId) : null;
      const who = r.sponsors.length ? ` (авторы: ${r.sponsors.map((id) => delName(s, id)).join(", ")})` : r.note ? ` (${r.note})` : "";
      lines.push(`- ${resLabel(r)}${who}: ${r.stage === "passed" || r.stage === "failed" ? (v ? voteLine(v) : RES_STAGE_LABEL[r.stage]) : RES_STAGE_LABEL[r.stage]}`);
      for (const am of s.amendments.filter((x) => x.resId === r.id)) {
        const av = am.voteId ? s.votes.find((x) => x.id === am.voteId) : null;
        lines.push(`  - Поправка ${am.code}${am.proposer ? ` (${delName(s, am.proposer)})` : ""}: ${am.stage === "passed" || am.stage === "failed" ? (av ? voteLine(av) : AMEND_STAGE_LABEL[am.stage]) : AMEND_STAGE_LABEL[am.stage]}`);
      }
    }
  }
  const stats = delegationStats(s).filter((r) => r.speeches || r.points || r.motions || r.pois);
  if (stats.length) {
    lines.push("");
    lines.push("Активность делегаций (выступления · время · вопросы · средняя оценка):");
    for (const r of stats.slice(0, 15)) lines.push(`- ${r.name}: ${r.speeches} · ${fmtClock(r.ms)} · ${r.pois}${r.avg != null ? ` · ${r.avg}` : ""}`);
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
const idList = (v: unknown, ids: Set<string>) => uniq(arr(v).filter((x): x is string => isId(x) && ids.has(x)));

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
          pois: int(f.pois, 0, 99, 0),
          poiMax: int(f.poiMax, 0, 20, 0),
          asking: f.asking === true,
          asker: isId(f.asker) && ids.has(f.asker) ? f.asker : null,
        }
      : null;
  return {
    queue: arr(o.queue).filter((x): x is string => isId(x) && ids.has(x)).slice(0, CHAIR_LIMITS.queue),
    floor,
    clock: cleanClock(o.clock, newClock(sec * 1000)),
    aux: o.aux == null ? null : cleanClock(o.aux, newClock(0)),
  };
}

function cleanTally(v: unknown): Tally | null {
  const t = obj(v);
  if (!t) return null;
  const n = (k: string) => int(t[k], 0, 999, 0);
  return { yes: n("yes"), no: n("no"), abstain: n("abstain"), base: n("base"), needed: n("needed"), passed: t.passed === true, veto: t.veto === true };
}

/** Заседание v1 → v2: голоса резолюций — в отдельные голосования, авторы текстом — в делегации или пометку. */
export function migrateV1(o: Raw): Raw {
  const dels = arr(o.delegations).map(obj).filter((d): d is Raw => Boolean(d && isId(d.id) && typeof d.name === "string"));
  const byNameLc = new Map(dels.map((d) => [String(d.name).toLowerCase(), String(d.id)]));
  const idByName = (x: string) => {
    const n = findNation(x);
    return byNameLc.get(x.toLowerCase()) ?? (n ? byNameLc.get(n.name.toLowerCase()) : undefined);
  };
  const votes: Raw[] = [];
  let activeVote: string | null = null;
  const resolutions = arr(o.resolutions).map(obj).filter((r): r is Raw => Boolean(r && isId(r.id))).map((r) => {
    const names = typeof r.sponsors === "string" ? r.sponsors.split(/[,;]+/).map((x) => x.trim()).filter(Boolean) : [];
    const sponsors = names.map(idByName).filter((x): x is string => Boolean(x));
    const rest = names.filter((x) => !idByName(x));
    const status = oneOf(r.status, ["open", "passed", "failed"] as const, "open");
    const rawVotes = obj(r.votes) ?? {};
    const counts = obj(r.counts) ?? {};
    const hasVotes = Object.keys(rawVotes).length > 0 || Number(counts.yes) > 0 || Number(counts.no) > 0 || Number(counts.abstain) > 0;
    const voteId = `v${String(r.id)}`.slice(0, 40);
    const title = String(r.title ?? "") || "Draft Resolution";
    let stage: ResStage = status === "open" ? "introduced" : status;
    if (status !== "open" || hasVotes) {
      if (status === "open") {
        stage = "voting";
        activeVote = activeVote ?? voteId;
      }
      votes.push({
        id: voteId, subject: "resolution", refId: r.id, title, type: "substantive", mode: r.mode === "count" ? "count" : "roll",
        majority: r.majority === "twoThirds" ? "twoThirds" : "simple", order: [], votes: rawVotes, passed: [], counts, veto: false,
        status: status === "open" ? "open" : "closed", result: r.result ?? null, at: r.at, decidedAt: r.decidedAt ?? null,
      });
    }
    return {
      id: r.id, code: "", title, stage, sponsors: uniq(sponsors), signatories: [], note: rest.join(", "), at: r.at,
      voteId: status !== "open" || hasVotes ? voteId : null, decidedAt: r.decidedAt ?? null,
    };
  });
  // только одно голосование может быть открыто — остальные открытые закрываем без итога
  let open = 0;
  for (const v of votes) if (v.status === "open" && open++ > 0) v.status = "closed";
  const res = obj(o.result);
  const result = res ? { ...res, kind: res.kind === "resolution" ? "vote" : "motion", refId: res.kind === "resolution" ? `v${String(res.refId)}`.slice(0, 40) : res.refId, veto: false } : null;
  const settings = { ...DEFAULT_SETTINGS, ...(obj(o.settings) ?? {}) };
  return { ...o, v: CHAIR_V, settings, resolutions, votes, activeVote, amendments: [], floorMotion: null, reply: null, notes: {}, awards: {}, result };
}

/** Привести что угодно (localStorage, тело запроса) к правильному заседанию; не похоже на заседание — null. */
export function sanitizeSession(v: unknown): ChairSession | null {
  let o = obj(v);
  if (!o || typeof o.committee !== "string") return null;
  if (o.v === 1) o = migrateV1(o);
  else if (o.v !== CHAIR_V) return null;
  const st = obj(o.settings) ?? {};
  const D = DEFAULT_SETTINGS;
  const settings: ChairSettings = {
    speechSec: int(st.speechSec, SPEECH_SEC_RANGE[0], SPEECH_SEC_RANGE[1], D.speechSec),
    sound: typeof st.sound === "boolean" ? st.sound : D.sound,
    quorum: oneOf(st.quorum, ["third", "half"] as const, D.quorum),
    base: oneOf(st.base, ["present", "voting"] as const, D.base),
    screenLang: oneOf(st.screenLang, ["en", "ru"] as const, D.screenLang),
    autoStart: st.autoStart === true,
    autoNext: st.autoNext === true,
    poiSec: int(st.poiSec, 0, 300, D.poiSec),
    replySec: int(st.replySec, 10, 300, D.replySec),
    signPct: int(st.signPct, 0, 100, D.signPct),
    sponsorsMin: int(st.sponsorsMin, 1, 10, D.sponsorsMin),
    sponsorsMax: int(st.sponsorsMax, 1, 10, D.sponsorsMax),
    council: st.council === true,
  };
  if (settings.sponsorsMax < settings.sponsorsMin) settings.sponsorsMax = settings.sponsorsMin;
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
      kind: oneOf(p.kind, ["gsl", "mod", "yield", "reply"] as const, "gsl"), caucusId: isId(p.caucusId) ? p.caucusId : null,
      topic: cut(p.topic, CHAIR_LIMITS.text), score: p.score == null ? null : int(p.score, 1, 5, 3), note: cut(p.note, CHAIR_LIMITS.text),
    });
  }
  const c = obj(o.caucus);
  const caucus: Caucus | null =
    c && isId(c.id)
      ? (() => {
          const totalMs = int(c.totalMs, 0, MAX_CLOCK_MS, 0);
          const speakerMs = int(c.speakerMs, 0, MAX_CLOCK_MS, 0);
          const proposer = isId(c.proposer) && ids.has(c.proposer) ? c.proposer : null;
          return {
            id: c.id, kind: oneOf(c.kind, ["mod", "unmod", "consult"] as const, "mod"), topic: cut(c.topic, CHAIR_LIMITS.text),
            proposer, proposerPos: proposer ? oneOf(c.proposerPos, ["first", "last", "none"] as const, "first") : "none", totalMs, speakerMs,
            clock: cleanClock(c.clock, newClock(totalMs)), list: cleanList(c.list, ids, sIds, speakerMs / 1000 || settings.speechSec), ended: c.ended === true,
            extended: int(c.extended, 0, 99, 0),
          };
        })()
      : null;
  const rp = obj(o.reply);
  const reply: ReplyFloor | null =
    rp && isId(rp.speechId) && sIds.has(rp.speechId) && isId(rp.delegationId) && ids.has(rp.delegationId)
      ? { speechId: rp.speechId, delegationId: rp.delegationId, against: isId(rp.against) && ids.has(rp.against) ? rp.against : null, clock: cleanClock(rp.clock, newClock(settings.replySec * 1000)) }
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
      refId: isId(m.refId) ? m.refId : null, proposerPos: oneOf(m.proposerPos, ["first", "last", "none"] as const, "none"),
      at: time(m.at), status: oneOf(m.status, ["pending", "passed", "failed", "dropped", "withdrawn", "ruled"] as const, "pending"),
      yes: m.yes == null ? null : int(m.yes, 0, 999, 0), no: m.no == null ? null : int(m.no, 0, 999, 0),
      needed: m.needed == null ? null : int(m.needed, 0, 999, 0), decidedAt: m.decidedAt == null ? null : time(m.decidedAt),
    });
  }
  const resolutions: Resolution[] = [];
  for (const x of arr(o.resolutions).slice(0, CHAIR_LIMITS.resolutions)) {
    const r = obj(x);
    if (!r || !isId(r.id) || resolutions.some((y) => y.id === r.id)) continue;
    const sponsors = idList(r.sponsors, ids);
    resolutions.push({
      id: r.id, code: cut(r.code, CHAIR_LIMITS.code), title: cut(r.title, CHAIR_LIMITS.name * 2),
      stage: oneOf(r.stage, ["wp", "draft", "introduced", "voting", "passed", "failed"] as const, "draft"),
      sponsors, signatories: idList(r.signatories, ids).filter((x) => !sponsors.includes(x)), note: cut(r.note, CHAIR_LIMITS.text), at: time(r.at),
      voteId: isId(r.voteId) ? r.voteId : null, decidedAt: r.decidedAt == null ? null : time(r.decidedAt),
    });
    if (!resolutions.at(-1)!.code && !resolutions.at(-1)!.title) resolutions.at(-1)!.title = "Draft Resolution";
  }
  const resIds = new Set(resolutions.map((r) => r.id));
  const amendments: Amendment[] = [];
  for (const x of arr(o.amendments).slice(0, CHAIR_LIMITS.amendments)) {
    const a = obj(x);
    const text = a ? cutText(a.text, CHAIR_LIMITS.amendText) : "";
    if (!a || !isId(a.id) || !isId(a.resId) || !resIds.has(a.resId) || !text || amendments.some((y) => y.id === a.id)) continue;
    amendments.push({
      id: a.id, resId: a.resId, code: cut(a.code, 8) || `A${amendments.filter((y) => y.resId === a.resId).length + 1}`, text,
      proposer: isId(a.proposer) && ids.has(a.proposer) ? a.proposer : null, friendly: a.friendly === true,
      stage: oneOf(a.stage, ["pending", "accepted", "debate", "voting", "passed", "failed", "withdrawn"] as const, "pending"), at: time(a.at),
      voteId: isId(a.voteId) ? a.voteId : null, decidedAt: a.decidedAt == null ? null : time(a.decidedAt),
    });
  }
  const votes: VoteRec[] = [];
  let openSeen = false;
  for (const x of arr(o.votes).slice(-CHAIR_LIMITS.votes)) {
    const v = obj(x);
    if (!v || !isId(v.id) || votes.some((y) => y.id === v.id)) continue;
    const type = oneOf(v.type, ["procedural", "substantive"] as const, "substantive");
    const choices: readonly VoteChoice[] = ["yes", "no", "abstain", "pass"];
    const vs: Record<string, VoteChoice> = {};
    for (const [k, val] of Object.entries(obj(v.votes) ?? {})) if (ids.has(k) && choices.includes(val as VoteChoice)) vs[k] = val as VoteChoice;
    const cn = obj(v.counts) ?? {};
    let status = oneOf(v.status, ["open", "closed"] as const, "closed");
    if (status === "open" && openSeen) status = "closed";
    if (status === "open") openSeen = true;
    votes.push({
      id: v.id, subject: oneOf(v.subject, ["resolution", "amendment", "motion", "other"] as const, "other"), refId: isId(v.refId) ? v.refId : null,
      title: cut(v.title, CHAIR_LIMITS.name * 2) || "Vote", type, mode: oneOf(v.mode, ["count", "roll"] as const, "count"),
      majority: oneOf(v.majority, ["simple", "twoThirds"] as const, "simple"), order: idList(v.order, ids), votes: vs, passed: idList(v.passed, ids),
      counts: { yes: int(cn.yes, 0, 999, 0), no: int(cn.no, 0, 999, 0), abstain: int(cn.abstain, 0, 999, 0) }, veto: v.veto === true,
      status, result: cleanTally(v.result), at: time(v.at), decidedAt: v.decidedAt == null ? null : time(v.decidedAt),
    });
  }
  const openVote = votes.find((v) => v.status === "open");
  const log: LogEntry[] = [];
  const lIds = new Set<string>();
  for (const x of arr(o.log).slice(-CHAIR_LIMITS.log)) {
    const l = obj(x);
    if (!l || !isId(l.id) || lIds.has(l.id)) continue;
    lIds.add(l.id);
    log.push({ id: l.id, at: time(l.at), kind: oneOf(l.kind, LOG_KINDS, "note"), delegationId: isId(l.delegationId) ? l.delegationId : null, target: isId(l.target) ? l.target : null, text: cut(l.text, CHAIR_LIMITS.text) });
  }
  const r = obj(o.result);
  const result: ShownResult | null =
    r && isId(r.refId)
      ? {
          kind: oneOf(r.kind, ["motion", "vote"] as const, "motion"), refId: r.refId, title: cut(r.title, CHAIR_LIMITS.text),
          yes: int(r.yes, 0, 999, 0), no: int(r.no, 0, 999, 0), abstain: r.abstain == null ? null : int(r.abstain, 0, 999, 0),
          needed: int(r.needed, 0, 999, 0), passed: r.passed === true, veto: r.veto === true, at: time(r.at), shown: r.shown === true,
        }
      : null;
  const notes: Record<string, string> = {};
  for (const [k, val] of Object.entries(obj(o.notes) ?? {})) {
    const t = cutText(val, CHAIR_LIMITS.note);
    if (ids.has(k) && t) notes[k] = t;
  }
  const awards: Record<string, Award> = {};
  for (const [k, val] of Object.entries(obj(o.awards) ?? {})) if (ids.has(k) && AWARDS.includes(val as Award)) awards[k] = val as Award;
  const createdAt = time(o.createdAt);
  const floorMotion = isId(o.floorMotion) && motions.some((m) => m.id === o.floorMotion && m.status === "pending") ? o.floorMotion : null;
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
    reply,
    pause: o.pause == null ? null : cleanClock(o.pause, newClock(0)),
    free: cleanClock(o.free, newClock(60_000)),
    motions,
    floorMotion,
    resolutions,
    amendments,
    votes,
    activeVote: isId(o.activeVote) && openVote?.id === o.activeVote ? o.activeVote : openVote?.id ?? null,
    speeches,
    log,
    result,
    rollAt: o.rollAt == null ? null : time(o.rollAt),
    notes,
    awards,
    screen: cleanScreen(o.screen, resolutions),
    rollCall: cleanRollCall(o.rollCall, ids),
    flash: cleanFlash(o.flash, ids),
  };
}

function cleanScreen(v: unknown, resolutions: Resolution[]): ScreenState {
  const o = obj(v) ?? {};
  const an = obj(o.announce);
  const text = an ? cutText(an.text, CHAIR_LIMITS.announce) : "";
  return {
    theme: oneOf(o.theme, ["dark", "light"] as const, DEFAULT_SCREEN.theme),
    scale: oneOf(o.scale, ["s", "m", "l"] as const, DEFAULT_SCREEN.scale),
    safe: o.safe === true,
    blackout: o.blackout === true,
    announce: an && text ? { text, full: an.full === true, at: time(an.at) } : null,
    doc: isId(o.doc) && resolutions.some((r) => r.id === o.doc) ? o.doc : null,
  };
}

function cleanRollCall(v: unknown, ids: Set<string>): RollCall | null {
  const o = obj(v);
  if (!o) return null;
  const order = idList(o.order, ids);
  return { order, cursor: int(o.cursor, 0, order.length, 0), marked: idList(o.marked, ids), startedAt: time(o.startedAt) };
}

function cleanFlash(v: unknown, ids: Set<string>): Flash | null {
  const o = obj(v);
  if (!o || !FLASH_KINDS.includes(o.kind as FlashKind)) return null;
  return { kind: o.kind as FlashKind, delegationId: isId(o.delegationId) && ids.has(o.delegationId) ? o.delegationId : null, target: isId(o.target) && ids.has(o.target) ? o.target : null, at: time(o.at) };
}

/** Для экрана проектора и всех без ключа: без оценок, заметок и наград чеира. */
export function publicView(s: ChairSession): ChairSession {
  return { ...s, speeches: s.speeches.map((x) => ({ ...x, score: null, note: "" })), notes: {}, awards: {} };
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
