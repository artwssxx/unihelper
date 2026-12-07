// Бот в группах: настройки чата, очки за актив с защитой от спама, рейтинги, приветствие и капча новичков.
// Чистые функции — без сети и базы (с тестами в groups.test.ts). Сетевые вызовы — lib/server/tgGroups.ts.

import { escapeHtml, type InlineButton, type Keyboard } from "./bot";

// ── Настройки чата ──

export interface GroupSettings {
  /** Считать актив и вести рейтинг. */
  rating: boolean;
  /** Флуд и повторы: удалить, предупредить, после трёх предупреждений — мут. */
  antispam: boolean;
  /** Ссылки от новичков (меньше 5 сообщений или в чате меньше суток) удаляются. */
  antilink: boolean;
  /** Новичок пишет только после кнопки «Я не бот» (5 минут, иначе удаляем из чата). */
  captcha: boolean;
  /** Приветствие новичкам: null — стандартное, "" — без приветствия, иначе свой текст ({name} — имя). */
  welcome: string | null;
  /** По понедельникам — итоги недели: топ-5 активных. */
  weeklyTop: boolean;
  /** Лента новых ивентов UniHelper в чате: направления (["any"] — все), null — выключено. */
  events: string[] | null;
  /** Юни отвечает на /ask и упоминания бота. */
  ai: boolean;
}
export const DEFAULT_SETTINGS: GroupSettings = { rating: true, antispam: true, antilink: true, captcha: false, welcome: null, weeklyTop: true, events: null, ai: true };
export const settingsOf = (raw: unknown): GroupSettings => ({ ...DEFAULT_SETTINGS, ...((raw && typeof raw === "object" ? raw : {}) as Partial<GroupSettings>) });

export type ToggleKey = "rating" | "antispam" | "antilink" | "captcha" | "weeklyTop" | "ai" | "events" | "welcome";
export const TOGGLES: [ToggleKey, string][] = [
  ["rating", "Рейтинг актива"], ["antispam", "Анти-флуд"], ["antilink", "Ссылки новичков — админам на проверку"], ["captcha", "Капча новичкам"],
  ["welcome", "Приветствие"], ["weeklyTop", "Итоги недели"], ["events", "Лента ивентов"], ["ai", "Юни отвечает на /ask"],
];
const isOn = (s: GroupSettings, k: ToggleKey) => (k === "events" ? Boolean(s.events?.length) : k === "welcome" ? s.welcome !== "" : Boolean(s[k]));
/** Переключить настройку (лента ивентов включается на все направления, приветствие — стандартное). */
export function toggleSetting(s: GroupSettings, k: ToggleKey): GroupSettings {
  if (k === "events") return { ...s, events: s.events?.length ? null : ["any"] };
  if (k === "welcome") return { ...s, welcome: s.welcome === "" ? null : "" };
  return { ...s, [k]: !s[k] };
}

export interface BotRights { admin: boolean; canDelete: boolean; canRestrict: boolean; canInvite: boolean }
/** Настройки в виде сообщения с кнопками-переключателями (gs:<чат>:<ключ>). */
export function settingsMessage(title: string, chatId: number, s: GroupSettings, rights: BotRights): { text: string; keyboard: Keyboard } {
  const need: string[] = [];
  if (!rights.admin) need.push("сделай бота администратором чата");
  else {
    if (!rights.canDelete && (s.antispam || s.antilink)) need.push("право «Удалять сообщения» (анти-спам и удаление ссылок по решению админа)");
    if (!rights.canRestrict && (s.antispam || s.captcha)) need.push("право «Блокировать пользователей» (мут и капча)");
    if (!rights.canInvite) need.push("право «Пригласительные ссылки» (личные ссылки и розыгрыши по приглашениям)");
  }
  const text = [
    `<b>Настройки бота в «${escapeHtml(title)}»</b>`,
    "Нажми, чтобы включить или выключить.",
    ...(need.length ? ["", "Чтобы всё работало: " + need.join("; ") + "."] : []),
  ].join("\n");
  const rows: InlineButton[][] = [];
  for (let i = 0; i < TOGGLES.length; i += 2) {
    rows.push(TOGGLES.slice(i, i + 2).map(([k, l]) => ({ text: `${isOn(s, k) ? "✓ " : ""}${l}`, callback_data: `gs:${chatId}:${k}` })));
  }
  rows.push([{ text: "Рейтинг чата", callback_data: `gr:top:${chatId}:week:a` }]);
  return { text, keyboard: { inline_keyboard: rows } };
}

// ── Очки за актив и защита от спама ──

export type Recent = { t: number; h: string };
export interface MemberSnap {
  messages: number;
  lastPointAt: number | null;
  recent: Recent[];
  warnings: number;
  joinedAt: number | null;
}
export interface MsgFacts {
  text: string;
  hasLink: boolean;
  /** Стикер, GIF, голосовое без текста и т. п. */
  mediaOnly: boolean;
  forwarded: boolean;
  /** Ответ на сообщение другого человека — живой разговор. */
  replyToOther: boolean;
}
export type Spam = "flood" | "repeat";
export interface Verdict {
  points: number;
  spam: Spam | null;
  /** delete — удалить сообщение; mute — удалить и запретить писать на muteMinutes. */
  action: "none" | "delete" | "mute";
  muteMinutes: number;
  /** Предупреждений после этого сообщения (мут обнуляет). */
  warnings: number;
  recent: Recent[];
  /** link — ссылка от новичка: не удаляем, отправляем админам чата на проверку. */
  review: "link" | null;
}

export const RULES = {
  /** Флуд: столько сообщений за floodWindowMs. */
  floodCount: 6, floodWindowMs: 10_000, floodMuteMin: 10,
  /**
   * Повтор: спам — только длинный текст (от repeatMinLetters букв и цифр, как реклама), который уже был repeatMax раз
   * за repeatWindowMs. Короткие фразы («Здравствуйте», «спасибо», «да») при повторе просто не дают очков — без
   * удаления и предупреждений; сообщения без букв (эмодзи, «))», «+») в повторы не идут вовсе.
   */
  repeatWindowMs: 600_000, repeatMax: 2, repeatMinLetters: 25,
  /** Сколько последних сообщений помнит учёт (tg_member_hit). */
  recentMax: 20,
  /** Очки — не чаще раза в cooldownMs (защита от накрутки); предела очков нет, ни дневного, ни общего. */
  cooldownMs: 20_000,
  /**
   * Новичок (ссылки нельзя): бот видел, как он вступил, меньше суток назад И он написал меньше newcomerMessages
   * сообщений. Кто был в чате до бота (вход не видели), новичком не считается.
   */
  newcomerMessages: 5, newcomerMs: 24 * 3600_000,
  /** После warnLimit предупреждений — мут на warnMuteMin. */
  warnLimit: 3, warnMuteMin: 60,
};


/** Текст для сравнения повторов: только буквы и цифры, без регистра. */
export const normText = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");

/** Отпечаток текста для повторов (djb2, base36); "" — в тексте нет букв и цифр (эмодзи, «))»): такие не сравниваем. */
export function textHash(s: string): string {
  const n = normText(s);
  if (!n) return "";
  let h = 5381;
  for (let i = 0; i < n.length; i++) h = ((h << 5) + h + n.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const LINK = /(https?:\/\/|www\.|t\.me\/|telegram\.me\/|\b[a-z0-9-]{2,}\.(com|ru|uz|net|org|io|me|xyz|info|site|online|shop|link|top|ly|cc)\b)/i;
/** Ссылка в тексте (или в разметке Telegram: url, text_link). */
export const hasLink = (text: string, entities?: { type: string }[]) => Boolean(entities?.some((e) => e.type === "url" || e.type === "text_link")) || LINK.test(text);

/** Очки за сообщение: длинное содержательное — 2, короткое — 1, стикер/медиа без текста/пересылка — 0; ответ человеку — +1. */
export function messageQuality(f: MsgFacts): number {
  if (f.mediaOnly || f.forwarded) return 0;
  const letters = (f.text.match(/\p{L}/gu) ?? []).length;
  const words = f.text.split(/\s+/).filter((w) => (w.match(/\p{L}/gu) ?? []).length >= 2).length;
  const base = letters >= 25 && words >= 4 ? 2 : letters >= 6 && words >= 1 ? 1 : 0;
  return base > 0 && f.replyToOther ? base + 1 : base;
}

/**
 * Решение по сообщению: спам (флуд, повтор, ссылка новичка) — без очков, с удалением или мутом;
 * иначе очки по качеству с паузой между начислениями (предела очков нет). Админы чата — без анти-спама (isAdmin).
 */
export function judgeMessage(m: MemberSnap, f: MsgFacts, s: GroupSettings, now: number, isAdmin = false): Verdict {
  const recent = m.recent.filter((r) => now - r.t < RULES.repeatWindowMs).slice(-RULES.recentMax);
  const h = f.text.trim() ? textHash(f.text) : f.mediaOnly ? "media" : "empty";
  const comparable = h !== "" && h !== "empty" && h !== "media";
  const repeats = comparable ? recent.filter((r) => r.h === h).length : 0;
  const longText = normText(f.text).length >= RULES.repeatMinLetters;
  const newcomer = m.messages < RULES.newcomerMessages && m.joinedAt != null && now - m.joinedAt < RULES.newcomerMs;
  let spam: Spam | null = null;
  let action: Verdict["action"] = "none";
  let muteMinutes = 0;
  let warnings = m.warnings;
  if (!isAdmin) {
    const burst = recent.filter((r) => now - r.t < RULES.floodWindowMs).length + 1;
    if (s.antispam && burst >= RULES.floodCount) {
      spam = "flood";
      action = "mute";
      muteMinutes = RULES.floodMuteMin;
      warnings = 0;
    } else if (s.antispam && longText && repeats >= RULES.repeatMax) {
      spam = "repeat";
      action = "delete";
      warnings += 1;
    }
    if (action === "delete" && warnings >= RULES.warnLimit) {
      action = "mute";
      muteMinutes = RULES.warnMuteMin;
      warnings = 0;
    }
  }
  // Ссылка от новичка — не удаляем и не предупреждаем: решают админы чата (карточка в личке).
  const review = !isAdmin && !spam && s.antilink && f.hasLink && newcomer ? ("link" as const) : null;
  let points = 0;
  if (!spam && s.rating) {
    points = messageQuality(f);
    if (points && m.lastPointAt != null && now - m.lastPointAt < RULES.cooldownMs) points = 0;
    // Тот же текст недавно уже был — очков нет (без наказания).
    if (repeats > 0) points = 0;
  }
  return { points, spam, action, muteMinutes, warnings, recent: [...recent, { t: now, h }].slice(-RULES.recentMax), review };
}

/** Длительность для /mute: «30», «30m», «2h», «1d» (по умолчанию — минуты), от минуты до 30 дней. */
export function parseDuration(arg: string | undefined, fallbackMin = 60): number {
  const m = arg?.trim().toLowerCase().match(/^(\d{1,4})\s*(m|min|мин|м|h|ч|час|d|д|дн)?/);
  if (!m) return fallbackMin;
  const n = Number(m[1]);
  const unit = m[2] ?? "m";
  const min = /^(h|ч|час)/.test(unit) ? n * 60 : /^(d|д)/.test(unit) ? n * 1440 : n;
  return Math.min(Math.max(min, 1), 30 * 1440);
}

// ── Рейтинги ──

export type Period = "week" | "month" | "all";
export type RatingKind = "a" | "r"; // актив | приглашения
const PERIOD_LABEL: Record<Period, string> = { week: "за 7 дней", month: "за 30 дней", all: "за всё время" };
const TZ = 5 * 3600_000;
const ymd = (ms: number) => new Date(ms + TZ).toISOString().slice(0, 10);

/** Начало периода: день по Ташкенту (для актива) и момент (для приглашений). */
export function periodStart(p: Period, now = Date.now()): { day: string | null; at: string | null } {
  if (p === "all") return { day: null, at: null };
  const days = p === "week" ? 6 : 29;
  const day = ymd(now - days * 86400_000);
  return { day, at: new Date(`${day}T00:00:00+05:00`).toISOString() };
}

export type Person = { user_id: number; first_name?: string | null; username?: string | null };
/** Имя для рейтинга и упоминаний: имя, иначе @username, иначе «участник». */
export const nameOf = (p: Person | null | undefined) => escapeHtml((p?.first_name?.trim() || (p?.username ? `@${p.username}` : "") || "участник").slice(0, 40));
/** Упоминание со ссылкой на профиль (работает и без @username). */
export const mention = (p: Person) => `<a href="tg://user?id=${p.user_id}">${nameOf(p)}</a>`;

export type RatingRow = { user_id: number; value: number };
/** Рейтинг: топ-10 и место того, кто смотрит; кнопки периода и вида (актив / приглашения). */
export function ratingMessage(o: {
  title: string; chatId: number; period: Period; kind: RatingKind; rows: RatingRow[]; people: Map<number, Person>; viewer?: number | null;
}): { text: string; keyboard: Keyboard } {
  const unit = o.kind === "a" ? "очк." : "приглаш.";
  const head = `<b>${o.kind === "a" ? "Самые активные" : "Больше всех пригласили"}</b> · ${escapeHtml(o.title)} · ${PERIOD_LABEL[o.period]}`;
  const lines = o.rows.slice(0, 10).map((r, i) => `${i + 1}. ${nameOf(o.people.get(r.user_id) ?? { user_id: r.user_id })} — ${r.value} ${unit}`);
  const mine = o.viewer != null ? o.rows.findIndex((r) => r.user_id === o.viewer) : -1;
  const text = [
    head, "",
    ...(lines.length ? lines : [o.kind === "a" ? "Пока никто не набрал очков. Пиши по делу — очки начисляются за содержательные сообщения." : "Пока никто никого не пригласил. Личная ссылка — /invite."]),
    ...(mine >= 10 ? ["", `Ты на ${mine + 1}-м месте: ${o.rows[mine].value} ${unit}`] : []),
  ].join("\n");
  const btn = (p: Period, k: RatingKind, label: string): InlineButton => ({ text: `${p === o.period && k === o.kind ? "· " : ""}${label}`, callback_data: `gr:top:${o.chatId}:${p}:${k}` });
  return {
    text,
    keyboard: {
      inline_keyboard: [
        [btn("week", o.kind, "7 дней"), btn("month", o.kind, "30 дней"), btn("all", o.kind, "Всё время")],
        [o.kind === "a" ? btn(o.period, "r", "По приглашениям") : btn(o.period, "a", "По активу")],
      ],
    },
  };
}

/** /me: очки, место, сообщения и приглашённые. */
export function meText(p: Person, o: { pointsWeek: number; placeWeek: number | null; pointsAll: number; messages: number; invited: number; warnings: number }): string {
  return [
    `<b>${nameOf(p)}</b>`,
    `За 7 дней: ${o.pointsWeek} очк.${o.placeWeek ? ` · ${o.placeWeek}-е место` : ""}`,
    `Всего: ${o.pointsAll} очк. · сообщений: ${o.messages}`,
    `Пригласил(а): ${o.invited}`,
    ...(o.warnings ? [`Предупреждений: ${o.warnings} из ${RULES.warnLimit}`] : []),
    "",
    "Очки — за содержательные сообщения и ответы другим; флуд, повторы и стикеры не считаются.",
  ].join("\n");
}

// ── Новички ──

export const DEFAULT_WELCOME = "Привет, {name}! Добро пожаловать в «{chat}». Здесь готовятся к поступлению за рубеж: делимся опытом, ивентами и помогаем друг другу. Без спама и рекламы. /top — самые активные, /me — твои очки, /ask — вопрос Юни.";
export function welcomeText(s: GroupSettings, p: Person, chat: string): string | null {
  if (s.welcome === "") return null;
  return escapeHtml(s.welcome || DEFAULT_WELCOME).replace(/\{name\}/g, mention(p)).replace(/\{chat\}/g, escapeHtml(chat));
}
export const CAPTCHA_MIN = 5;
export function captchaMessage(p: Person): { text: string; keyboard: Keyboard } {
  return {
    text: `${mention(p)}, нажми кнопку в течение ${CAPTCHA_MIN} минут — так мы отличаем людей от спам-ботов. Потом можно писать.`,
    keyboard: { inline_keyboard: [[{ text: "Я не бот", callback_data: `gc:${p.user_id}` }]] },
  };
}

/** Текст, когда бота добавили в чат. */
export function helloText(bot: string, rights: BotRights): string {
  return [
    "<b>Привет! Я бот UniHelper.</b> В чате я умею:",
    "• считать актив и вести рейтинг (/top, /me) — за содержательные сообщения, флуд и повторы не считаются;",
    "• защищать от спама: флуд, повторы рекламы, капча для новых участников; ссылки новичков присылаю админам на проверку;",
    "• личные ссылки-приглашения (/invite) и рейтинг по приглашённым;",
    "• розыгрыши по активу, приглашениям или просто среди участников (/giveaway — для админов);",
    "• отвечать на вопросы о поступлении (/ask) и присылать новые ивенты UniHelper;",
    "• модерация для админов: /warn, /unwarn, /mute 30, /unmute, /ban — ответом на сообщение.",
    "",
    rights.admin
      ? "Настройки — /settings (только админам чата)."
      : `Чтобы всё работало, сделай меня администратором с правами «Удалять сообщения», «Блокировать пользователей» и «Пригласительные ссылки». Настройки — /settings.`,
    ...(bot ? [`Личный кабинет и план поступления — @${bot}.`] : []),
  ].join("\n");
}

export const GROUP_HELP = [
  "<b>Команды бота в чате</b>",
  "/top — рейтинг активных (7 дней, 30 дней, всё время)",
  "/me — мои очки и место",
  "/invite — моя ссылка-приглашение в этот чат",
  "/ask вопрос — Юни ответит о поступлении",
  "/events — ближайшие ивенты UniHelper",
  "",
  "<b>Админам</b>: /settings, /giveaway, /warn, /unwarn (/unwarn all — снять все), /mute 30, /unmute, /ban — ответом на сообщение участника.",
].join("\n");

/** Команда адресована нам: «/top» или «/top@наш_бот» (а не другому боту в чате). */
export function ownCommand(text: string | undefined, bot: string): { cmd: string; arg: string } | null {
  const m = text?.trim().match(/^\/([a-zA-Z0-9_]+)(?:@([a-zA-Z0-9_]+))?(?:\s+([\s\S]*))?$/);
  if (!m) return null;
  if (m[2] && bot && m[2].toLowerCase() !== bot.toLowerCase()) return null;
  return { cmd: m[1].toLowerCase(), arg: (m[3] ?? "").trim() };
}

// ── Ссылка новичка: карточка админам на проверку ──

export type LinkDecision = "ok" | "del" | "warn" | "ban";
export const LINK_DECISION: Record<LinkDecision, string> = {
  ok: "оставить — ссылки этого участника больше не проверяю",
  del: "удалить",
  warn: "удалить и предупредить",
  ban: "удалить и забанить",
};

/** Карточка для админа: кто, где, что написал, кнопки решения (lr:<решение>:<id проверки>). */
export function linkReviewCard(o: { id: number; chatTitle: string; person: Person; text: string; joinedMinAgo: number | null; messages: number; link: string | null }): { text: string; keyboard: Keyboard } {
  const ago = o.joinedMinAgo == null ? "" : o.joinedMinAgo < 60 ? `${Math.max(1, o.joinedMinAgo)} мин. назад` : `${Math.round(o.joinedMinAgo / 60)} ч назад`;
  const excerpt = o.text.length > 500 ? `${o.text.slice(0, 497)}…` : o.text;
  return {
    text: [
      `<b>Ссылка от нового участника</b> · ${escapeHtml(o.chatTitle)}`,
      `${mention(o.person)}${ago ? ` · вступил(а) ${ago}` : ""} · сообщений в чате: ${o.messages}`,
      "",
      `<blockquote>${escapeHtml(excerpt)}</blockquote>`,
      "",
      "Сообщение не удалено. Реши, что с ним сделать:",
    ].join("\n"),
    keyboard: {
      inline_keyboard: [
        ...(o.link ? [[{ text: "Открыть в чате", url: o.link }]] : []),
        [{ text: "Оставить", callback_data: `lr:ok:${o.id}` }, { text: "Удалить", callback_data: `lr:del:${o.id}` }],
        [{ text: "Удалить и предупредить", callback_data: `lr:warn:${o.id}` }],
        [{ text: "Удалить и забанить", callback_data: `lr:ban:${o.id}` }],
      ],
    },
  };
}

/** Строка под карточкой после решения (видят все админы, получившие карточку). */
export const linkReviewDone = (d: LinkDecision, admin: Person, extra = 0) =>
  `<b>Решено:</b> ${LINK_DECISION[d]}${extra && d !== "ok" ? ` (сообщений со ссылками: ${extra + 1})` : ""} — ${nameOf(admin)}`;
