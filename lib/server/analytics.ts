import "server-only";
import type { EventRow } from "@/lib/analyticsBatch";
import {
  DEVICE_LABELS, LANG_LABELS, PLATFORM_LABELS, THEME_LABELS, TZ, alignSeries, eventLabel, featurePrefixes, featureRows,
  funnelSteps, groupSources, labeled, normKpis, pageLabel, periodRange, retentionRows, weekStart,
  type AnalyticsView, type CountRow, type ErrorTop, type EventRaw, type FeatureRaw, type PageRow, type Period, type RetentionRaw, type SeriesRow,
} from "@/lib/analyticsReport";
import { supabaseAdmin } from "@/lib/server/supabase";

// Своя аналитика на сервере: запись событий от сборщика и сводка для Метрики в админке (функции analytics_* из
// миграции 0048, только service role). Люди не перечисляются — только количества.

/** Сохранять ли события: на рабочем сайте — да; локально и в превью Vercel — только с ANALYTICS_COLLECT=1 (база общая). */
export function collectEnabled(): boolean {
  if (process.env.ANALYTICS_COLLECT === "0") return false;
  if (process.env.ANALYTICS_COLLECT === "1") return true;
  return process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview" && process.env.VERCEL_ENV !== "development";
}

let lastCleanup = 0;

export async function storeEvents(rows: EventRow[]): Promise<void> {
  const db = supabaseAdmin();
  if (!db || !rows.length) return;
  const { error } = await db.from("analytics_events").insert(rows);
  if (error) console.error("[analytics] insert", error.message);
  // Хранение 400 дней: чистим изредка (раз в 6 часов на экземпляр сервера), порциями.
  if (Date.now() - lastCleanup > 6 * 3600_000) {
    lastCleanup = Date.now();
    const { error: e2 } = await db.rpc("analytics_cleanup");
    if (e2) console.error("[analytics] cleanup", e2.message);
  }
}

const cache = new Map<Period, { at: number; view: AnalyticsView }>();
const CACHE_MS = 60_000;

const iso = (t: number) => new Date(t).toISOString();
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Сводка за период со сравнением с прошлым. Кеш — минута (на экземпляр сервера). */
export async function analyticsView(period: Period, fresh = false): Promise<AnalyticsView | null> {
  const hit = cache.get(period);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.view;
  const db = supabaseAdmin();
  if (!db) return null;
  const now = Date.now();
  const r = periodRange(period, now);
  const call = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  };
  const [kpis, prevKpis, series, prevSeries, report, retention] = await Promise.all([
    call<unknown>("analytics_kpis", { p_from: iso(r.from), p_to: iso(r.to) }),
    call<unknown>("analytics_kpis", { p_from: iso(r.prevFrom), p_to: iso(r.prevTo) }),
    call<SeriesRow[]>("analytics_series", { p_from: iso(r.from), p_to: iso(r.to), p_bucket: r.bucket, p_tz: TZ }),
    call<SeriesRow[]>("analytics_series", { p_from: iso(r.prevFrom), p_to: iso(r.prevTo), p_bucket: r.bucket, p_tz: TZ }),
    call<Record<string, unknown>>("analytics_report", { p_from: iso(r.from), p_to: iso(r.to), p_features: featurePrefixes() }),
    call<RetentionRaw>("analytics_retention", { p_weeks: 8, p_tz: TZ }),
  ]);
  const rep = report ?? {};
  const pages = arr<PageRow>(rep.pages).map((p) => ({ ...p, views: Number(p.views) || 0, sessions: Number(p.sessions) || 0, dur: Number(p.dur) || 0 }));
  const events = arr<EventRaw>(rep.events);
  const utmRows = arr<{ source: string; medium: string; campaign: string; n: number }>(rep.utm);
  const view: AnalyticsView = {
    period,
    bucket: r.bucket,
    generatedAt: new Date(now).toISOString(),
    since: typeof rep.since === "string" ? rep.since : null,
    database: true,
    kpis: normKpis(kpis),
    prevKpis: normKpis(prevKpis),
    series: alignSeries(r, arr<SeriesRow>(series), arr<SeriesRow>(prevSeries)),
    features: featureRows(arr<FeatureRaw>(rep.features), events),
    pages: pages.map((p) => ({ ...p, label: pageLabel(p.path), avgMs: p.views ? p.dur / p.views : 0 })),
    events: events.map((e) => ({ name: e.name, n: Number(e.n) || 0, sessions: Number(e.sessions) || 0, label: eventLabel(e.name) })),
    sources: groupSources(arr<CountRow>(rep.referrers)),
    utm: utmRows.map((u) => {
      const label = [u.source || "—", u.medium || "—", u.campaign || "—"].join(" / ");
      return { key: label, label, n: Number(u.n) || 0 };
    }),
    devices: labeled(arr<CountRow>(rep.devices), DEVICE_LABELS),
    platforms: labeled(arr<CountRow>(rep.platforms), PLATFORM_LABELS),
    langs: labeled(arr<CountRow>(rep.langs), LANG_LABELS),
    themes: labeled(arr<CountRow>(rep.themes), THEME_LABELS),
    funnel: funnelSteps((rep.funnel ?? {}) as Record<string, number>),
    retention: retentionRows(retention, weekStart(now)),
    errorsTop: arr<ErrorTop>(rep.errors_top).map((e) => ({ ...e, n: Number(e.n) || 0, fatal: Number(e.fatal) || 0 })),
    proNow: Object.fromEntries(Object.entries((rep.pro_now ?? {}) as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0])),
  };
  cache.set(period, { at: now, view });
  return view;
}

/** Посетители за 30 дней по своей аналитике (запасной вариант для обзора админки, если GA не подключён). */
export async function visitors30d(): Promise<number | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  const now = Date.now();
  const { data, error } = await db.rpc("analytics_kpis", { p_from: iso(now - 30 * 86400_000), p_to: iso(now) });
  if (error || !data) return null;
  // Нули до запуска сбора — «нет данных», а не «0 посетителей».
  return normKpis(data).visitors || null;
}
