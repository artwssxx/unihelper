import { describe, expect, it } from "vitest";
import { isBot, makeLimiter, parseBatch } from "./analyticsBatch";

const NOW = Date.parse("2026-12-29T10:00:00Z");
const ctx = { now: NOW, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148", ownHosts: ["unihelper.net", "localhost:3300"] };
const base = { v: 1 as const, session: "sessAbc12345", visitor: null, platform: "web" as const, device: "mobile" as const, lang: "uz", theme: "dark" };

describe("сборщик: разбор пачки", () => {
  it("посещение, время и событие продукта → строки без лишнего", () => {
    const rows = parseBatch(
      {
        ...base,
        referrer: "https://t.me/uniHelper_uz",
        utm: { source: "Telegram", medium: "post", campaign: "Winter 2026" },
        events: [
          { kind: "page", path: "/p/aziz-karimov?k=secret", ago: 5000 },
          { kind: "leave", path: "/quiz", duration: 42_000 },
          { kind: "event", name: "mock_start", path: "/mocks", props: { exam: "sat", name: "Aziz" } },
        ],
      },
      ctx,
    );
    expect(rows).toHaveLength(3);
    expect(rows![0]).toMatchObject({ kind: "page", path: "/p/[slug]", session_id: "sessAbc12345", visitor_id: null, referrer: "t.me", utm_source: "telegram", utm_campaign: "winter-2026", device: "mobile", platform: "web", lang: "uz", theme: "dark", duration_ms: null, props: {} });
    expect(rows![0].occurred_at).toBe(new Date(NOW - 5000).toISOString());
    expect(rows![1]).toMatchObject({ kind: "leave", duration_ms: 42_000 });
    expect(rows![2]).toMatchObject({ kind: "event", name: "mock_start", props: { exam: "sat" } });
  });
  it("админка, неизвестные события и время без длительности отбрасываются", () => {
    const rows = parseBatch(
      {
        ...base,
        events: [
          { kind: "page", path: "/admin/analytics" },
          { kind: "event", name: "steal_data", path: "/dashboard" },
          { kind: "event", path: "/dashboard" },
          { kind: "heartbeat", path: "/dashboard" },
          { kind: "heartbeat", path: "/dashboard", duration: 400 },
          { kind: "heartbeat", path: "/dashboard", duration: 5 * 3600_000 },
        ],
      },
      ctx,
    );
    expect(rows).toHaveLength(1);
    expect(rows![0].duration_ms).toBe(30 * 60_000);
  });
  it("неверный формат — отказ целиком", () => {
    expect(parseBatch({ ...base, session: "bad id!", events: [{ kind: "page", path: "/" }] }, ctx)).toBeNull();
    expect(parseBatch({ ...base, events: [] }, ctx)).toBeNull();
    expect(parseBatch({ ...base, events: Array.from({ length: 51 }, () => ({ kind: "page", path: "/" })) }, ctx)).toBeNull();
    expect(parseBatch({ ...base, v: 2, events: [{ kind: "page", path: "/" }] }, ctx)).toBeNull();
    expect(parseBatch({ ...base, events: [{ kind: "page", path: "/", ago: 3 * 86400_000 }] }, ctx)).toBeNull();
    expect(parseBatch("nope", ctx)).toBeNull();
  });
  it("свой сайт — не источник; язык и тема — только известные; устройство — по User-Agent, если не прислали", () => {
    const rows = parseBatch({ v: 1, session: "sessAbc12345", referrer: "http://localhost:3300/quiz", lang: "de", theme: "pink", events: [{ kind: "page", path: "/" }] }, { ...ctx, ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    expect(rows![0]).toMatchObject({ referrer: "", lang: "ru", theme: "", device: "desktop", platform: "web", visitor_id: null });
  });
  it("ID посетителя — только в нужном формате", () => {
    expect(parseBatch({ ...base, visitor: "user@mail.com", events: [{ kind: "page", path: "/" }] }, ctx)).toBeNull();
    expect(parseBatch({ ...base, visitor: "visitorAbc123", events: [{ kind: "page", path: "/" }] }, ctx)![0].visitor_id).toBe("visitorAbc123");
  });
});

describe("сборщик: боты и лимит", () => {
  it("боты, превью ссылок и скрипты — мимо; браузеры и приложение — принимаем", () => {
    for (const ua of ["Googlebot/2.1 (+http://www.google.com/bot.html)", "TelegramBot (like TwitterBot)", "Mozilla/5.0 HeadlessChrome/120", "curl/8.4.0", "python-requests/2.31", "", "node", "facebookexternalhit/1.1", "Slackbot-LinkExpanding 1.0"]) {
      expect(isBot(ua), ua).toBe(true);
    }
    for (const ua of ["Mozilla/5.0 (Linux; Android 10; CUBOT X30) Chrome/120 Mobile", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", "okhttp/4.12.0", "UniHelper/0.3 CFNetwork/1490 Darwin/23.2.0"]) {
      expect(isBot(ua), ua).toBe(false);
    }
  });
  it("не больше N запросов за окно на ключ", () => {
    const take = makeLimiter(2, 60_000);
    expect(take("ip", 0)).toBe(true);
    expect(take("ip", 10)).toBe(true);
    expect(take("ip", 20)).toBe(false);
    expect(take("other", 20)).toBe(true);
    expect(take("ip", 60_001)).toBe(true);
  });
  it("старые ключи вытесняются", () => {
    const take = makeLimiter(1, 60_000, 2);
    take("a", 0);
    take("b", 0);
    take("c", 0);
    expect(take("a", 1)).toBe(true);
  });
});
