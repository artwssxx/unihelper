import { describe, expect, it } from "vitest";
import { eventGroups, isForYou, rankEvents, type EventItem } from "./events";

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
});
