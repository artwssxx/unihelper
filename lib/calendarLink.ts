// «Добавить в календарь» для ивента без разрешений на календарь телефона: ссылка-шаблон Google Календаря.
// На Android её открывает приложение Календаря (или сайт), ученик сам проверяет и сохраняет событие.
// Время — по Ташкенту, как у ивентов (lib/content/events.ts → eventWhen). Чистая функция с тестами.
import { eventWhen, type EventItem } from "@/lib/content/events";

type CalEvent = Pick<EventItem, "title" | "startsAt" | "noTime" | "endDate" | "endTime" | "location">;

const DAY = 86400_000;
/** «2026-12-31» → «20261231». */
const ymd = (date: string) => date.replace(/-/g, "");
/** Следующий день: у событий «на весь день» конец не включается. */
const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
/** Дата и время по Ташкенту → «20261231T050000Z» (UTC). */
const utc = (date: string, time: string) => new Date(`${date}T${time}:00+05:00`).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Интервал для календаря: «весь день» (YYYYMMDD/YYYYMMDD) или время в UTC; без даты — null. */
export function calendarDates(e: CalEvent): string | null {
  const w = eventWhen(e);
  if (!w.date) return null;
  const last = w.endDate ?? w.date;
  if (!w.time) return `${ymd(w.date)}/${ymd(nextDay(last))}`;
  const start = utc(w.date, w.time);
  // Конец: своё время окончания (в последний день); без него — два часа, но не позже конца дня.
  let end = w.endTime ? utc(last, w.endTime) : null;
  if (!end || end <= start) {
    const plus2 = Date.parse(`${w.date}T${w.time}:00+05:00`) + 2 * 3600_000;
    end = new Date(Math.min(plus2, Date.parse(`${last}T23:59:00+05:00`))).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }
  return `${start}/${end}`;
}

/** Ссылка «Добавить в Google Календарь»; details — описание и ссылка на ивент. Без даты — null (добавлять нечего). */
export function calendarUrl(e: CalEvent, details = ""): string | null {
  const dates = calendarDates(e);
  if (!dates) return null;
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title.slice(0, 200), dates, ctz: "Asia/Tashkent" });
  if (details) q.set("details", details.slice(0, 1500));
  if (e.location?.trim()) q.set("location", e.location.trim().slice(0, 200));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
