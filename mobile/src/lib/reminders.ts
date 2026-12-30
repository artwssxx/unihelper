import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import type { EventItem } from "@/lib/content/events";
import { DEFAULT_REMINDERS, planReminders, type ReminderSettings } from "@/lib/appReminders";
import { studyDay } from "@/lib/flashcards";
import { practiceWithPending } from "~/features/flashcards/practice";
import { buildRoadmap, effectiveStatus } from "@/lib/roadmap";
import { getCoins } from "./coins";
import { getDataState } from "./data";
import { tr } from "~/i18n";

// Локальные напоминания (без сервера и push-ключей): ивенты, на которые записан ученик, серия UniCoins, шаги плана.
// План пересчитывается при каждом обновлении данных: старые напоминания снимаются, ставятся новые (lib/appReminders.ts).

const KEY = "uh-reminders";
const CHANNEL = "reminders";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

export async function getReminderSettings(): Promise<ReminderSettings> {
  try { return { ...DEFAULT_REMINDERS, ...JSON.parse((await AsyncStorage.getItem(KEY)) ?? "{}") }; } catch { return DEFAULT_REMINDERS; }
}

export async function setReminderSettings(s: ReminderSettings) {
  await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
  syncReminders().catch(() => {});
}

export type Perm = "granted" | "denied" | "undetermined";
export async function reminderPermission(): Promise<Perm> {
  if (Platform.OS === "web") return "denied";
  const p = await Notifications.getPermissionsAsync().catch(() => null);
  return p?.granted ? "granted" : p?.canAskAgain === false ? "denied" : "undetermined";
}

export async function askReminderPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  // На Android 13+ окно разрешения появляется только после создания канала.
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: tr("Напоминания"), importance: AndroidImportance.DEFAULT, lightColor: "#ee7f4f" }).catch(() => {});
  const p = await Notifications.requestPermissionsAsync().catch(() => null);
  if (p?.granted) syncReminders().catch(() => {});
  return Boolean(p?.granted);
}

let syncing: Promise<void> | null = null;
export function syncReminders(): Promise<void> {
  if (Platform.OS === "web") return Promise.resolve();
  syncing ??= (async () => {
    try {
      if ((await reminderPermission()) !== "granted") return;
      const { me, content } = getDataState();
      if (!me) return;
      const settings = await getReminderSettings();
      const regs = (me.data as { events?: Record<string, { status?: string }> }).events ?? {};
      const registered = Object.entries(regs).filter(([, r]) => r?.status === "registered").map(([id]) => id);
      const done = me.data.roadmap ?? {};
      const steps = me.data.profile && content
        ? buildRoadmap(me.data.profile, me.data.myPrograms ?? [], new Date(), content.programs)
          .filter((it) => effectiveStatus(it, done[it.id]) !== "done")
          .map((it) => ({ id: it.id, title: it.title, due: String(it.due) }))
        : [];
      const coins = getCoins();
      // Повторение: сроки карточек (FSRS) и ошибок из моков; сегодня уже повторял — сегодня не напоминаем.
      const sr = practiceWithPending(me.data as Record<string, unknown>, me.user.id);
      const today = studyDay(new Date());
      const due = {
        flash: Object.values(sr.flash ?? {}).map((p) => p.dueAt ?? ""),
        mistakes: (sr.cards ?? []).map((c) => c.dueAt ?? ""),
        reviewedToday: (sr.flashDays?.[today]?.n ?? 0) > 0 || (sr.cards ?? []).some((c) => Boolean(c.lastReviewAt) && studyDay(new Date(c.lastReviewAt as string)) === today),
      };
      const plan = planReminders({
        now: Date.now(), settings, registered, steps,
        events: ((content?.events ?? []) as EventItem[]).map((e) => ({ id: e.id, title: e.title, startsAt: e.startsAt, noTime: e.noTime, location: e.location })),
        checkedInToday: Boolean(coins?.checkedInToday), streak: coins?.streak ?? 0, due,
      });
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: tr("Напоминания"), importance: AndroidImportance.DEFAULT, lightColor: "#ee7f4f" });
      // Снимаем только свои напоминания: сигналы идущего таймера учёбы (study-timer-*) остаются.
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(scheduled.filter((n) => !n.identifier.startsWith("study-timer")).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
      for (const r of plan) {
        await Notifications.scheduleNotificationAsync({
          identifier: r.id,
          content: { title: tr(r.title), body: tr(r.body), data: { url: r.url } }, // тексты — на языке приложения
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at), channelId: CHANNEL },
        });
      }
    } catch {} finally { syncing = null; }
  })();
  return syncing;
}

/** Нажатие на напоминание открывает нужный экран (и при холодном старте). */
export function useReminderTaps(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === "web") return;
    const go = (url: unknown) => { if (typeof url === "string" && /^\/[a-z]/.test(url)) setTimeout(() => router.push(url as Href), 300); };
    Notifications.getLastNotificationResponseAsync().then((r) => r && go(r.notification.request.content.data?.url)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => go(r.notification.request.content.data?.url));
    return () => sub.remove();
  }, [enabled]);
}

export function useReminderPermission(): [Perm | null, () => Promise<void>] {
  const [p, setP] = useState<Perm | null>(null);
  useEffect(() => { reminderPermission().then(setP); }, []);
  return [p, async () => { await askReminderPermission(); setP(await reminderPermission()); }];
}
