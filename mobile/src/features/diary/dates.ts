import { shiftIso } from "@/lib/diary";

// Подписи дат дневника. Даты дневника — «YYYY-MM-DD» по местному времени телефона (как на сайте: lib/diary.ts).
// Названия дней и месяцев — своими списками: одинаково на любом телефоне, без зависимости от Intl в Hermes.

const WD_SHORT = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const WD_LONG = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export const parseIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const weekdayOf = (iso: string) => parseIso(iso).getDay();
export const wdShort = (iso: string) => WD_SHORT[weekdayOf(iso)];
export const dayNum = (iso: string) => Number(iso.slice(8, 10));

/** «29 декабря». */
export const dayMonth = (iso: string) => { const d = parseIso(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
/** «29 дек». */
export const dayMonthShort = (iso: string) => { const d = parseIso(iso); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
/** «вторник, 29 декабря». */
export const dayLong = (iso: string) => `${WD_LONG[weekdayOf(iso)]}, ${dayMonth(iso)}`;

/** «Сегодня», «Завтра», «Вчера» или null. */
export function relDay(iso: string, today: string): string | null {
  if (iso === today) return "Сегодня";
  if (iso === shiftIso(today, 1)) return "Завтра";
  if (iso === shiftIso(today, -1)) return "Вчера";
  return null;
}

/** Понедельник недели этой даты. */
export const mondayOf = (iso: string) => shiftIso(iso, -((weekdayOf(iso) + 6) % 7));

/** Когда обновлён снимок: «только что», «12 мин назад», «3 ч назад», «12 декабря». */
export function agoText(at: string, now = Date.now()): string {
  const ms = Date.parse(at);
  if (!Number.isFinite(ms)) return "—";
  const min = Math.round((now - ms) / 60_000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин назад`;
  if (min < 1440) return `${Math.round(min / 60)} ч назад`;
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** «08:30» → минуты от полуночи (для «идёт сейчас»). */
export function minutesOf(hhmm: string | null): number | null {
  const m = hhmm?.match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
