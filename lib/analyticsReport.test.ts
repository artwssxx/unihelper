import { describe, expect, it } from "vitest";
import { EVENT_NAMES } from "./analyticsCore";
import {
  FEATURES, alignSeries, bucketKey, bucketLabel, delta, deltaText, deltaTone, derived, featureOf, featureOfEvent, featureRows,
  fmtCompact, fmtDuration, funnelSteps, groupSources, labeled, niceTicks, normKpis, pageLabel, periodRange, retentionRows,
  sourceName, tashkentMidnight, weekStart,
} from "./analyticsReport";

// 29 декабря 2026, 14:30 по Ташкенту (UTC+5).
const NOW = Date.parse("2026-12-29T09:30:00Z");

describe("Метрика: периоды", () => {
  it("полночь и ключи корзин — по Ташкенту", () => {
    expect(new Date(tashkentMidnight(NOW)).toISOString()).toBe("2026-12-28T19:00:00.000Z");
    expect(bucketKey(NOW, "hour")).toBe("2026-12-29T14");
    expect(bucketKey(NOW, "day")).toBe("2026-12-29T00");
    // 23:30 UTC — уже следующий день в Ташкенте.
    expect(bucketKey(Date.parse("2026-12-28T23:30:00Z"), "day")).toBe("2026-12-29T00");
  });
  it("сегодня — по часам с полуночи, прошлый период — вчера за те же часы", () => {
    const r = periodRange("today", NOW);
    expect(r.bucket).toBe("hour");
    expect(r.keys).toHaveLength(15);
    expect(r.keys[0]).toBe("2026-12-29T00");
    expect(r.keys.at(-1)).toBe("2026-12-29T14");
    expect(r.prevKeys[0]).toBe("2026-12-28T00");
    expect(r.prevTo - r.prevFrom).toBe(r.to - r.from);
    expect(r.from - r.prevFrom).toBe(86400_000);
  });
  it("7 дней — 7 календарных дней с сегодняшним, прошлый — 7 дней до них", () => {
    const r = periodRange("7d", NOW);
    expect(r.keys).toEqual(["2026-12-23T00", "2026-12-24T00", "2026-12-25T00", "2026-12-26T00", "2026-12-27T00", "2026-12-28T00", "2026-12-29T00"]);
    expect(r.prevKeys[0]).toBe("2026-12-16T00");
    expect(r.prevKeys.at(-1)).toBe("2026-12-22T00");
    expect(periodRange("90d", NOW).keys).toHaveLength(90);
  });
  it("ряды: пустые корзины — нули, прошлый период — по индексу", () => {
    const r = periodRange("7d", NOW);
    const s = alignSeries(r, [{ b: "2026-12-29T00", visitors: 5, sessions: 6, pageviews: 9, new_users: 1, errors: 0 }], [{ b: "2026-12-22T00", visitors: 2, sessions: 2, pageviews: 3, new_users: 0, errors: 1 }]);
    expect(s).toHaveLength(7);
    expect(s[0]).toMatchObject({ key: "2026-12-23T00", visitors: 0, prev: { visitors: 0 } });
    expect(s[6]).toMatchObject({ key: "2026-12-29T00", visitors: 5, pageviews: 9, prev: { visitors: 2, errors: 1 } });
  });
  it("подписи корзин", () => {
    expect(bucketLabel("2026-12-29T14", "hour")).toBe("14:00");
    expect(bucketLabel("2026-01-05T00", "day")).toBe("5 янв");
  });
});

describe("Метрика: показатели", () => {
  it("сырые числа из базы приводятся к числам, неизвестное — нули", () => {
    const k = normKpis({ visitors: "12", sessions: 10, pageviews: 30, duration_ms: 600_000, bounces: 4, platforms: { web: 7, app: 2, tg: "1", other: 5 }, new_users: 3, questionnaires: 2 });
    expect(k.visitors).toBe(12);
    expect(k.platforms).toEqual({ web: 7, app: 2, tg: 1 });
    expect(k.mock_attempts).toBe(0);
    const d = derived(k);
    expect(d.avgSessionMs).toBe(60_000);
    expect(d.pagesPerSession).toBe(3);
    expect(d.bounceRate).toBeCloseTo(0.4);
    expect(d.appShare).toBeCloseTo(0.2);
    expect(d.nonWebShare).toBeCloseTo(0.3);
    expect(d.questionnaireRate).toBeCloseTo(2 / 3);
    expect(derived(normKpis(null)).bounceRate).toBe(0);
  });
  it("изменения: проценты для количеств, п. п. для долей, «новое» с нуля", () => {
    expect(delta(150, 100)).toEqual({ kind: "pct", value: 50 });
    expect(delta(0, 0)).toEqual({ kind: "none" });
    expect(delta(5, 0)).toEqual({ kind: "new" });
    expect(delta(0.42, 0.5, true)).toEqual({ kind: "pp", value: -8 });
    expect(deltaText({ kind: "pct", value: 12.345 })).toBe("+12,3%");
    expect(deltaText({ kind: "pct", value: -5 })).toBe("−5%");
    expect(deltaText({ kind: "pp", value: -8 })).toBe("−8 п. п.");
    expect(deltaTone({ kind: "pct", value: 10 })).toBe("up");
    expect(deltaTone({ kind: "pct", value: 10 }, true)).toBe("down");
    expect(deltaTone({ kind: "pct", value: 0.2 })).toBe("flat");
    expect(deltaTone({ kind: "new" }, true)).toBe("down");
  });
  it("время и числа", () => {
    expect(fmtDuration(45_000)).toBe("45 с");
    expect(fmtDuration(134_000)).toBe("2 мин 14 с");
    expect(fmtDuration(3_900_000)).toBe("1 ч 05 мин");
    expect(fmtCompact(950)).toBe("950");
    expect(fmtCompact(15_000)).toBe("15 тыс.");
  });
  it("деления оси — целые и покрывают максимум", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(1234)).toEqual([0, 500, 1000, 1500]);
    for (const m of [1, 7, 19, 101, 999, 12345]) {
      const t = niceTicks(m);
      expect(t.at(-1)!).toBeGreaterThanOrEqual(m);
      expect(t.every(Number.isInteger)).toBe(true);
      expect(t.length).toBeLessThanOrEqual(7);
    }
  });
});

describe("Метрика: функции и страницы", () => {
  it("самый длинный префикс побеждает", () => {
    expect(featureOf("/mocks/speaking")?.key).toBe("speaking");
    expect(featureOf("/mocks/result/[id]")?.key).toBe("mocks");
    expect(featureOf("/lessons/review")?.key).toBe("mistakes");
    expect(featureOf("/lessons/sat-1")?.key).toBe("lessons");
    expect(featureOf("/")?.key).toBe("landing");
    expect(featureOf("/unknown")).toBeNull();
    expect(pageLabel("/assistant")).toBe("Юни (AI Advisor)");
    expect(pageLabel("/blog/how-to")).toBe("Блог · /blog/how-to");
    expect(pageLabel("/zzz")).toBe("/zzz");
  });
  it("каждое событие продукта привязано к функции и подписано", () => {
    for (const n of EVENT_NAMES) expect(featureOfEvent(n), n).not.toBeNull();
    const keys = FEATURES.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("популярные функции: сеансы, среднее время, действия; без разделов вне продукта", () => {
    const rows = featureRows(
      [
        { key: "mocks", views: 10, sessions: 4, dur: 600_000 },
        { key: "advisor", views: 6, sessions: 5, dur: 0 },
        { key: "landing", views: 50, sessions: 40, dur: 0 },
      ],
      [{ name: "mock_start", n: 3, sessions: 2 }, { name: "mock_complete", n: 2, sessions: 2 }, { name: "essay_create", n: 1, sessions: 1 }],
    );
    expect(rows.map((r) => r.key)).toEqual(["advisor", "mocks", "essays"]);
    expect(rows[1]).toMatchObject({ sessions: 4, views: 10, avgMs: 60_000, actions: 5 });
    expect(rows[2]).toMatchObject({ sessions: 0, actions: 1 });
  });
});

describe("Метрика: источники и доли", () => {
  it("названия сервисов и прямые заходы", () => {
    expect(sourceName("")).toBe("Прямые заходы");
    expect(sourceName("t.me")).toBe("Telegram");
    expect(sourceName("web.telegram.org")).toBe("Telegram");
    expect(sourceName("l.instagram.com")).toBe("Instagram");
    expect(sourceName("google.co.uz")).toBe("Google");
    expect(sourceName("example.uz")).toBe("example.uz");
    expect(groupSources([{ key: "t.me", n: 3 }, { key: "web.telegram.org", n: 2 }, { key: "", n: 4 }])).toEqual([
      { key: "Telegram", label: "Telegram", n: 5 },
      { key: "Прямые заходы", label: "Прямые заходы", n: 4 },
    ]);
  });
  it("части целого — в постоянном порядке, нули скрыты", () => {
    const labels = { mobile: "Телефон", tablet: "Планшет", desktop: "Компьютер" };
    expect(labeled([{ key: "desktop", n: 9 }, { key: "mobile", n: 3 }, { key: "tablet", n: 0 }, { key: "tv", n: 1 }], labels).map((r) => r.key)).toEqual(["mobile", "desktop", "tv"]);
  });
});

describe("Метрика: воронка и удержание", () => {
  it("воронка: доля от первого и от прошлого шага", () => {
    const s = funnelSteps({ landing: 200, landing_quiz: 50, signups: 20, profiles: 15, activated: 9, first_mock: 6, first_program: 5 });
    expect(s.map((x) => x.n)).toEqual([200, 50, 20, 15, 9]);
    expect(s[0].ofPrev).toBeNull();
    expect(s[1].ofPrev).toBe(0.25);
    expect(s[3].ofFirst).toBe(0.075);
    expect(s[4].ofPrev).toBeCloseTo(0.6);
    expect(s[4].hint).toBe("мок — 6, вуз — 5");
    expect(funnelSteps({}).every((x) => x.ofPrev === null)).toBe(true);
  });
  it("удержание: доли по неделям, будущие недели — пусто", () => {
    expect(weekStart(NOW)).toBe("2026-12-28");
    // Воскресенье 23:30 по Ташкенту — ещё прошлая неделя.
    expect(weekStart(Date.parse("2026-12-27T18:30:00Z"))).toBe("2026-12-21");
    const rows = retentionRows(
      {
        cohorts: [{ week: "2026-12-21", size: 10 }, { week: "2026-12-14", size: 4 }, { week: "2026-12-28", size: 0 }],
        cells: [{ week: "2026-12-21", offset: 0, users: 10 }, { week: "2026-12-21", offset: 1, users: 3 }, { week: "2026-12-14", offset: 2, users: 1 }],
      },
      "2026-12-28",
      4,
    );
    expect(rows.map((r) => r.week)).toEqual(["2026-12-14", "2026-12-21"]);
    expect(rows[0].cells).toEqual([0, 0, 0.25, null]);
    expect(rows[1].cells).toEqual([1, 0.3, null, null]);
    expect(retentionRows(null, "2026-12-28")).toEqual([]);
  });
});
