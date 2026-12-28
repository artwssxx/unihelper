import { eventEndMs, eventWhen, hasDate, type EventItem } from "@/lib/content/events";
import { tashToday } from "@/lib/eventWhen";

// Подписи дат для карточек приложения (всё по Ташкенту, как на сайте).

const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
type WhenFields = Pick<EventItem, "startsAt" | "noTime" | "endDate" | "endTime">;

/** Бейдж даты: «12» + «дек», многодневный — «12–13»; без даты — null. */
export function dateBadge(e: WhenFields): { day: string; mon: string; wd: string } | null {
  const w = eventWhen(e);
  if (!w.date) return null;
  const [, m, d] = w.date.split("-").map(Number);
  const wd = WD[new Date(`${w.date}T12:00:00Z`).getUTCDay()];
  if (w.endDate) {
    const [, m2, d2] = w.endDate.split("-").map(Number);
    return m2 === m ? { day: `${d}–${d2}`, mon: MON[m - 1], wd } : { day: `${d}.${m}–${d2}.${m2}`, mon: "", wd };
  }
  return { day: String(d), mon: MON[m - 1], wd };
}

export const plural = (n: number, one: string, few: string, many: string) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export type Phase = "tba" | "upcoming" | "live" | "past";
/** Где ивент во времени и короткая подпись: «через 5 дней», «завтра», «идёт сейчас», «прошёл». */
export function eventPhase(e: WhenFields, now = new Date()): { phase: Phase; label: string; days: number | null } {
  if (!hasDate(e)) return { phase: "tba", label: "дата уточняется", days: null };
  const end = eventEndMs(e) ?? Infinity;
  if (end < now.getTime()) return { phase: "past", label: "прошёл", days: null };
  const start = eventWhen(e).date;
  const days = dayDiff(tashToday(now), start);
  if (days <= 0) return { phase: "live", label: Date.parse(e.startsAt) <= now.getTime() ? "идёт сейчас" : "сегодня", days: 0 };
  if (days === 1) return { phase: "upcoming", label: "завтра", days };
  return { phase: "upcoming", label: `через ${days} ${plural(days, "день", "дня", "дней")}`, days };
}

export const isExample = (e: Pick<EventItem, "organizer">) => e.organizer.startsWith("[Пример]");
