import { router, type Href } from "expo-router";
import { Platform, ToastAndroid } from "react-native";
import { showToast } from "~/ui/Toast";
import { dayName } from "@/lib/communityView";
import { tr } from "~/i18n";
import { fmtDate } from "~/i18n/dates";

// Подписи времени, склонения и переходы раздела «Комьюнити».

export const go = (path: string) => router.push(path as Href);
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/community" as Href));

export const plural = (n: number, forms: [string, string, string]) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return forms[a > 10 && a < 20 ? 2 : b > 1 && b < 5 ? 1 : b === 1 ? 0 : 2];
};

/** «только что», «5 мин назад», «3 ч назад», «2 дн назад», дальше — дата (как timeAgo на сайте). */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return "";
  if (s < 60) return "только что";
  if (s < 3600) return `${Math.floor(s / 60)} мин назад`;
  if (s < 86400) return `${Math.floor(s / 3600)} ч назад`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} дн назад`;
  return fmtDate(iso, { day: "numeric", month: "short" });
}

/** Время в списке чатов: сегодня — часы, на неделе — «2 дн назад», раньше — дата. */
export function chatTime(iso: string, now = Date.now()): string {
  const s = (now - Date.parse(iso)) / 1000;
  if (!Number.isFinite(s)) return "";
  if (s < 86400 && dayName(dayOf(iso), now) === "Сегодня") return clock(iso);
  return timeAgo(iso, now);
}

export const clock = (iso: string) => fmtDate(iso, { hour: "2-digit", minute: "2-digit" });

const dayOf = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 10);

/** Разделитель дня в чате: «Сегодня», «Вчера», «12 декабря». */
export function dayLabel(day: string): string {
  const n = dayName(day);
  if (n) return n;
  const sameYear = day.slice(0, 4) === new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 4);
  return fmtDate(`${day}T12:00:00+05:00`, sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
}

/** Короткое сообщение: Android — системный тост внизу; iOS — плашка приложения (~/ui/Toast, ToastHost в корневом layout). */
export function toast(text: string) {
  if (Platform.OS === "android") ToastAndroid.show(tr(text), ToastAndroid.SHORT);
  else showToast(tr(text));
}
