// Вход в приложение для телефона через Telegram-бота (без браузера):
// приложение создаёт запрос → открывает t.me/<бот>?start=al_<id> → ученик подтверждает в боте → приложение получает вход.
// Чистые функции (без сервера) — с тестами в lib/appLogin.test.ts.

export const APP_LOGIN_START = "al_";
/** Сколько живёт запрос до подтверждения. */
export const APP_LOGIN_TTL_MS = 5 * 60_000;
/** Сколько после подтверждения приложение может забрать вход. */
export const APP_LOGIN_PICKUP_MS = 10 * 60_000;

export type AppLoginStatus = "pending" | "approved" | "denied" | "used" | "expired";

/** ID запроса — 16 случайных байт в base64url (22 символа): влезает в /start (64, [A-Za-z0-9_-]). */
export const isAppLoginId = (s: string) => /^[A-Za-z0-9_-]{22}$/.test(s);

export function parseAppLoginStart(arg: string): string | null {
  if (!arg.startsWith(APP_LOGIN_START)) return null;
  const id = arg.slice(APP_LOGIN_START.length);
  return isAppLoginId(id) ? id : null;
}

export const appLoginLink = (bot: string, id: string) => `https://t.me/${bot.replace(/^@/, "")}?start=${APP_LOGIN_START}${id}`;

export function parseAppLoginCallback(data: string | undefined): { ok: boolean; id: string } | null {
  const m = /^al:(ok|no):([A-Za-z0-9_-]{22})$/.exec(data ?? "");
  return m ? { ok: m[1] === "ok", id: m[2] } : null;
}

/** Статус для приложения: просроченный неподтверждённый запрос — expired; подтверждённый, но не забранный вовремя — тоже. */
export function appLoginStatus(row: { status: string; expires_at: string; decided_at?: string | null } | null, now = Date.now()): AppLoginStatus {
  if (!row) return "expired";
  if (row.status === "pending") return Date.parse(row.expires_at) > now ? "pending" : "expired";
  if (row.status === "approved") return row.decided_at && Date.parse(row.decided_at) + APP_LOGIN_PICKUP_MS > now ? "approved" : "expired";
  return row.status === "denied" || row.status === "used" ? row.status : "expired";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Сообщение бота с подтверждением. account — почта аккаунта, к которому привязан этот Telegram (если есть). */
export function appLoginPrompt(name: string, account?: string | null): string {
  return [
    "<b>Вход в приложение UniHelper</b>",
    "",
    `В приложении UniHelper нажали «Войти через Telegram». Войти как <b>${esc(name)}</b>${account ? ` (аккаунт ${esc(account)})` : ""}?`,
    "",
    "Если вход начинал не ты — нажми «Это не я». Без подтверждения здесь войти нельзя. Никому не пересылай ссылку для входа.",
  ].join("\n");
}

export const appLoginKeyboard = (id: string) => ({
  inline_keyboard: [[{ text: "Войти в приложение", callback_data: `al:ok:${id}` }], [{ text: "Это не я", callback_data: `al:no:${id}` }]],
});

export const APP_LOGIN_DONE = "Готово: вход подтверждён. Возвращайся в приложение UniHelper — оно откроется уже с твоим аккаунтом.";
export const APP_LOGIN_DENIED = "Вход отменён. Если его начинал не ты — ничего делать не нужно: без подтверждения в боте войти нельзя.";
export const APP_LOGIN_STALE = "Ссылка для входа устарела. Нажми «Войти через Telegram» в приложении ещё раз.";
