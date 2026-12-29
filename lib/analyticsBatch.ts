// Сборщик своей аналитики: разбор пачки событий от сайта и приложения, отсев ботов, лимит частоты.
// Чистые функции (с тестами); запись в базу — lib/server/analytics.ts, адрес — app/api/analytics/collect.
import { z } from "zod";
import {
  AN_KINDS, AN_LANGS, DEVICES, ID_RE, MAX_AGO_MS, MAX_BATCH, MAX_DURATION_MS, PLATFORMS,
  cleanProps, cleanUtm, deviceClass, isEventName, isUntracked, referrerHost, sanitizePath,
  type AnKind, type AnLang, type Device, type Platform,
} from "./analyticsCore";

/** Наибольший размер тела запроса, байт. */
export const MAX_BODY = 32_000;

const str = (max: number) => z.string().max(max);

/** Формат запроса (общий для сайта и приложения), версия 1. */
export const batchSchema = z.object({
  v: z.literal(1),
  session: z.string().regex(ID_RE),
  visitor: z.string().regex(ID_RE).nullish(),
  platform: z.enum(PLATFORMS).optional(),
  device: z.enum(DEVICES).optional(),
  lang: str(8).optional(),
  theme: str(8).optional(),
  referrer: str(300).optional(),
  utm: z.object({ source: str(200).optional(), medium: str(200).optional(), campaign: str(200).optional() }).optional(),
  events: z
    .array(
      z.object({
        kind: z.enum(AN_KINDS),
        name: str(64).optional(),
        path: str(400),
        ago: z.number().min(0).max(MAX_AGO_MS).optional(),
        duration: z.number().min(0).max(24 * 3600_000).optional(),
        props: z.record(z.string().max(32), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
      }),
    )
    .min(1)
    .max(MAX_BATCH),
});
export type Batch = z.infer<typeof batchSchema>;

/** Строка таблицы analytics_events. */
export type EventRow = {
  occurred_at: string;
  kind: AnKind;
  name: string;
  path: string;
  session_id: string;
  visitor_id: string | null;
  referrer: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  device: Device;
  platform: Platform;
  lang: AnLang;
  theme: "" | "light" | "dark";
  duration_ms: number | null;
  props: Record<string, string | number | boolean>;
};

/** Сканеры, превью ссылок, скрипты. Приложение на Android ходит как okhttp, на iOS — CFNetwork: их не трогаем. */
const BOT_RE =
  /(?:^|[^a-z])bot\b|bot\/|bot-|telegrambot|twitterbot|crawl|spider|slurp|mediapartners|facebookexternalhit|embedly|preview|whatsapp|vkshare|skypeuripreview|headless|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|python-requests|python-urllib|aiohttp|curl\/|wget|go-http-client|java\/|libwww|httpclient|axios|node-fetch|undici|^node$|scrapy|monitor|uptime|pingdom/i;

export function isBot(ua: string | null | undefined): boolean {
  const s = (ua ?? "").trim();
  return s.length < 8 || BOT_RE.test(s);
}

/** ownHosts — свои домены (рабочий, адрес Vercel, текущий хост): переходы с них — не источник. */
export type ParseContext = { now: number; ua: string; ownHosts: string[] };

function ownReferrer(raw: string, ownHosts: string[]): string {
  const host = referrerHost(raw);
  return host && ownHosts.every((h) => referrerHost(raw, h)) ? host : "";
}

/**
 * Пачка → строки для базы. Неверный формат — null (запрос отклоняется целиком). Отдельные события, которые
 * не проходят правила (админка, неизвестное событие продукта, время без длительности), просто отбрасываются.
 */
export function parseBatch(input: unknown, ctx: ParseContext): EventRow[] | null {
  const r = batchSchema.safeParse(input);
  if (!r.success) return null;
  const b = r.data;
  const lang: AnLang = (AN_LANGS as readonly string[]).includes(b.lang ?? "") ? (b.lang as AnLang) : "ru";
  const theme = b.theme === "light" || b.theme === "dark" ? b.theme : "";
  const device: Device = b.device ?? deviceClass(ctx.ua);
  const platform: Platform = b.platform ?? "web";
  const base = {
    session_id: b.session,
    visitor_id: b.visitor ?? null,
    referrer: ownReferrer(b.referrer ?? "", ctx.ownHosts),
    utm_source: cleanUtm(b.utm?.source),
    utm_medium: cleanUtm(b.utm?.medium),
    utm_campaign: cleanUtm(b.utm?.campaign),
    device,
    platform,
    lang,
    theme,
  } as const;
  const rows: EventRow[] = [];
  for (const e of b.events) {
    const path = sanitizePath(e.path);
    if (isUntracked(path)) continue;
    let name = "";
    let duration: number | null = null;
    let props: EventRow["props"] = {};
    if (e.kind === "event") {
      if (!e.name || !isEventName(e.name)) continue;
      name = e.name;
      props = cleanProps(e.props);
    } else if (e.kind === "leave" || e.kind === "heartbeat") {
      if (e.duration == null || e.duration < 1000) continue;
      duration = Math.round(Math.min(e.duration, MAX_DURATION_MS));
    }
    rows.push({ ...base, kind: e.kind, name, path, duration_ms: duration, props, occurred_at: new Date(ctx.now - Math.round(e.ago ?? 0)).toISOString() });
  }
  return rows;
}

/** Лимит частоты в памяти процесса: не больше `limit` запросов за `windowMs` на ключ (скользящее окно по минутам). */
export function makeLimiter(limit: number, windowMs: number, maxKeys = 20_000) {
  const hits = new Map<string, number[]>();
  return function take(key: string, now: number): boolean {
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= limit) {
      hits.set(key, list);
      return false;
    }
    list.push(now);
    hits.delete(key);
    hits.set(key, list);
    // Старые ключи — вон (Map хранит порядок вставки, свежие — в конце).
    if (hits.size > maxKeys) for (const k of hits.keys()) { hits.delete(k); if (hits.size <= maxKeys) break; }
    return true;
  };
}
