// История переписки с Юни в личке Telegram-бота (таблица tg_ai_history): последние сообщения — вопрос и ответ,
// обрезанные, — чтобы Юни понимала уточнения («а в Корее?»). Чистая логика без сети, «сейчас» передаётся параметром.
// Тексты — личные данные ученика: хранит только сервер бота, не в аналитику, не родителям.

export interface AiTurn { role: "user" | "assistant"; content: string; at: number }

/** Сколько последних сообщений (вопросов и ответов вместе) помнит бот. */
export const HISTORY_MAX = 8;
/** История живёт сутки: дольше — начинаем новый разговор. */
export const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;
/** Обрезка сообщений: вопрос ученика и ответ Юни. */
export const USER_CHARS = 1000;
export const ASSISTANT_CHARS = 1200;

/** Кнопка под ответом и команды: начать разговор заново. */
export const NEW_CHAT_CALLBACK = "ai:new";
export const NEW_CHAT_COMMANDS = ["new", "reset", "clear", "yangi"];
export const NEW_CHAT_TEXT = "Начали новый разговор: прошлые вопросы я больше не учитываю. Спрашивай.";

/** Обрезать по границе слова, с «…». */
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+\n/g, "\n").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max).replace(/\s+\S*$/u, "")}…`;
}

/**
 * История из базы → рабочая: только корректные сообщения не старше суток, последние HISTORY_MAX,
 * начинается с вопроса ученика (ответ без вопроса Юни не поможет), строгое чередование не требуется.
 */
export function freshHistory(stored: unknown, now: number): AiTurn[] {
  if (!Array.isArray(stored)) return [];
  const ok = stored.filter(
    (m): m is AiTurn =>
      Boolean(m) &&
      typeof m === "object" &&
      ((m as AiTurn).role === "user" || (m as AiTurn).role === "assistant") &&
      typeof (m as AiTurn).content === "string" &&
      (m as AiTurn).content.trim().length > 0 &&
      typeof (m as AiTurn).at === "number" &&
      now - (m as AiTurn).at < HISTORY_TTL_MS &&
      (m as AiTurn).at <= now + 60_000,
  );
  const last = ok.slice(-HISTORY_MAX);
  const first = last.findIndex((m) => m.role === "user");
  return first < 0 ? [] : last.slice(first);
}

/** Добавить пару «вопрос — ответ» (обрезанные) и оставить последние HISTORY_MAX. */
export function appendTurn(history: AiTurn[], question: string, answer: string, now: number): AiTurn[] {
  const next: AiTurn[] = [...history, { role: "user", content: clip(question, USER_CHARS), at: now }];
  if (answer.trim()) next.push({ role: "assistant", content: clip(answer, ASSISTANT_CHARS), at: now });
  return freshHistory(next, now);
}

/** Сообщения для Юни: история (без времени) + новый вопрос. */
export function chatMessages(history: AiTurn[], question: string): { role: "user" | "assistant"; content: string }[] {
  return [...history.map(({ role, content }) => ({ role, content })), { role: "user" as const, content: clip(question, 2000) }];
}
