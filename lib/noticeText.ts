// Тексты уведомлений о заявках на ивенты. Сервер собирает заголовок и текст отсюда (`lib/server/eventApplications.ts`),
// приложение переводит их шаблоном: «#» — название ивента или ответ организатора, их не переводим (текст людей).
// Строки — те же, что сервер писал раньше, поэтому шаблон находится и у старых уведомлений в базе.
import type { AppStatus } from "@/lib/eventForms";

/** Заголовок при подаче или правке заявки. */
export const sentTitle = (event: string, updated: boolean) => (updated ? `Заявка на «${event}» обновлена` : `Заявка на «${event}» отправлена`);
export const SENT_BODY = "Ответ организатора придёт сюда и в Telegram-бот, если он подключён.";

/** Заголовок при смене статуса — подпись статуса строчными, как `STATUS_LABEL` в `lib/eventForms.ts`. */
const STATUS_TITLE: Record<AppStatus, (event: string) => string> = {
  submitted: (e) => `Заявка на «${e}»: отправлена`,
  in_review: (e) => `Заявка на «${e}»: на рассмотрении`,
  needs_info: (e) => `Заявка на «${e}»: нужно уточнить`,
  accepted: (e) => `Заявка на «${e}»: принята`,
  waitlist: (e) => `Заявка на «${e}»: лист ожидания`,
  rejected: (e) => `Заявка на «${e}»: отклонена`,
  cancelled: (e) => `Заявка на «${e}»: отозвана`,
};
export const statusTitle = (event: string, status: AppStatus) => STATUS_TITLE[status](event);
export const replyTitle = (event: string) => `Ответ по заявке на «${event}»`;
export const replyLine = (reply: string) => `Ответ организатора: ${reply}`;

/** Подсказка к новому статусу. */
export const STATUS_HINT: Partial<Record<AppStatus, string>> = {
  accepted: "Билет с QR-кодом — в разделе «Ивенты».",
  needs_info: "Организатор просит уточнить заявку: открой её в разделе «Ивенты» и исправь.",
  waitlist: "Если освободится место, статус изменится.",
};

/** Шаблон строки уведомления: ключ словаря с «#» и подстановки по порядку; null — строка не из этих шаблонов. */
export function noticeTemplate(line: string): { key: string; args: string[] } | null {
  const reply = /^Ответ организатора: ([\s\S]+)$/.exec(line);
  if (reply) return { key: "Ответ организатора: #", args: [reply[1]] };
  // Название ивента — от первой «до последней», после неё только слова шаблона (в них кавычек нет).
  const named = /^(Заявка на|Ответ по заявке на) «([\s\S]+)»([^«»]*)$/.exec(line);
  if (named) return { key: `${named[1]} «#»${named[3]}`, args: [named[2]] };
  return null;
}

/**
 * Перевод одной строки уведомления: строки с названием или ответом — шаблоном (подстановки как есть, переводчик
 * их не трогает), остальные (подсказки) — целиком. Нет перевода шаблона — исходная строка.
 */
export function localizeNoticeLine(line: string, tr: (s: string) => string): string {
  const t = noticeTemplate(line);
  if (!t) return tr(line);
  const out = tr(t.key);
  const parts = out.split("#");
  if (out === t.key || parts.length !== t.args.length + 1) return line;
  return parts.reduce((acc, p, i) => acc + (i ? t.args[i - 1] : "") + p, "");
}

/** Перевод текста уведомления по строкам (ответ организатора и подсказка — разными строками). */
export const localizeNotice = (text: string, tr: (s: string) => string) => text.split("\n").map((l) => localizeNoticeLine(l, tr)).join("\n");
