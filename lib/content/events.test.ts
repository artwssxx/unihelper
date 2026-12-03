import { describe, expect, it } from "vitest";
import { eventDescription, eventFormat, eventGroups, isForYou, rankEvents, whenText, type EventItem } from "./events";

const now = new Date("2026-12-01T10:00:00Z");
const ev = (id: string, startsAt: string, over: Partial<EventItem> = {}): EventItem => ({
  id, title: id, type: "webinar", organizer: "X", location: "Онлайн", online: true, startsAt, tags: ["any"], registrationMode: "external",
  capacity: 0, registered: 0, questions: [], isPromoted: false, description: "", ...over,
});

describe("лента ивентов", () => {
  it("группы по датам: скоро (2 недели), позже и прошедшие; внутри — по дате", () => {
    const g = eventGroups([ev("dec31", "2026-12-31T10:00:00Z"), ev("dec06", "2026-12-06T10:00:00Z"), ev("nov20", "2026-11-20T10:00:00Z"), ev("dec03", "2026-12-03T10:00:00Z"), ev("jun19", "2027-06-19T10:00:00Z"), ev("today", "2026-12-01T08:00:00Z")], now);
    expect(g.soon.map((e) => e.id)).toEqual(["today", "dec03", "dec06"]);
    expect(g.later.map((e) => e.id)).toEqual(["dec31", "jun19"]);
    expect(g.past.map((e) => e.id)).toEqual(["nov20"]);
  });
  it("при равной релевантности — сначала более ранний", () => {
    const r = rankEvents([ev("b", "2026-12-10T10:00:00Z"), ev("a", "2026-12-05T10:00:00Z")], undefined, undefined, now);
    expect(r.map((e) => e.id)).toEqual(["a", "b"]);
  });
  it("«по твоему направлению» — только совпадение с направлением, не «для всех»", () => {
    expect(isForYou(ev("x", "2026-12-05T10:00:00Z", { tags: ["cs", "design"] }), "cs")).toBe(true);
    expect(isForYou(ev("x", "2026-12-05T10:00:00Z", { tags: ["any"] }), "cs")).toBe(false);
    expect(isForYou(ev("x", "2026-12-05T10:00:00Z"), undefined)).toBe(false);
  });
  it("многодневный идёт, пока не кончился последний день; без даты — отдельная группа", () => {
    const g = eventGroups([
      ev("multi", "2026-11-29T05:00:00Z", { endDate: "2026-12-02", noTime: true }),
      ev("tba", ""),
      ev("ended", "2026-11-28T05:00:00Z", { endDate: "2026-11-30" }),
    ], now);
    expect(g.soon.map((e) => e.id)).toEqual(["multi"]);
    expect(g.tba.map((e) => e.id)).toEqual(["tba"]);
    expect(g.past.map((e) => e.id)).toEqual(["ended"]);
  });
  it("подпись даты, формат и описание на языке сайта", () => {
    expect(whenText(ev("a", "2026-12-11T19:00:00.000Z", { noTime: true, endDate: "2026-12-13" }), "ru", now)).toBe("12–13 декабря");
    expect(whenText(ev("a", "2026-12-12T13:00:00.000Z"), "ru", now)).toBe("12 декабря, 18:00");
    expect(whenText(ev("a", ""), "en", now)).toBe("Date to be announced");
    expect(eventFormat(ev("a", "", { online: true }))).toBe("online");
    expect(eventFormat(ev("a", "", { online: true, format: "hybrid" }))).toBe("hybrid");
    const e = ev("a", "", { description: "Русский", descriptionUz: "O'zbekcha", descriptionEn: " " });
    expect([eventDescription(e, "uz"), eventDescription(e, "en"), eventDescription(e, "ru")]).toEqual(["O'zbekcha", "Русский", "Русский"]);
  });
});
