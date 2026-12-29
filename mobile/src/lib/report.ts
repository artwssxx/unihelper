import Constants from "expo-constants";
import { Platform } from "react-native";
import { REPORT_LIMITS, scrubReport, scrubScreen } from "@/lib/appReport";
import { SITE } from "./config";

// Ошибки приложения → /api/app/report: версия, экран-маршрут, текст и стек ошибки — без пользователя и личных данных
// (чистится здесь и ещё раз на сервере). Одна и та же ошибка — один раз за запуск, не больше 10 отчётов за запуск.

let screen = "/";
const sent = new Set<string>();
export const setReportScreen = (path: string) => { screen = path; };

export function report(e: unknown, fatal = false) {
  try {
    const err = e instanceof Error ? e : new Error(typeof e === "string" ? e : JSON.stringify(e));
    const message = scrubReport(`${err.name}: ${err.message}`, REPORT_LIMITS.message);
    const key = message + screen;
    if (__DEV__ || sent.has(key) || sent.size >= 10) return;
    sent.add(key);
    fetch(`${SITE}/api/app/report`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        version: Constants.expoConfig?.version ?? "", platform: Platform.OS, screen: scrubScreen(screen), fatal,
        message, stack: scrubReport(err.stack ?? "", REPORT_LIMITS.stack),
      }),
    }).catch(() => {});
  } catch {}
}

let installed = false;
/** Перехват необработанных ошибок JS (и отклонённых промисов в Hermes) — отчёт, затем обычная обработка. */
export function installReporting() {
  if (installed) return;
  installed = true;
  const EU = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (EU) {
    const prev = EU.getGlobalHandler();
    EU.setGlobalHandler((e, fatal) => { report(e, !!fatal); prev(e, fatal); });
  }
  const H = (globalThis as { HermesInternal?: { enablePromiseRejectionTracker?: (o: object) => void } }).HermesInternal;
  if (!__DEV__ && H?.enablePromiseRejectionTracker) {
    H.enablePromiseRejectionTracker({ allRejections: true, onUnhandled: (_id: number, e: unknown) => report(e, false), onHandled: () => {} });
  }
}
