// Своя аналитика (первая сторона): общие правила для браузера, сервера и приложения. Без зависимостей и без DOM.
// Что уходит: шаблон адреса без query, случайный ID сеанса (на вкладку), случайный ID посетителя — только с согласия,
// домен источника, utm-метки, класс устройства, платформа, язык, тема, время на странице и события продукта
// с короткими параметрами-кодами. Никаких имён, контактов, текстов, ID людей и IP.

export const AN_ENDPOINT = "/api/analytics/collect";

export const AN_KINDS = ["page", "event", "leave", "heartbeat"] as const;
export type AnKind = (typeof AN_KINDS)[number];
export const PLATFORMS = ["web", "app", "tg"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const DEVICES = ["mobile", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];
export const AN_LANGS = ["ru", "uz", "en"] as const;
export type AnLang = (typeof AN_LANGS)[number];

/** События продукта, которые принимает сборщик (вызовы track() в коде и в приложении). Новое событие — сначала сюда. */
export const EVENT_NAMES = [
  "login",
  "profile_complete",
  "demo_start",
  "mock_start",
  "mock_complete",
  "score_analyze",
  "speaking_start",
  "speaking_done",
  "interview_start",
  "interview_done",
  "ai_question",
  "lead_submit",
  "program_add",
  "essay_create",
  "essay_review",
  "essay_practice",
  "activity_add",
  "activity_grade",
  "app_review",
  "career_test",
  "review_start",
  "lesson_quiz",
  "flash_deck_create",
  "flash_day",
  "school_connect_open",
  "school_connect_done",
  "online_event_plan",
  "online_event_open",
  "event_join",
  "community_post",
  "community_message",
  "community_org_create",
  "friend_request",
  "friend_accept",
  "event_invite",
  "avatar_set",
  "portfolio_publish",
  "telegram_link_start",
  "pro_payment",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];
const EVENT_SET = new Set<string>(EVENT_NAMES);
export const isEventName = (n: string): n is EventName => EVENT_SET.has(n);

/** Ключи параметров событий. Значения — только числа, да/нет и короткие коды (см. cleanProps). */
export const PROP_KEYS = [
  "exam", "section", "mode", "part", "source", "method", "kind", "system", "template", "visibility",
  "program", "lesson", "major", "grade", "score", "band", "cards", "due", "ai", "typed", "event", "format",
] as const;
const PROP_SET = new Set<string>(PROP_KEYS);

export const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;
/** Сеанс заканчивается после 30 минут без действий (как в GA). */
export const SESSION_IDLE_MS = 30 * 60_000;
/** Одна запись о времени на странице — не больше 30 минут (дольше — копится следующей записью). */
export const MAX_DURATION_MS = 30 * 60_000;
export const MAX_BATCH = 50;
/** Насколько в прошлом может быть событие из очереди (приложение без сети копит до двух суток). */
export const MAX_AGO_MS = 2 * 86400_000;
export const MAX_PROPS = 8;

/** Случайный ID (22 символа base64url) — для сеанса и посетителя. Не связан ни с аккаунтом, ни с устройством. */
export function randomId(): string {
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Адрес страницы без личных данных: убираем query и хэш (там токены ссылок, ID чатов) и заменяем
 * динамические части пути шаблоном — имя в адресе портфолио, коды приглашений и сертификатов, ID попыток, колод.
 */
export function sanitizePath(path: string): string {
  let p = (path.split(/[?#]/)[0] || "/").trim();
  if (!p.startsWith("/")) p = `/${p}`;
  p = p
    .replace(/^\/p\/[^/]+/, "/p/[slug]")
    .replace(/^\/mocks\/result\/[^/]+/, "/mocks/result/[id]")
    .replace(/^\/community\/org\/[^/]+/, "/community/org/[id]")
    .replace(/^\/join\/[^/]+/, "/join/[code]")
    .replace(/^\/cert\/[^/]+/, "/cert/[code]")
    .replace(/^\/r\/[^/]+/, "/r/[code]")
    .replace(/^\/f\/[^/]+/, "/f/[code]")
    .replace(/^\/flashcards\/(?!new(?:\/|$))[^/]+/, "/flashcards/[id]")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]")
    // Длинные числа (Telegram ID, телефоны) — шаблоном.
    .replace(/\d{6,}/g, "[n]")
    .replace(/\/{2,}/g, "/");
  // Похожие на токен части пути (длинные, с заглавными буквами или без дефисов) — тоже. Адреса статей (строчные слова
  // через дефис) остаются как есть.
  p = p
    .split("/")
    .map((seg) => (seg.length >= 20 && /^[A-Za-z0-9_-]+$/.test(seg) && (/[A-Z_]/.test(seg) || !seg.includes("-")) ? "[id]" : seg))
    .join("/");
  if (p.length > 1) p = p.replace(/\/$/, "");
  return p.slice(0, 160) || "/";
}

/** Админку и служебные страницы (переходы со входа, мост приложения) не отслеживаем. */
export const isUntracked = (path: string) =>
  path.startsWith("/admin") || path.startsWith("/app-embed") || path.startsWith("/app-return") || path.startsWith("/auth/") || path.startsWith("/artdevstudio");

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_.:+-]{0,63}$/;

/** Значение-код: латиница, цифры и _.:+- без пробелов; не похоже на почту, телефон, Telegram ID или UUID. */
export function cleanCode(v: string): string | null {
  const s = v.trim();
  if (!CODE_RE.test(s) || UUID_RE.test(s) || /\d{6,}/.test(s)) return null;
  return s;
}

/** Параметры события: только ключи из PROP_KEYS, числа (округлённые), да/нет и короткие коды. Остальное отбрасывается. */
export function cleanProps(input: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_PROPS) break;
    if (!PROP_SET.has(k)) continue;
    if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "number") {
      if (Number.isFinite(v) && Math.abs(v) <= 1e6) out[k] = Math.round(v * 100) / 100;
    } else if (typeof v === "string") {
      const c = cleanCode(v);
      if (c) out[k] = c;
    }
  }
  return out;
}

/** utm-метка: строчные латинские буквы, цифры и ._- (остальное — дефис), до 60 символов. */
export function cleanUtm(v: unknown): string {
  // Похоже на почту — не метка.
  if (typeof v !== "string" || v.includes("@")) return "";
  const s = v
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return /\d{6,}/.test(s) ? "" : s;
}

export type Utm = { source: string; medium: string; campaign: string };

export function parseUtm(search: string): Utm {
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  } catch {
    return { source: "", medium: "", campaign: "" };
  }
  return { source: cleanUtm(q.get("utm_source")), medium: cleanUtm(q.get("utm_medium")), campaign: cleanUtm(q.get("utm_campaign")) };
}

/** Домен источника перехода (без пути и query). Свой сайт и непонятное — пусто («прямой заход»). */
export function referrerHost(ref: string, ownHost = ""): string {
  if (!ref) return "";
  let host = "";
  try {
    const u = new URL(ref.includes("://") ? ref : `https://${ref}`);
    if (u.protocol !== "http:" && u.protocol !== "https:" && u.protocol !== "android-app:") return "";
    host = u.hostname.toLowerCase();
  } catch {
    return "";
  }
  host = host.replace(/^www\./, "");
  if (!/^[a-z0-9.-]{1,100}$/.test(host) || !host.includes(".")) return "";
  const own = ownHost.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");
  if (own && (host === own || host.endsWith(`.${own}`))) return "";
  return host;
}

/** Класс устройства по User-Agent и ширине экрана. */
export function deviceClass(ua: string, width?: number): Device {
  const s = ua || "";
  if (/iPad|Tablet|PlayBook|Silk|Kindle|Nexus (7|9|10)\b/i.test(s) || (/Android/i.test(s) && !/Mobile/i.test(s))) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Opera Mini|IEMobile|okhttp|CFNetwork/i.test(s)) return "mobile";
  // iPadOS выдаёт себя за Mac — узнаём по ширине (сенсорный «Mac» шириной с планшет).
  if (width != null && width > 0) return width < 700 ? "mobile" : width <= 1100 && /Macintosh/.test(s) ? "tablet" : "desktop";
  return "desktop";
}

export type StoredSession = { id: string; last: number };

/** Продолжить сеанс или начать новый: новый — если его не было, ID испорчен или прошло больше 30 минут без действий. */
export function nextSession(prev: StoredSession | null | undefined, now: number, makeId: () => string = randomId): StoredSession & { fresh: boolean } {
  if (prev && typeof prev.id === "string" && ID_RE.test(prev.id) && Number.isFinite(prev.last) && now - prev.last <= SESSION_IDLE_MS && now >= prev.last - 60_000) {
    return { id: prev.id, last: now, fresh: false };
  }
  return { id: makeId(), last: now, fresh: true };
}
