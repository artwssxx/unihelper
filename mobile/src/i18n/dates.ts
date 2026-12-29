import { getLang, type Lang } from "./index";

// Даты на языке приложения: ru-RU / uz-Latn-UZ / en-GB через Intl. В Hermes (движок JS на телефоне)
// узбекской или английской локали может не оказаться — тогда собираем подпись сами по тем же образцам, что у ICU:
// «14-dekabr», «dekabr, 2026», «dushanba, 14-dekabr» / «14 December», «December 2026», «Monday 14 December».

const LOCALE: Record<Lang, string> = { ru: "ru-RU", uz: "uz-Latn-UZ", en: "en-GB" };
export const localeOf = (l: Lang = getLang()) => LOCALE[l];

const LONG: Record<Lang, string[]> = {
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const SHORT: Record<Lang, string[]> = {
  ru: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  uz: ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const WEEKDAY: Record<Lang, string[]> = {
  ru: ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"],
  uz: ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
const WD_SHORT: Record<Lang, string[]> = {
  ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
  uz: ["yak", "dush", "sesh", "chor", "pay", "jum", "shan"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

/** Короткий месяц (0–11) и день недели (0 = воскресенье) — для бейджей дат. */
export const monthShort = (m: number, l: Lang = getLang()) => SHORT[l][m] ?? "";
export const weekdayShort = (d: number, l: Lang = getLang()) => WD_SHORT[l][d] ?? "";

const supported: Partial<Record<Lang, boolean>> = {};
/** Есть ли в Intl телефона нужная локаль (проверяем один раз по названию января). */
function intlOk(l: Lang): boolean {
  if (supported[l] == null) {
    try {
      const s = new Intl.DateTimeFormat(LOCALE[l], { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 15)));
      supported[l] = s.toLowerCase().includes(LONG[l][0].toLowerCase().slice(0, 5));
    } catch {
      supported[l] = false;
    }
  }
  return supported[l]!;
}

type Parts = { y: number; m: number; d: number; wd: number; h: number };
/** Части даты в нужном часовом поясе без локалей: Ташкент — UTC+5 круглый год, остальное — через formatToParts. */
function partsOf(date: Date, tz?: string): Parts {
  const shift = tz === "Asia/Tashkent" ? 5 * 3_600_000 : tz === "UTC" ? 0 : null;
  if (shift != null) {
    const x = new Date(date.getTime() + shift);
    return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), wd: x.getUTCDay(), h: x.getUTCHours() };
  }
  if (tz) {
    try {
      const p = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(date).map((x) => [x.type, x.value]),
      );
      const y = Number(p.year), m = Number(p.month) - 1, d = Number(p.day);
      return { y, m, d, wd: new Date(Date.UTC(y, m, d)).getUTCDay(), h: Number(p.hour) % 24 };
    } catch {}
  }
  return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate(), wd: date.getDay(), h: date.getHours() };
}

/** Подпись без Intl для uz/en — те же сочетания полей, что встречаются в приложении. */
function manual(date: Date, o: Intl.DateTimeFormatOptions, l: Lang): string {
  const p = partsOf(date, o.timeZone);
  if (o.hour && !o.day && !o.month) return String(p.h);
  const mon = o.month === "short" ? SHORT[l][p.m] : o.month ? LONG[l][p.m] : "";
  const day = o.day ? String(p.d) : "";
  const wd = o.weekday ? (o.weekday === "long" ? WEEKDAY[l][p.wd] : WD_SHORT[l][p.wd]) : "";
  const year = o.year ? String(p.y) : "";
  if (l === "uz") {
    const dm = day && mon ? `${day}-${mon}` : day || mon;
    const withYear = year ? (dm ? `${dm}, ${year}` : year) : dm;
    return wd ? `${wd}, ${withYear}` : withYear;
  }
  const dm = [day, mon, year].filter(Boolean).join(" ");
  return wd ? `${wd} ${dm}`.trim() : dm;
}

/** Дата на языке приложения. По умолчанию — по Ташкенту, как всё в UniHelper. */
export function fmtDate(value: string | number | Date, opts: Intl.DateTimeFormatOptions, l: Lang = getLang()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const o: Intl.DateTimeFormatOptions = { timeZone: "Asia/Tashkent", ...opts };
  if (l !== "ru" && !intlOk(l)) return manual(date, o, l);
  try {
    return new Intl.DateTimeFormat(LOCALE[l], o).format(date);
  } catch {
    return l === "ru" ? date.toISOString().slice(0, 10) : manual(date, o, l);
  }
}

/** «Декабрь 2026 г.» / «Dekabr, 2026» / «December 2026» — как monthLabel из lib/roadmap.ts, но на языке приложения. */
export function monthLabel(iso: string, l: Lang = getLang()): string {
  const s = fmtDate(iso, { month: "long", year: "numeric" }, l);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
