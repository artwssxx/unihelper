// Отметка присутствия на ивенте: QR билета ученика открывает бота с /start ci_<билет>.
// Без серверных зависимостей — используется и на странице ивентов в браузере, и в боте.

const TICKET = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ссылка для QR билета: камера телефона открывает бота, организатор отмечает присутствие. */
export function checkinLink(botUsername: string, ticket: string): string {
  return `https://t.me/${botUsername.replace(/^@/, "")}?start=ci_${ticket}`;
}

/** «ci_<uuid>» → билет; всё остальное — null (обычный /start, привязка аккаунта). */
export function checkinTicket(arg: string | null | undefined): string | null {
  const m = arg?.trim().match(/^ci_(.+)$/);
  return m && TICKET.test(m[1]) ? m[1].toLowerCase() : null;
}
