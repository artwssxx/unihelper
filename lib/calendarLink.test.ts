import { describe, expect, it } from "vitest";
import { calendarDates, calendarUrl } from "./calendarLink";

const ev = (o: Partial<Parameters<typeof calendarUrl>[0]>) => ({ title: "MUN", startsAt: "", location: "Ташкент", ...o });

describe("calendarLink", () => {
  it("ивент со временем: по Ташкенту в UTC, без конца — два часа", () => {
    expect(calendarDates(ev({ startsAt: "2026-12-31T05:00:00.000Z" }))).toBe("20261231T050000Z/20261231T070000Z");
  });
  it("своё время окончания, несколько дней — конец в последний день", () => {
    expect(calendarDates(ev({ startsAt: "2026-12-31T05:00:00.000Z", endTime: "17:00" }))).toBe("20261231T050000Z/20261231T120000Z");
    expect(calendarDates(ev({ startsAt: "2026-12-30T05:00:00.000Z", endDate: "2027-01-02", endTime: "17:00" }))).toBe("20261230T050000Z/20270102T120000Z");
  });
  it("поздний вечер: два часа не переходят за полночь", () => {
    expect(calendarDates(ev({ startsAt: "2026-12-31T17:30:00.000Z" }))).toBe("20261231T173000Z/20261231T185900Z"); // 22:30 → 23:59
  });
  it("без времени — на весь день (конец не включается), несколько дней", () => {
    expect(calendarDates(ev({ startsAt: "2026-12-30T19:00:00.000Z", noTime: true }))).toBe("20261231/20270101");
    expect(calendarDates(ev({ startsAt: "2026-12-30T19:00:00.000Z", noTime: true, endDate: "2027-01-02" }))).toBe("20261231/20270103");
  });
  it("без даты — ссылки нет; ссылка с названием, местом и описанием", () => {
    expect(calendarUrl(ev({ startsAt: "" }))).toBeNull();
    const u = new URL(calendarUrl(ev({ startsAt: "2026-12-31T05:00:00.000Z" }), "Описание\nhttps://unihelper.net/e/x")!);
    expect(u.origin + u.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(u.searchParams.get("action")).toBe("TEMPLATE");
    expect(u.searchParams.get("text")).toBe("MUN");
    expect(u.searchParams.get("location")).toBe("Ташкент");
    expect(u.searchParams.get("details")).toBe("Описание\nhttps://unihelper.net/e/x");
    expect(u.searchParams.get("ctz")).toBe("Asia/Tashkent");
  });
});
