import AsyncStorage from "@react-native-async-storage/async-storage";
import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { appRouteFor } from "@/lib/appRoutes";
import { pickAlerts, seenAlerts, type AlertNotice, type AlertState } from "@/lib/noticeAlerts";
import { localizeNotice } from "@/lib/noticeText";
import { langReady, tr, trf } from "~/i18n";
import { api } from "./data";
import { getReminderSettings, reminderPermission } from "./reminders";
import { supabase } from "./supabase";

// Уведомления аккаунта в шторке телефона без push-сервера: раз в ~30 минут (WorkManager на Android, когда есть сеть
// и заряд) приложение в фоне спрашивает GET /api/notifications и показывает то, что пришло после прошлого просмотра.
// Что показывать — lib/noticeAlerts.ts (с тестами). Задача объявляется при загрузке модуля — его импортирует
// корневой app/_layout.tsx, чтобы фоновый запуск без интерфейса её нашёл.

const TASK = "uh-notices";
const KEY = "uh-notice-alerts";
const CHANNEL = "account";

async function loadState(): Promise<AlertState> {
  try {
    const s = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as AlertState | null;
    return s && Array.isArray(s.known) ? s : { since: null, known: [] };
  } catch { return { since: null, known: [] }; }
}
const saveState = (s: AlertState) => AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});

/** Список открыт в приложении (колокольчик, экран уведомлений) — увиденное в шторку не повторяем. */
export async function noticesSeen(items: AlertNotice[]) {
  if (Platform.OS === "web") return;
  await saveState(seenAlerts(items, await loadState()));
}

/** Выход из аккаунта: следующий аккаунт начинает с чистого листа (его старые уведомления в шторку не пойдут). */
export const resetNoticeAlerts = () => AsyncStorage.removeItem(KEY).catch(() => {});

/** Одна проверка: новые уведомления → в шторку на языке приложения (название ивента и ответ — как написаны). */
export async function checkNotices(): Promise<number> {
  if (Platform.OS === "web") return 0;
  if (!(await getReminderSettings()).notices || (await reminderPermission()) !== "granted") return 0;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return 0;
  const r = await api("/api/notifications", { headers: { "cache-control": "no-store" } });
  if (!r.ok) return 0;
  const j = (await r.json().catch(() => null)) as { items?: AlertNotice[] } | null;
  if (!j?.items) return 0;
  const { show, more, next } = pickAlerts(j.items, await loadState());
  await saveState(next);
  if (!show.length) return 0;
  await langReady;
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: tr("Ответы организаторов"), importance: AndroidImportance.HIGH, lightColor: "#ee7f4f" });
  for (const n of show) {
    const url = appRouteFor(n.link) ?? "/notifications";
    await Notifications.scheduleNotificationAsync({
      identifier: `notice-${n.id}`,
      content: { title: localizeNotice(n.title, tr), body: n.body ? localizeNotice(n.body, tr) : undefined, data: { url } },
      trigger: { channelId: CHANNEL },
    });
  }
  if (more > 0) {
    await Notifications.scheduleNotificationAsync({
      identifier: `notice-more-${next.since ?? ""}`,
      content: { title: trf("Ещё уведомлений: #", more), body: tr("Открой UniHelper, чтобы посмотреть все."), data: { url: "/notifications" } },
      trigger: { channelId: CHANNEL },
    });
  }
  return show.length;
}

TaskManager.defineTask(TASK, async () => {
  try {
    await checkNotices();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Включить или снять фоновую проверку: нужна, только если вошёл, разрешил уведомления и не выключил их в «Ещё». */
export async function syncNoticeTask(signedIn: boolean): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const want = signedIn && (await getReminderSettings()).notices && (await reminderPermission()) === "granted"
      && (await BackgroundTask.getStatusAsync()) === BackgroundTask.BackgroundTaskStatus.Available;
    const has = await TaskManager.isTaskRegisteredAsync(TASK);
    if (want && !has) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 30 });
    if (!want && has) await BackgroundTask.unregisterTaskAsync(TASK);
  } catch {}
}
