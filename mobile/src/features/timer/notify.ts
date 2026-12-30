import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";
import { remainingMs, type TimerState } from "@/lib/studyTimer";
import { tr, trf } from "~/i18n";
import { reminderPermission } from "~/lib/reminders";

// Сигнал конца фазы, когда приложение закрыто: локальные уведомления на момент конца фокуса и перерыва.
// Идентификаторы начинаются с study-timer — напоминания (lib/reminders.ts) их не снимают при пересчёте.
// Пауза, стоп и смена фазы — уведомления переставляются заново. Нажатие открывает /timer.

export const TIMER_ALERT_PREFIX = "study-timer";
const IDS = [`${TIMER_ALERT_PREFIX}-1`, `${TIMER_ALERT_PREFIX}-2`];
const CHANNEL = "study-timer";
const MIN = 60_000;

let chain: Promise<void> = Promise.resolve();

/** Переставить уведомления под текущее состояние таймера (по очереди — быстрые нажатия не путают порядок). */
export function syncTimerAlerts(s: TimerState | null): Promise<void> {
  if (Platform.OS === "web") return Promise.resolve();
  chain = chain.then(() => apply(s)).catch(() => {});
  return chain;
}

async function apply(s: TimerState | null) {
  await Promise.all(IDS.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  if (!s || s.runningSince == null) return;
  if ((await reminderPermission()) !== "granted") return;
  const now = Date.now();
  const end = now + remainingMs(s, now);
  const list: { at: number; title: string; body: string }[] =
    s.mode === "stopwatch"
      ? [{ at: end, title: tr("Секундомер остановлен"), body: tr("Он шёл 6 часов — записали 6 ч занятий.") }]
      : s.phase === "focus"
        ? [
          { at: end, title: tr("Помидор готов"), body: trf("Занятие записано. Перерыв — # мин.", s.breakMin) },
          { at: end + s.breakMin * MIN, title: tr("Перерыв закончился"), body: tr("Начнём следующий помидор?") },
        ]
        : [{ at: end, title: tr("Перерыв закончился"), body: tr("Начнём следующий помидор?") }];
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: tr("Таймер учёбы"), importance: AndroidImportance.HIGH, lightColor: "#ee7f4f", vibrationPattern: [0, 180, 80, 180] });
  for (const [i, n] of list.entries()) {
    if (n.at <= Date.now() + 1000) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: IDS[i],
      content: { title: n.title, body: n.body, data: { url: "/timer" } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(n.at), channelId: CHANNEL },
    });
  }
}
