import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDERS, planReminders } from "./appReminders";

// 2026-12-29 12:00 по Ташкенту = 07:00 UTC, вторник.
const NOW = Date.parse("2026-12-29T07:00:00Z");
const base = { now: NOW, settings: DEFAULT_REMINDERS, events: [], registered: [], checkedInToday: false, streak: 3, steps: [] };

describe("app reminders", () => {
  it("reminds about registered events the evening before and an hour before", () => {
    const r = planReminders({ ...base, settings: { ...DEFAULT_REMINDERS, streak: false, plan: false },
      events: [{ id: "a", title: "MUN", startsAt: "2026-12-31T05:00:00Z", location: "Ташкент" }, { id: "b", title: "Чужой", startsAt: "2026-12-31T05:00:00Z" }], registered: ["a"] });
    expect(r.map((x) => x.id)).toEqual(["ev-a-eve", "ev-a-1h"]);
    expect(new Date(r[0].at).toISOString()).toBe("2026-12-30T13:00:00.000Z"); // 18:00 по Ташкенту накануне
    expect(r[0].body).toBe("Начало в 10:00 · Ташкент");
    expect(r[1].at).toBe(Date.parse("2026-12-31T04:00:00Z"));
    expect(r[0].url).toBe("/event/a");
  });
  it("no hour-before reminder for events without time, none for past or undated", () => {
    const r = planReminders({ ...base, settings: { ...DEFAULT_REMINDERS, streak: false, plan: false },
      events: [{ id: "n", title: "Без времени", startsAt: "2027-01-05T19:00:00Z", noTime: true }, { id: "p", title: "Прошёл", startsAt: "2026-12-01T05:00:00Z" }, { id: "u", title: "Дата уточняется", startsAt: "" }],
      registered: ["n", "p", "u"] });
    expect(r.map((x) => x.id)).toEqual(["ev-n-eve"]);
    expect(r[0].body).toBe("Ивент завтра");
  });
  it("streak reminders skip today after check-in and respect the hour", () => {
    const r = planReminders({ ...base, settings: { ...DEFAULT_REMINDERS, events: false, plan: false }, checkedInToday: true });
    expect(r).toHaveLength(6);
    expect(new Date(r[0].at).toISOString()).toBe("2026-12-30T14:00:00.000Z"); // завтра 19:00 по Ташкенту
    expect(r[0].title).toBe("Серия 4 дн. — не прерывай");
    const today = planReminders({ ...base, settings: { ...DEFAULT_REMINDERS, events: false, plan: false } });
    expect(today[0].id).toBe("streak-0");
  });
  it("weekly plan reminders on Mondays 10:00 only when steps are due soon", () => {
    expect(planReminders({ ...base, settings: { ...DEFAULT_REMINDERS, events: false, streak: false }, steps: [{ id: "s", title: "IELTS", due: "2027-06-01" }] })).toHaveLength(0);
    const r = planReminders({ ...base, settings: { ...DEFAULT_REMINDERS, events: false, streak: false }, steps: [{ id: "s1", title: "Сдать IELTS", due: "2027-01-20" }, { id: "s2", title: "Эссе", due: "2027-02-01" }] });
    expect(r).toHaveLength(3);
    expect(new Date(r[0].at).toISOString()).toBe("2027-01-04T05:00:00.000Z");
    expect(r[0].body).toBe("Сдать IELTS — и ещё 1");
  });
  it("repetition reminders an hour before the evening one, only on days something is due", () => {
    const only = { ...DEFAULT_REMINDERS, events: false, streak: false, plan: false };
    // нечего повторять — тишина
    expect(planReminders({ ...base, settings: only, due: { flash: [], mistakes: [] } })).toEqual([]);
    const r = planReminders({ ...base, settings: only, due: {
      flash: ["2026-12-28T10:00:00Z", "2026-12-29T15:00:00Z", "2027-01-01T03:00:00Z"], // 2 к концу сегодня, ещё 1 — 1 января
      mistakes: ["2026-12-30T08:00:00Z"],
    } });
    expect(r.map((x) => x.id)).toEqual(["cards-0", "cards-1", "cards-2", "cards-3", "cards-4", "cards-5", "cards-6"]);
    expect(new Date(r[0].at).toISOString()).toBe("2026-12-29T13:00:00.000Z"); // сегодня 18:00 по Ташкенту
    expect(r[0].title).toBe("На повторение: 2");
    expect(r[0].url).toBe("/flashcards");
    expect(r[1].title).toBe("На повторение: 3");
    expect(r[1].body).toBe("Карточки — 2, ошибки из моков — 1. Пять минут сегодня — и интервалы сработают.");
    expect(r[3].title).toBe("На повторение: 4");
    // уже повторял сегодня — сегодня не напоминаем; выключено — ничего
    expect(planReminders({ ...base, settings: only, due: { flash: ["2026-12-28T10:00:00Z"], mistakes: [], reviewedToday: true } })[0].id).toBe("cards-1");
    expect(planReminders({ ...base, settings: { ...only, cards: false }, due: { flash: ["2026-12-28T10:00:00Z"], mistakes: [] } })).toEqual([]);
    // только ошибки моков — ведём в повторение ошибок
    expect(planReminders({ ...base, settings: only, due: { flash: [], mistakes: ["2026-12-28T10:00:00Z"] } })[0].url).toBe("/review");
  });
  it("caps and sorts", () => {
    const events = Array.from({ length: 30 }, (_, i) => ({ id: `e${i}`, title: `E${i}`, startsAt: new Date(NOW + (i + 2) * 86400_000).toISOString() }));
    const r = planReminders({ ...base, events, registered: events.map((e) => e.id), max: 10 });
    expect(r).toHaveLength(10);
    expect(r.every((x, i) => i === 0 || r[i - 1].at <= x.at)).toBe(true);
  });
});
