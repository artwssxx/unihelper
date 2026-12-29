import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import { SESSION_IDLE_MS, cleanProps, isEventName, sanitizePath, type EventName } from "@/lib/analyticsCore";
import { siteEquivalent } from "@/lib/appRoutes";
import { SITE } from "./config";

// Метрика приложения — в ту же аналитику, что у сайта (/api/analytics/collect), по тем же правилам:
// обезличенные просмотры экранов и время на них — всегда (сеанс — случайный ID, без пользователя);
// ID посетителя и события функций — только с согласия («Ещё» → «Помогать улучшать UniHelper»).
// Экраны приложения переводятся в адреса сайта (siteEquivalent), чтобы в «Метрике» функция считалась вместе.

const CONSENT = "uh-consent";
const VISITOR = "uh-visitor";
const SESSION = "uh-analytics-session";
const QUEUE = "uh-analytics-q";

type Ev = { kind: "page" | "leave" | "event"; path: string; at: number; duration?: number; name?: string; props?: Record<string, string | number | boolean> };
let consent: "granted" | "denied" | null = null;
let visitor: string | null = null;
let session: { id: string; last: number } | null = null;
let queue: Ev[] = [];
let ctx = { lang: "ru", theme: "dark" as "dark" | "light" };
let page: { path: string; since: number } | null = null;
let ready: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const rid = () => Array.from({ length: 22 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[Math.floor(Math.random() * 64)]).join("");

function init(): Promise<void> {
  ready ??= (async () => {
    try {
      const [[, c], [, v], [, s], [, q]] = await AsyncStorage.multiGet([CONSENT, VISITOR, SESSION, QUEUE]);
      consent = c === "granted" || c === "denied" ? c : null;
      visitor = consent === "granted" ? v : null;
      session = s ? JSON.parse(s) : null;
      queue = q ? (JSON.parse(q) as Ev[]).slice(-200) : [];
    } catch {}
    timer ??= setInterval(() => { void flush(); }, 30_000);
    AppState.addEventListener("change", (st) => {
      if (st === "active") { if (page) page.since = Date.now(); }
      else { closePage(); void flush(); }
    });
  })();
  return ready;
}

function touchSession(now: number) {
  if (!session || now - session.last > SESSION_IDLE_MS) session = { id: rid(), last: now };
  session.last = now;
  AsyncStorage.setItem(SESSION, JSON.stringify(session)).catch(() => {});
}

function push(e: Ev) {
  queue.push(e);
  if (queue.length > 200) queue = queue.slice(-200);
  AsyncStorage.setItem(QUEUE, JSON.stringify(queue)).catch(() => {});
}

function closePage() {
  if (!page) return;
  const d = Date.now() - page.since;
  if (d >= 1000) push({ kind: "leave", path: page.path, at: Date.now(), duration: Math.min(d, SESSION_IDLE_MS) });
  page.since = Date.now();
}

/** Новый экран (из корневого layout при смене маршрута). */
export async function trackScreen(appPath: string) {
  if (Platform.OS === "web") return;
  await init();
  const path = sanitizePath(siteEquivalent(appPath));
  if (page?.path === path) return;
  closePage();
  const now = Date.now();
  touchSession(now);
  page = { path, since: now };
  push({ kind: "page", path, at: now });
}

/** Событие функции — только с согласия; имена и параметры — из белого списка сайта. */
export async function track(name: EventName, props?: Record<string, unknown>) {
  if (Platform.OS === "web") return;
  await init();
  if (consent !== "granted" || !isEventName(name)) return;
  touchSession(Date.now());
  push({ kind: "event", name, path: page?.path ?? "/dashboard", at: Date.now(), props: cleanProps(props ?? {}) });
}

export function setAnalyticsContext(c: Partial<typeof ctx>) { ctx = { ...ctx, ...c }; }

export async function getConsent() { await init(); return consent; }

export async function setConsent(v: "granted" | "denied") {
  await init();
  consent = v;
  await AsyncStorage.setItem(CONSENT, v).catch(() => {});
  if (v === "granted") {
    visitor = (await AsyncStorage.getItem(VISITOR).catch(() => null)) || rid();
    await AsyncStorage.setItem(VISITOR, visitor).catch(() => {});
  } else {
    visitor = null;
    await AsyncStorage.removeItem(VISITOR).catch(() => {});
    queue = queue.filter((e) => e.kind !== "event");
  }
}

let sending = false;
async function flush() {
  if (sending || !queue.length || !session) return;
  sending = true;
  const batch = queue.slice(0, 50);
  const now = Date.now();
  try {
    const r = await fetch(`${SITE}/api/analytics/collect`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        v: 1, session: session.id, visitor: consent === "granted" ? visitor : null,
        platform: "app", device: "mobile", lang: ctx.lang, theme: ctx.theme, referrer: "", utm: { source: "", medium: "", campaign: "" },
        events: batch.map((e) => ({
          kind: e.kind, path: e.path, ago: Math.max(0, now - e.at),
          ...(e.duration ? { duration: e.duration } : {}), ...(e.name ? { name: e.name, props: e.props ?? {} } : {}),
        })),
      }),
    });
    // Принято или отклонено как неверное — убираем из очереди; сбой сети/сервера — повторим позже.
    if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429)) {
      queue = queue.slice(batch.length);
      AsyncStorage.setItem(QUEUE, JSON.stringify(queue)).catch(() => {});
    }
  } catch {} finally { sending = false; }
}
