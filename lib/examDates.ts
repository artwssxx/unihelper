// Официальные даты SAT (College Board, satsuite.collegeboard.org/sat/dates-deadlines): 2026–27 — подтверждённые,
// с дедлайнами регистрации; 2027–28 — «ожидаемые» (anticipated). Пересматривать раз в сезон.
export interface SatDate {
  date: string;
  /** Обычная регистрация до (23:59 по восточному времени США). */
  register?: string;
  anticipated?: boolean;
}

export const SAT_DATES: SatDate[] = [
  { date: "2026-10-03" }, { date: "2026-11-07" }, { date: "2026-12-05" },
  { date: "2027-03-06", register: "2027-02-19" }, { date: "2027-05-01", register: "2027-04-16" }, { date: "2027-06-05", register: "2027-05-21" },
  { date: "2027-08-28", anticipated: true }, { date: "2027-09-18", anticipated: true }, { date: "2027-10-09", anticipated: true },
  { date: "2027-11-06", anticipated: true }, { date: "2027-12-04", anticipated: true },
  { date: "2028-03-04", anticipated: true }, { date: "2028-05-06", anticipated: true }, { date: "2028-06-03", anticipated: true },
];
export const SAT_SOURCE = "https://satsuite.collegeboard.org/sat/dates-deadlines";
/** $68 + международный сбор $43 (тарифы до июня 2027). */
export const SAT_FEE = "$111 ($68 + международный сбор $43)";

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const ru = (iso: string, year = true) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}${year ? ` ${iso.slice(0, 4)}` : ""}`;

/** Ближайшие даты SAT после `fromIso` и не позже `untilIso` (максимум `n`); если в окне пусто — просто ближайшие. */
export function nextSatDates(fromIso: string, untilIso: string | null, n = 3): SatDate[] {
  const after = SAT_DATES.filter((d) => d.date > fromIso && (!d.register || d.register >= fromIso));
  const inWindow = untilIso ? after.filter((d) => d.date <= untilIso) : after;
  return (inWindow.length ? inWindow : after).slice(0, n);
}

/** «6 марта 2027 (регистрация до 19 февраля), 1 мая 2027 (…)»; ожидаемые даты помечены. */
export function satDatesText(dates: SatDate[]): string {
  return dates
    .map((d) => `${ru(d.date)}${d.register ? ` (регистрация до ${ru(d.register, false)})` : ""}${d.anticipated ? " — ожидаемая дата" : ""}`)
    .join(", ");
}
