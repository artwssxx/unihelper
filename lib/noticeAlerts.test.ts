import { describe, expect, it } from "vitest";
import { ALERT_MAX, pickAlerts, seenAlerts, type AlertNotice } from "./noticeAlerts";

const n = (id: string, min: number, read = false): AlertNotice => ({
  id, title: `t${id}`, body: null, link: null, read_at: read ? "2026-12-01T00:00:00Z" : null,
  created_at: new Date(Date.UTC(2026, 11, 1, 10, min)).toISOString(),
});
const at = (min: number) => new Date(Date.UTC(2026, 11, 1, 10, min)).toISOString();

describe("noticeAlerts", () => {
  it("первый запуск ничего не показывает и запоминает самое новое", () => {
    const r = pickAlerts([n("a", 5), n("b", 1)], { since: null, known: [] });
    expect(r.show).toEqual([]);
    expect(r.next.since).toBe(at(5));
    expect(r.next.known.sort()).toEqual(["a", "b"]);
  });

  it("показывает только новые непрочитанные, старые — первыми", () => {
    const items = [n("c", 9), n("r", 8, true), n("b", 7), n("a", 5)];
    const r = pickAlerts(items, { since: at(5), known: ["a"] });
    expect(r.show.map((x) => x.id)).toEqual(["b", "c"]);
    expect(r.more).toBe(0);
    expect(r.next.since).toBe(at(9));
  });

  it("не больше ALERT_MAX, остальное — числом; повторно не показывает", () => {
    const items = [n("e", 6), n("d", 5), n("c", 4), n("b", 3), n("a", 2)];
    const r = pickAlerts(items, { since: at(1), known: [] });
    expect(r.show).toHaveLength(ALERT_MAX);
    expect(r.show.map((x) => x.id)).toEqual(["c", "d", "e"]);
    expect(r.more).toBe(2);
    expect(pickAlerts(items, r.next).show).toEqual([]);
  });

  it("уведомление с тем же временем, что последнее увиденное, но новое — показываем", () => {
    const r = pickAlerts([n("x", 5), n("y", 5)], { since: at(5), known: ["x"] });
    expect(r.show.map((x) => x.id)).toEqual(["y"]);
  });

  it("просмотр в приложении: увиденное в шторку не попадёт, новое после — попадёт", () => {
    const seen = seenAlerts([n("a", 3), n("b", 4)], { since: null, known: [] });
    expect(pickAlerts([n("a", 3), n("b", 4)], seen).show).toEqual([]);
    expect(pickAlerts([n("c", 6), n("a", 3), n("b", 4)], seen).show.map((x) => x.id)).toEqual(["c"]);
    // пустой список на экране — дальше любое новое уведомление показываем
    expect(pickAlerts([n("z", 1)], seenAlerts([], { since: null, known: [] })).show.map((x) => x.id)).toEqual(["z"]);
  });
});
