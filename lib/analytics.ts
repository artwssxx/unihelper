// Аналитика: своя (первая сторона, /api/analytics/collect → Метрика в админке) и Google Analytics 4, если задан
// NEXT_PUBLIC_GA_ID. Посещения страниц и время на странице считаем всегда, но обезличенно: без cookies, со случайным
// ID сеанса на вкладку. ID посетителя (localStorage), cookies GA и события продукта — только после согласия.
// Рекламные функции Google выключены всегда: пользователи — в основном несовершеннолетние.
import {
  AN_ENDPOINT, ID_RE, MAX_BATCH, MAX_DURATION_MS, SESSION_IDLE_MS, deviceClass, isUntracked, nextSession, parseUtm,
  randomId, referrerHost, sanitizePath, type AnKind, type Platform, type Utm,
} from "./analyticsCore";

export { isUntracked, sanitizePath } from "./analyticsCore";

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";
const KEY = "uh-consent";
const VISITOR_KEY = "uh-an-v";
const SESSION_KEY = "uh-an-s";

export type Consent = "granted" | "denied" | null;

export function getConsent(): Consent {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function setConsent(v: "granted" | "denied") {
  try {
    localStorage.setItem(KEY, v);
    // Отказ — забываем ID посетителя: дальше только обезличенные посещения.
    if (v === "denied") localStorage.removeItem(VISITOR_KEY);
  } catch {}
  window.dispatchEvent(new CustomEvent("uh-consent", { detail: v }));
}

/** Открыть плашку согласия снова (ссылка «Настройки аналитики»). */
export function openConsent() {
  window.dispatchEvent(new CustomEvent("uh-consent-open"));
}

type Gtag = (...args: unknown[]) => void;
const gtagFn = (): Gtag | null => {
  if (typeof window === "undefined" || !GA_ID) return null;
  return (window as unknown as { gtag?: Gtag }).gtag ?? null;
};

// ——— Своя аналитика: очередь событий, пачки в свободное время, время на странице ———

type Props = Record<string, string | number | boolean>;
type Queued = { kind: AnKind; name?: string; path: string; at: number; duration?: number; props?: Props };
type Session = { id: string; last: number; ref: string; utm: Utm };

const queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
/** Текущая страница: накопленное время на виду и с какого момента она видна (null — вкладка скрыта). */
let page: { path: string; acc: number; since: number | null } | null = null;

function readSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    return s && typeof s.id === "string" ? s : null;
  } catch {
    return null;
  }
}

/** Сеанс вкладки: продолжается, пока нет перерыва больше 30 минут. Источник перехода — только у первого сеанса вкладки. */
function session(now: number): Session {
  const prev = readSession();
  const next = nextSession(prev, now);
  const s: Session = next.fresh
    ? { id: next.id, last: now, ref: prev ? "" : referrerHost(document.referrer, location.host), utm: parseUtm(location.search) }
    : { ...(prev as Session), last: now };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {}
  return s;
}

function visitor(): string | null {
  if (getConsent() !== "granted") return null;
  try {
    let v = localStorage.getItem(VISITOR_KEY);
    if (!v || !ID_RE.test(v)) {
      v = randomId();
      localStorage.setItem(VISITOR_KEY, v);
    }
    return v;
  } catch {
    return null;
  }
}

function platform(): Platform {
  try {
    if (document.documentElement.dataset.app === "1" || sessionStorage.getItem("uh-app") === "1") return "app";
    if (sessionStorage.getItem("uh-tg") === "1") return "tg";
  } catch {}
  return "web";
}

function lang(): string {
  try {
    const l = localStorage.getItem("uh-lang");
    return l === "uz" || l === "en" ? l : "ru";
  } catch {
    return "ru";
  }
}

function send(beacon: boolean) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!queue.length) return;
  const now = Date.now();
  const s = session(now);
  while (queue.length) {
    const items = queue.splice(0, MAX_BATCH);
    const body = JSON.stringify({
      v: 1,
      session: s.id,
      visitor: visitor(),
      platform: platform(),
      device: deviceClass(navigator.userAgent, window.innerWidth),
      lang: lang(),
      theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      referrer: s.ref,
      utm: s.utm,
      events: items.map((e) => ({
        kind: e.kind,
        ...(e.name ? { name: e.name } : {}),
        path: e.path,
        ago: Math.max(0, now - e.at),
        ...(e.duration != null ? { duration: e.duration } : {}),
        ...(e.props ? { props: e.props } : {}),
      })),
    });
    let sent = false;
    if (beacon && typeof navigator.sendBeacon === "function") {
      try {
        sent = navigator.sendBeacon(AN_ENDPOINT, new Blob([body], { type: "text/plain" }));
      } catch {}
    }
    if (!sent) fetch(AN_ENDPOINT, { method: "POST", body, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
  }
}

/** Отправка пачкой в свободное время: не чаще раза в несколько секунд и не мешая отрисовке. */
function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => send(false), { timeout: 3000 });
    else send(false);
  }, 4000);
}

function enqueue(e: Queued) {
  if (typeof window === "undefined") return;
  queue.push(e);
  if (queue.length >= MAX_BATCH) send(false);
  else schedule();
}

/** Время на виду с прошлой записи — в событие leave/heartbeat (меньше секунды не пишем). */
function emitTime(kind: "leave" | "heartbeat", now: number) {
  if (!page) return;
  if (page.since != null) {
    page.acc += now - page.since;
    page.since = now;
  }
  const d = Math.round(Math.min(page.acc, MAX_DURATION_MS));
  page.acc = 0;
  if (d >= 1000) enqueue({ kind, path: page.path, at: now, duration: d });
}

const visible = () => document.visibilityState === "visible";

/** Слушатели видимости и ухода со страницы — один раз на вкладку (зовёт components/Analytics.tsx). */
export function startCollector() {
  if (started || typeof window === "undefined") return;
  started = true;
  // Сеанс и источник (referrer, utm) — сразу по адресу входа, пока страница не сменила адрес.
  session(Date.now());
  document.addEventListener("visibilitychange", () => {
    const now = Date.now();
    if (!page) return;
    if (!visible()) {
      emitTime("heartbeat", now);
      page.since = null;
      send(true);
    } else {
      // Вернулся после долгого перерыва — это новый сеанс: начинаем его с посещения текущей страницы.
      const prev = readSession();
      if (!prev || now - prev.last > SESSION_IDLE_MS) enqueue({ kind: "page", path: page.path, at: now });
      page.since = now;
    }
  });
  window.addEventListener("pagehide", () => {
    emitTime("leave", Date.now());
    send(true);
  });
  // Длинное чтение без переходов: запись о времени раз в 5 минут, чтобы оно не потерялось при закрытии без событий.
  setInterval(() => {
    const now = Date.now();
    if (page && page.since != null && page.acc + (now - page.since) >= 5 * 60_000) emitTime("heartbeat", now);
  }, 60_000);
}

/** Посещение страницы — отправляется всегда (обезличенно, если согласия нет). */
export function pageView(path: string) {
  if (typeof window === "undefined" || isUntracked(path)) return;
  const clean = sanitizePath(path);
  const now = Date.now();
  emitTime("leave", now);
  page = { path: clean, acc: 0, since: visible() ? now : null };
  enqueue({ kind: "page", path: clean, at: now });
  const g = gtagFn();
  if (g) g("event", "page_view", { page_path: clean, page_location: `${location.origin}${clean}`, page_title: document.title });
}

type Params = Record<string, string | number | boolean | undefined>;

/** Событие продукта — только с согласия. Параметры только обезличенные: тип экзамена, режим, способ входа. */
export function track(event: string, params: Params = {}) {
  if (typeof window === "undefined" || getConsent() !== "granted" || isUntracked(location.pathname)) return;
  const props: Props = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined) props[k] = v;
  enqueue({ kind: "event", name: event, path: sanitizePath(location.pathname), at: Date.now(), props });
  const g = gtagFn();
  if (g) g("event", event, params);
}
