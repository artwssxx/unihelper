// Заявка на бета-тест приложения UniHelper в боте: ссылка t.me/<бот>?start=beta.
// Шаги: ФИО → готов ли тестировать 14 дней (ориентировочно 1–14 января) → почему (2–3 предложения) →
// аккаунт UniHelper для подтверждения → заявка уходит команде бота, ответ приходит ученику в личку.
// Чистые функции: тексты, кнопки, проверка ответов, карточка для команды (с тестами).
import type { InlineButton } from "./bot";

export const BETA_START = "beta";
export const BETA_PERIOD = "ориентировочно с 1 по 14 января";

export type BetaStep = "name" | "ready" | "reason" | "account" | "done";
export type BetaStatus = "draft" | "declined" | "awaiting_account" | "submitted" | "accepted" | "rejected";

export interface BetaApp {
  id: string;
  telegram_id: number;
  username: string | null;
  full_name: string | null;
  ready: boolean | null;
  reason: string | null;
  step: BetaStep;
  status: BetaStatus;
  user_id: string | null;
  submitted_at: string | null;
  decided_at?: string | null;
}

export type Kb = { inline_keyboard: InlineButton[][] };

/** Ссылка для приглашения в бета-тест. */
export const betaLink = (bot: string) => `https://t.me/${bot.replace(/^@/, "")}?start=${BETA_START}`;

export const isBetaStart = (arg: string | undefined) => (arg ?? "").trim().toLowerCase() === BETA_START;

// ── Тексты ──
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
export const BETA_INTRO =
  `<b>Бета-тест приложения UniHelper</b>\n\nМы ищем учеников, которые ${BETA_PERIOD} (14 дней) будут пользоваться приложением для телефона и рассказывать, что работает, а что нет.\n\nЗаявка — 3 коротких вопроса и аккаунт UniHelper для подтверждения.`;
export const ASK_NAME = "1/3. Напиши своё имя и фамилию (как в документах).";
export const ASK_READY = `2/3. Готов(а) тестировать приложение 14 дней — ${BETA_PERIOD}? Нужно заходить хотя бы раз в день и не удалять приложение до конца теста.`;
export const ASK_REASON = "3/3. Почему ты хочешь участвовать? Напиши 2–3 предложения — можно несколькими сообщениями, потом нажми «Готово».";
export const DECLINED_READY = "Понимаем. В этот раз записать не получится — напишем в канале, когда будет следующий набор. Чтобы подать заявку снова, нажми /beta.";
export const ACCOUNT_FOUND = "Аккаунт UniHelper найден — заявка подтверждена и отправлена команде. Ответ придёт сюда, в бот.";
export const ACCOUNT_MISSING =
  "Пока не вижу аккаунта, привязанного к этому Telegram. Открой UniHelper кнопкой ниже и войди через Telegram. Если аккаунт уже есть (почта или Google) — привяжи Telegram в профиле.";
export const SUBMITTED_WAIT = "Твоя заявка на бета-тест у команды — ждём ответа. Он придёт сюда, в бот.";
export const ACCEPTED_TEXT = `Тебя взяли в бета-тест приложения UniHelper! Тест — ${BETA_PERIOD}. Ссылку на установку и инструкцию пришлём сюда перед началом.`;
export const REJECTED_TEXT = "Спасибо за заявку на бета-тест! В этот раз места закончились — напишем, когда будет следующий набор.";

export function accountPrompt(appUrl: string): { text: string; reply_markup: Kb } {
  return {
    text: "Последний шаг — подтверди заявку аккаунтом UniHelper: открой приложение кнопкой ниже и войди через Telegram (это бесплатно). Потом нажми «Я создал(а) аккаунт».",
    reply_markup: {
      inline_keyboard: [
        [{ text: "Создать аккаунт UniHelper", web_app: { url: appUrl } }],
        [{ text: "Я создал(а) аккаунт", callback_data: "bt:check" }],
      ],
    },
  };
}

/** Ответ на 3-й вопрос собирается из сообщений: показываем, что записано, и ждём «Готово» (или дописать / заново). */
export function reasonDraft(reason: string): { text: string; reply_markup?: Kb } {
  const r = checkReason(reason);
  const quote = esc(reason.length > 700 ? `${reason.slice(0, 700)}…` : reason);
  if (!r.ok) return { text: `Записал:\n<i>${quote}</i>\n\n${r.error} Просто отправь ещё сообщение — я добавлю его к ответу.`, reply_markup: reasonKeyboard(false) };
  return { text: `Записал:\n<i>${quote}</i>\n\nЕсли хочешь дописать — отправь ещё сообщение. Всё верно — нажми «Готово».`, reply_markup: reasonKeyboard(true) };
}
const reasonKeyboard = (done: boolean): Kb => ({
  inline_keyboard: [[...(done ? [{ text: "Готово", callback_data: "bt:rs:ok" }] : []), { text: "Написать заново", callback_data: "bt:rs:redo" }]],
});
/** Добавить сообщение к ответу (до 1000 символов). */
export const appendReason = (prev: string | null, text: string) => (prev ? `${prev}\n${text.trim()}` : text.trim()).slice(0, 1000);

export const readyKeyboard = (): Kb => ({
  inline_keyboard: [[{ text: "Да, готов(а)", callback_data: "bt:ready:y" }, { text: "Нет, не смогу", callback_data: "bt:ready:n" }]],
});

// ── Проверка ответов ──
const LETTERS = /\p{L}/u;

/** ФИО: 2+ слова из букв, 3–80 символов, без ссылок. */
export function checkName(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = raw.replace(/\s+/g, " ").trim();
  if (v.length < 3 || v.length > 80) return { ok: false, error: "Имя и фамилия — от 3 до 80 символов." };
  if (/https?:|t\.me\/|@\w/.test(v)) return { ok: false, error: "Без ссылок и @username — только имя и фамилия." };
  const words = v.split(" ").filter((w) => LETTERS.test(w));
  if (words.length < 2) return { ok: false, error: "Напиши и имя, и фамилию." };
  if (/\d/.test(v)) return { ok: false, error: "В имени не должно быть цифр." };
  return { ok: true, value: v };
}

/** Мотивация: 2–3 предложения — не короче 60 символов и минимум два предложения (или 120+ символов), до 1000. */
export function checkReason(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = raw.trim().replace(/\n{3,}/g, "\n\n");
  if (v.length > 1000) return { ok: false, error: "Слишком длинно — уложись в 2–3 предложения (до 1000 символов)." };
  const sentences = v.split(/[.!?…]+(?:\s|$)/).filter((s) => s.trim().length >= 8).length;
  if (v.length < 60 || (sentences < 2 && v.length < 120)) return { ok: false, error: "Напиши чуть подробнее — 2–3 предложения: зачем тебе тест и как будешь пользоваться приложением." };
  return { ok: true, value: v };
}

// ── Кнопки ──
export type BetaCallback =
  | { kind: "ready"; yes: boolean }
  | { kind: "check" }
  | { kind: "reason"; done: boolean }
  | { kind: "decide"; id: string; accept: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parseBetaCallback(data: string | undefined): BetaCallback | null {
  if (!data?.startsWith("bt:")) return null;
  const [, a, b] = data.split(":");
  if (a === "ready" && (b === "y" || b === "n")) return { kind: "ready", yes: b === "y" };
  if (a === "check" && b === undefined) return { kind: "check" };
  if (a === "rs" && (b === "ok" || b === "redo")) return { kind: "reason", done: b === "ok" };
  if ((a === "ok" || a === "no") && b && UUID.test(b)) return { kind: "decide", id: b, accept: a === "ok" };
  return null;
}

// ── Команде ──

export function staffCard(a: BetaApp): { text: string; reply_markup?: Kb } {
  const who = a.username ? `@${a.username}` : `Telegram ID ${a.telegram_id}`;
  const lines = [
    "<b>Заявка на бета-тест приложения</b>",
    "",
    `<b>Имя:</b> ${esc(a.full_name ?? "—")}`,
    `<b>Telegram:</b> ${esc(who)}`,
    `<b>Готов(а) тестировать ${BETA_PERIOD}:</b> ${a.ready ? "да" : "нет"}`,
    `<b>Почему:</b> ${esc(a.reason ?? "—")}`,
    `<b>Аккаунт UniHelper:</b> ${a.user_id ? "есть" : "нет"}`,
  ];
  if (a.status === "accepted" || a.status === "rejected") return { text: lines.join("\n") };
  return {
    text: lines.join("\n"),
    reply_markup: { inline_keyboard: [[{ text: "Принять", callback_data: `bt:ok:${a.id}` }, { text: "Отклонить", callback_data: `bt:no:${a.id}` }]] },
  };
}

/** Строка под карточкой после решения: видна всем из команды. */
export const resolvedLine = (accept: boolean, by: string) => `\n\n<b>Решено:</b> ${accept ? "принят(а) в бета-тест" : "отклонено"} — ${esc(by)}`;

/** Что ответить ученику на /beta при уже начатой заявке. */
export function resumeText(a: BetaApp): string {
  if (a.status === "submitted") return SUBMITTED_WAIT;
  if (a.status === "accepted") return ACCEPTED_TEXT;
  if (a.step === "name") return ASK_NAME;
  if (a.step === "ready") return ASK_READY;
  if (a.step === "reason") return ASK_REASON;
  return SUBMITTED_WAIT;
}

/** Сводка для команды (/betaapps): сколько заявок в каком статусе. */
export function betaSummary(rows: Pick<BetaApp, "status">[], link: string): string {
  const n = (s: BetaStatus) => rows.filter((r) => r.status === s).length;
  return [
    "<b>Бета-тест приложения</b>",
    `Ждут решения: ${n("submitted")}`,
    `Приняты: ${n("accepted")}`,
    `Ждут аккаунт: ${n("awaiting_account")}`,
    `Заполняют: ${n("draft")}`,
    `Отклонены: ${n("rejected")} · отказались: ${n("declined")}`,
    "",
    `Ссылка для приглашения: ${link}`,
  ].join("\n");
}
