import { createHmac, timingSafeEqual } from "node:crypto";
import { safePath } from "./client";

export { safePath };

// Логика Telegram-бота без сети: разбор команд, ссылки привязки, тексты и клавиатуры.
// Сетевые вызовы — в lib/server/tgBot.ts.

export interface TgUserLite { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string; is_bot?: boolean }
export interface TgPhotoSize { file_id: string; file_unique_id?: string; width: number; height: number; file_size?: number }
export interface TgChat { id: number; type: string; title?: string; username?: string }
export interface TgMessage {
  message_id: number; chat: TgChat; from?: TgUserLite; text?: string; date: number;
  caption?: string; photo?: TgPhotoSize[]; document?: { file_id: string; mime_type?: string; file_size?: number; file_name?: string };
  entities?: TgEntity[]; caption_entities?: TgEntity[];
  /** Альбом: несколько фото/видео одной отправкой приходят отдельными сообщениями с общим id. */
  media_group_id?: string;
  // Группы: вступившие/ушедшие, ответ, пересылка, канал от имени чата, медиа без текста.
  new_chat_members?: TgUserLite[]; left_chat_member?: TgUserLite; reply_to_message?: TgMessage; sender_chat?: TgChat;
  /** Кнопки под сообщением (у сообщений бота): по ним узнаём ответ Юни, на который ответили. */
  reply_markup?: { inline_keyboard?: { text?: string; url?: string; callback_data?: string }[][] };
  forward_origin?: unknown; forward_from?: unknown; forward_from_chat?: unknown; via_bot?: TgUserLite;
  sticker?: unknown; animation?: unknown; video?: unknown; voice?: unknown; video_note?: unknown; audio?: unknown;
}
/** Разметка текста в Telegram (offset и length — в UTF-16, как строки JS). */
export interface TgEntity { type: string; offset: number; length: number; url?: string }
export interface TgCallback { id: string; from: TgUserLite; data?: string; message?: TgMessage }
export interface TgChatMember {
  status: "creator" | "administrator" | "member" | "restricted" | "left" | "kicked"; user: TgUserLite; is_member?: boolean;
  can_delete_messages?: boolean; can_restrict_members?: boolean; can_invite_users?: boolean; until_date?: number;
}
export interface TgChatMemberUpdated {
  chat: TgChat; from: TgUserLite; date: number; old_chat_member: TgChatMember; new_chat_member: TgChatMember;
  invite_link?: { invite_link: string; name?: string; creator?: TgUserLite };
}
export interface TgUpdate { update_id: number; message?: TgMessage; callback_query?: TgCallback; my_chat_member?: TgChatMemberUpdated; chat_member?: TgChatMemberUpdated }
/** Участник чата (не вышел и не удалён). */
export const isInChat = (m: Pick<TgChatMember, "status" | "is_member"> | null | undefined) =>
  Boolean(m && (m.status === "creator" || m.status === "administrator" || m.status === "member" || (m.status === "restricted" && m.is_member)));

export type InlineButton = { text: string; web_app?: { url: string }; url?: string; callback_data?: string };
export type Keyboard = { inline_keyboard: InlineButton[][] };

/** «/start@unihelperapp_bot l123…» → { cmd: "start", arg: "l123…" }. */
export function parseCommand(text: string | undefined): { cmd: string; arg: string } | null {
  if (!text?.startsWith("/")) return null;
  const m = text.trim().match(/^\/([a-zA-Z0-9_]+)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]*))?$/);
  if (!m) return null;
  return { cmd: m[1].toLowerCase(), arg: (m[2] ?? "").trim() };
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}


export function appUrl(site: string, to = "/dashboard"): string {
  return `${site}/tg?to=${encodeURIComponent(safePath(to))}`;
}

// ── Привязка аккаунта сайта к Telegram через /start <код> ──
// Код: «l» + id пользователя без дефисов (32) + срок в base36 (7) + подпись (16). Итого 56 символов —
// влезает в лимит параметра /start (64, только [A-Za-z0-9_-]).

function sig(body: string, secret: string) {
  return createHmac("sha256", secret).update(`tg-link:${body}`).digest("hex").slice(0, 16);
}

export function makeLinkCode(userId: string, secret: string, now = Date.now(), ttlSec = 3600): string {
  const hex = userId.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new Error("bad user id");
  const exp = Math.floor(now / 1000 + ttlSec).toString(36).padStart(7, "0");
  const body = `${hex}${exp}`;
  return `l${body}${sig(body, secret)}`;
}

export function readLinkCode(code: string, secret: string, now = Date.now()): string | null {
  const m = code.match(/^l([0-9a-f]{32})([0-9a-z]{7})([0-9a-f]{16})$/);
  if (!m) return null;
  const [, hex, exp, s] = m;
  const want = Buffer.from(sig(`${hex}${exp}`, secret));
  const got = Buffer.from(s);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (parseInt(exp, 36) * 1000 < now) return null;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ── Тексты ──

export const COMMANDS = [
  { command: "app", description: "Открыть UniHelper" },
  { command: "ask", description: "Задать вопрос Юни" },
  { command: "schedule", description: "Расписание на сегодня и завтра" },
  { command: "homework", description: "Домашние задания" },
  { command: "gpa", description: "Оценки и GPA" },
  { command: "remind", description: "Напоминание об уроках на завтра" },
  { command: "events", description: "Ивенты: смотреть и записываться" },
  { command: "subscribe", description: "Новые ивенты по направлениям" },
  { command: "muns", description: "MUNы: список и напоминания о дедлайнах" },
  { command: "plan", description: "Шаги на этот месяц" },
  { command: "mocks", description: "Мои моки SAT и IELTS" },
  { command: "notify", description: "Включить или выключить напоминания" },
  { command: "new", description: "Новый разговор с Юни" },
  { command: "help", description: "Что умеет бот" },
];

/** Команды в группах (меню у всех участников) и дополнительно — у админов чата. */
export const GROUP_COMMANDS = [
  { command: "top", description: "Рейтинг активных" },
  { command: "me", description: "Мои очки и место" },
  { command: "invite", description: "Моя ссылка-приглашение" },
  { command: "ask", description: "Вопрос Юни о поступлении" },
  { command: "forget", description: "Юни забудет, что я о себе рассказал(а)" },
  { command: "events", description: "Ближайшие ивенты" },
  { command: "muns", description: "Ближайшие MUNы" },
  { command: "help", description: "Что умеет бот" },
];
export const GROUP_ADMIN_COMMANDS = [
  { command: "settings", description: "Настройки бота в чате" },
  { command: "setwelcome", description: "Своё приветствие: /setwelcome текст ({name}, {chat})" },
  { command: "giveaway", description: "Новый розыгрыш" },
  { command: "warn", description: "Предупредить (ответом)" },
  { command: "unwarn", description: "Снять предупреждение: /unwarn all — все (ответом)" },
  { command: "mute", description: "Замутить: /mute 30 (ответом)" },
  { command: "unmute", description: "Снять мут (ответом)" },
  { command: "ban", description: "Удалить из чата (ответом)" },
];

export function mainKeyboard(site: string): Keyboard {
  return {
    inline_keyboard: [
      [{ text: "Открыть UniHelper", web_app: { url: appUrl(site, "/dashboard") } }],
      [
        { text: "Подбор вузов", web_app: { url: appUrl(site, "/programs") } },
        { text: "Моки", web_app: { url: appUrl(site, "/mocks") } },
      ],
      [
        { text: "Расписание", callback_data: "sc:d:0" },
        { text: "Домашка", callback_data: "sc:hw" },
      ],
      [
        { text: "Ивенты", callback_data: "ev:l:0:a" },
        { text: "Комьюнити", web_app: { url: appUrl(site, "/community") } },
      ],
      [
        { text: "Новые ивенты по направлениям", callback_data: "ev:sub" },
        { text: "Курсы", url: `${site}/courses` },
      ],
    ],
  };
}

/** Канал проекта и публичный сайт — для знакомства в /start. Вход через Telegram и мини-приложение — на SITE_URL. */
export const PROJECT_CHANNEL = (process.env.NEXT_PUBLIC_TG_CHANNEL || "uniHelper_uz").replace(/^@/, "");
export const PROJECT_SITE = "https://unihelper.net";

/** Кнопки к /start: канал и сайт, дальше — обычное меню. */
export function startKeyboard(site: string): Keyboard {
  return {
    inline_keyboard: [
      [{ text: "Наш канал", url: `https://t.me/${PROJECT_CHANNEL}` }, { text: "Сайт unihelper.net", url: PROJECT_SITE }],
      ...mainKeyboard(site).inline_keyboard,
    ],
  };
}

export function welcomeText(name?: string): string {
  return [
    `<b>${name ? `Привет, ${escapeHtml(name)}!` : "Привет!"}</b> Я бот UniHelper.`,
    "",
    "<b>UniHelper</b> — помощник для школьников и студентов из Узбекистана, которые хотят учиться за рубежом на грант:",
    "• подбирает вузы и стипендии под твой профиль — честно, без процентов «шансов»;",
    "• готовит к IELTS и SAT: моки, разбор ошибок, уроки и карточки;",
    "• помогает с эссе и активностями и строит план поступления по месяцам;",
    "• собирает ивенты, олимпиады и хакатоны.",
    "Начать можно бесплатно.",
    "",
    `Наш канал — @${PROJECT_CHANNEL}, сайт — unihelper.net.`,
    "",
    "<b>Что умею здесь</b>",
    "• открыть UniHelper прямо в Telegram — кнопки ниже;",
    "• /plan — шаги на этот месяц, /mocks — последние моки;",
    "• /schedule, /homework, /gpa — расписание, домашка и оценки из eMaktab или EMIS;",
    "• /events — ивенты и запись, /subscribe — новые ивенты по направлениям;",
    "• /muns — ближайшие MUNы (Model UN) и напоминания о дедлайнах регистрации;",
    "• напиши вопрос обычным сообщением — ответит AI Advisor по твоему профилю.",
    "",
    "Все команды — /help. Суммы и сроки грантов всегда сверяй на официальных сайтах.",
  ].join("\n");
}

export const HELP_TEXT = [
  "<b>Команды</b>",
  "/app — открыть UniHelper",
  "/plan — шаги на этот месяц",
  "/mocks — последние моки",
  "/schedule — расписание на сегодня и завтра",
  "/homework — домашние задания",
  "/gpa — оценки и GPA",
  "/remind — напоминание об уроках на завтра вкл/выкл",
  "/events — ивенты и запись",
  "/subscribe — новые ивенты по направлениям",
  "/muns — ближайшие MUNы (Model UN) и напоминания о дедлайне регистрации",
  "/notify — напоминания вкл/выкл",
  "/new — новый разговор с Юни",
  "",
  "Вопрос можно написать обычным сообщением — ответит AI Advisor. Он помнит последние сообщения за сутки (уточняй: «а в Корее?»), не пишет эссе за тебя и не выдумывает дедлайны.",
].join("\n");

export const NEED_LOGIN_TEXT = "Я пока не знаю твой профиль. Открой UniHelper кнопкой ниже — вход займёт секунду, и я смогу показывать план и моки.";

export interface DigestStep { title: string; month: string; overdue: boolean }
export interface DigestEvent { title: string; date: string }

export function digestText(name: string | null, steps: DigestStep[], events: DigestEvent[]): string | null {
  if (!steps.length && !events.length) return null;
  const out = [`<b>${name ? `${escapeHtml(name)}, план` : "План"} на эту неделю</b>`];
  const overdue = steps.filter((s) => s.overdue);
  if (overdue.length) out.push("", `Просрочено: ${overdue.length}. Начни с них:`);
  for (const s of steps.slice(0, 6)) out.push(`${s.overdue ? "•" : "◦"} ${escapeHtml(s.title)} — ${escapeHtml(s.month)}`);
  if (events.length) {
    out.push("", "<b>Ивенты, на которые ты записан</b>");
    for (const e of events.slice(0, 4)) out.push(`• ${escapeHtml(e.title)} — ${escapeHtml(e.date)}`);
  }
  out.push("", "Отметить шаги можно в дорожной карте. Выключить напоминания — /notify.");
  return out.join("\n");
}

export function newMessageText(author: string, body: string, isOrg: boolean, orgName?: string): string {
  const where = isOrg && orgName ? ` в чате «${escapeHtml(orgName)}»` : "";
  const preview = body.length > 140 ? `${body.slice(0, 140)}…` : body;
  return `<b>Новое сообщение от ${escapeHtml(author)}</b>${where}\n\n${escapeHtml(preview)}`;
}
