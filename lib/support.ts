// Поддержка: «Сообщить о проблеме» на сайте, в мини-приложении Telegram и в приложении для телефона.
// Обращение (тип, текст до 2000 символов, скриншот по желанию, контекст: страница, платформа, версия приложения, язык)
// уходит команде бота карточкой с кнопками «Ответить» и «Закрыть»; ответ приходит ученику уведомлением на сайте и в бот.
// Чистые функции без сети и базы (общие с приложением для телефона — без импорта пакетов), с тестами.

import { sanitizePath } from "./analyticsCore";

export const SUPPORT_KINDS = ["bug", "idea", "question", "payment"] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];
export const KIND_LABEL: Record<SupportKind, string> = { bug: "Ошибка", idea: "Идея", question: "Вопрос", payment: "Оплата" };
/** Подсказка в поле текста — по типу обращения. */
export const KIND_HINT: Record<SupportKind, string> = {
  bug: "Что ты делал(а), что ожидал(а) увидеть и что произошло на самом деле",
  idea: "Что добавить или улучшить и зачем это тебе",
  question: "Твой вопрос о UniHelper",
  payment: "Когда и как платил(а), что пошло не так. Номер карты не пиши",
};

export type SupportStatus = "open" | "answered" | "closed";
export const STATUS_LABEL: Record<SupportStatus, string> = { open: "Ждёт ответа", answered: "Есть ответ", closed: "Закрыто" };

export type SupportPlatform = "web" | "tg" | "app";
export const PLATFORM_LABEL: Record<SupportPlatform, string> = { web: "сайт", tg: "Telegram", app: "приложение" };
type Lang = "ru" | "uz" | "en";

export const TEXT_MIN = 5;
export const TEXT_MAX = 2000;
export const REPLY_MAX = 2000;
/** Обращений в сутки на аккаунт. */
export const DAILY_LIMIT = 5;
/** Ответ ученика в своё обращение (дописать): сколько раз в сутки. */
export const FOLLOWUP_LIMIT = 20;
export const SHOT_MAX = 4 * 1024 * 1024;
export const SHOT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ShotType = (typeof SHOT_TYPES)[number];

export interface SupportContext {
  /** Страница, с которой пришли (через sanitizePath: без ID, токенов и запроса). */
  path: string;
  platform: SupportPlatform;
  /** Версия приложения для телефона («0.5.3»); у сайта и Telegram — null. */
  appVersion: string | null;
  lang: Lang;
}

export interface SupportReply {
  id: string;
  author: "user" | "staff";
  text: string;
  /** Кто ответил из команды (имя или @username) — только для админки и бота, ученику не показываем. */
  by?: string | null;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  kind: SupportKind;
  text: string;
  status: SupportStatus;
  context: SupportContext;
  has_screenshot: boolean;
  created_at: string;
  updated_at: string;
  replies: SupportReply[];
}

export const isKind = (v: unknown): v is SupportKind => typeof v === "string" && (SUPPORT_KINDS as readonly string[]).includes(v);
export const isStatus = (v: unknown): v is SupportStatus => v === "open" || v === "answered" || v === "closed";

/** Текст обращения или ответа: пробелы по краям, не больше 3 пустых строк подряд, от TEXT_MIN до max символов. */
export function checkText(raw: unknown, max = TEXT_MAX): { ok: true; value: string } | { ok: false; error: string } {
  const v = String(raw ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\n{4,}/g, "\n\n\n").trim();
  if (v.length < TEXT_MIN) return { ok: false, error: "Опиши подробнее — хотя бы пару слов." };
  if (v.length > max) return { ok: false, error: `Слишком длинно — не больше ${max} символов.` };
  return { ok: true, value: v };
}

/** Версия приложения: только «цифры и точки» (до 20 символов), иначе null. */
export function cleanVersion(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return /^\d{1,4}(\.\d{1,4}){0,3}([-+][\w.]{1,10})?$/.test(s) && s.length <= 20 ? s : null;
}

/**
 * Контекст обращения из запроса: страница — через sanitizePath (ID и токены — шаблоном), платформа — из тела
 * (сайт внутри приложения присылает app без версии) или заголовка x-uh-app; версия — только у приложения; язык — из x-uh-lang.
 */
export function cleanContext(raw: { path?: unknown; platform?: unknown; appVersion?: unknown }, req: { app: boolean; lang: string | null }): SupportContext {
  const path = typeof raw.path === "string" && raw.path.startsWith("/") ? sanitizePath(raw.path.slice(0, 300)) : "/";
  const version = cleanVersion(raw.appVersion);
  const p = raw.platform;
  const platform: SupportPlatform = req.app || p === "app" ? "app" : p === "tg" ? "tg" : "web";
  const lang: Lang = req.lang === "uz" || req.lang === "en" ? req.lang : "ru";
  return { path, platform, appVersion: platform === "app" ? version : null, lang };
}

/** Тип картинки по первым байтам (не по имени и не по заявленному MIME); PDF и прочее — null. */
export function shotType(bytes: Uint8Array): ShotType | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  return null;
}

/** Проверка скриншота как на сервере: картинка JPG/PNG/WEBP по байтам и не больше 4 МБ. */
export function checkShot(bytes: Uint8Array): { ok: true; type: ShotType } | { ok: false; error: string } {
  if (!bytes.length) return { ok: false, error: "Файл пустой — выбери скриншот ещё раз." };
  if (bytes.length > SHOT_MAX) return { ok: false, error: "Скриншот больше 4 МБ — сделай его поменьше или обрежь." };
  const type = shotType(bytes);
  return type ? { ok: true, type } : { ok: false, error: "Нужна картинка: JPG, PNG или WEBP." };
}

/** Номер обращения для людей: первые 8 символов ID. */
export const ticketNo = (id: string) => id.replace(/-/g, "").slice(0, 8);

/** Ошибки API → текст для ученика (сайт и приложение). */
export const SUPPORT_ERRORS: Record<string, string> = {
  limit: `Сегодня уже отправлено ${DAILY_LIMIT} обращений — напиши завтра или дополни уже отправленное.`,
  invalid: "Проверь тип обращения и текст.",
  shot: "Скриншот не подошёл: нужна картинка JPG, PNG или WEBP до 4 МБ.",
  unavailable: "Поддержка временно недоступна. Попробуй чуть позже или напиши нам в Telegram-канал.",
  closed: "Обращение закрыто — создай новое.",
  not_found: "Обращение не найдено.",
  unauthorized: "Войди в аккаунт, чтобы написать в поддержку.",
};
export const supportError = (code: string | null | undefined) => SUPPORT_ERRORS[code ?? ""] ?? "Не получилось отправить. Проверь интернет и попробуй ещё раз.";

// ── Telegram: карточка для команды бота ────────────────────────────────────

export type Kb = { inline_keyboard: { text: string; callback_data?: string; url?: string; web_app?: { url: string } }[][] };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const tashTime = (iso: string) => {
  const d = new Date(Date.parse(iso) + 5 * 3_600_000);
  return Number.isNaN(d.getTime()) ? "" : `${d.toISOString().slice(8, 10)}.${d.toISOString().slice(5, 7)} ${d.toISOString().slice(11, 16)}`;
};

export interface StaffTicket {
  id: string;
  kind: SupportKind;
  text: string;
  status: SupportStatus;
  context: SupportContext;
  has_screenshot: boolean;
  created_at: string;
  user_id: string;
  /** Снимок при создании: имя из аккаунта и Telegram @username (если привязан). */
  user_name: string | null;
  tg_username: string | null;
  replies: SupportReply[];
}

/** Карточка обращения для команды бота (HTML Telegram, не длиннее ~3500 символов) и кнопки. */
export function staffCard(t: StaffTicket): { text: string; reply_markup: Kb } {
  const who = [t.user_name ? esc(cut(t.user_name, 60)) : "Без имени", t.tg_username ? `@${esc(t.tg_username)}` : null].filter(Boolean).join(" · ");
  const where = [esc(t.context.path), PLATFORM_LABEL[t.context.platform], t.context.appVersion ? `версия ${esc(t.context.appVersion)}` : null, t.context.lang].filter(Boolean).join(" · ");
  const lines = [
    `<b>Поддержка · ${KIND_LABEL[t.kind]}</b> · №${ticketNo(t.id)}`,
    `<b>От:</b> ${who}`,
    `<b>Аккаунт:</b> <code>${esc(t.user_id)}</code>`,
    `<b>Где:</b> ${where}`,
    `<b>Когда:</b> ${tashTime(t.created_at)} (Ташкент)${t.has_screenshot ? " · скриншот ниже" : ""}`,
    "",
    esc(cut(t.text, 1500)),
  ];
  const recent = t.replies.slice(-4);
  if (recent.length) {
    lines.push("");
    if (t.replies.length > recent.length) lines.push(`<i>…ещё сообщений раньше: ${t.replies.length - recent.length}</i>`);
    for (const r of recent) lines.push(`<b>${r.author === "staff" ? `Ответ команды${r.by ? ` (${esc(cut(r.by, 40))})` : ""}` : "Ученик"}:</b> ${esc(cut(r.text, 400))}`);
  }
  lines.push("", `<b>Статус:</b> ${STATUS_LABEL[t.status]}`);
  const row = t.status === "closed"
    ? [{ text: "Ответить", callback_data: `hd:r:${t.id}` }, { text: "Открыть снова", callback_data: `hd:o:${t.id}` }]
    : [{ text: "Ответить", callback_data: `hd:r:${t.id}` }, { text: "Закрыть", callback_data: `hd:x:${t.id}` }];
  return { text: lines.join("\n"), reply_markup: { inline_keyboard: [row] } };
}

export type SupportCallback = { action: "reply" | "close" | "reopen"; id: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parseSupportCallback(data: string | undefined): SupportCallback | null {
  if (!data?.startsWith("hd:")) return null;
  const [, a, id] = data.split(":");
  if (!id || !UUID.test(id)) return null;
  if (a === "r") return { action: "reply", id };
  if (a === "x") return { action: "close", id };
  if (a === "o") return { action: "reopen", id };
  return null;
}

/** Подсказка команде после «Ответить». */
export const replyPrompt = (id: string) =>
  `Напиши ответ на обращение №${ticketNo(id)} одним сообщением — он уйдёт ученику на сайт и в бот. Отмена — /cancel.`;
/** Сколько ждём ответ после «Ответить»: дольше — следующее сообщение уже не ответ. */
export const REPLY_WINDOW_MS = 60 * 60_000;

/** Сообщение ученику в бот, когда команда ответила. */
export function userReplyMessage(ticket: { id: string; kind: SupportKind }, reply: string): string {
  return [`<b>Ответ поддержки UniHelper</b> · обращение №${ticketNo(ticket.id)} (${KIND_LABEL[ticket.kind].toLowerCase()})`, "", esc(cut(reply, 3000))].join("\n");
}
export const NOTICE_TITLE = "Ответ поддержки UniHelper";
