import { describe, expect, it } from "vitest";
import { ieltsLast, ieltsScale, ieltsSeries, type TrendMock } from "./ieltsTrend";

const mock = (o: Partial<TrendMock> & { finishedAt: string }): TrendMock => ({ exam: "ielts", section: "reading", status: "completed", band: 6, ...o });

describe("Динамика IELTS", () => {
  it("моки Reading и Writing с band, официальные и «со слов», Speaking — по своим рядам", () => {
    const s = ieltsSeries(
      [
        mock({ finishedAt: "2026-10-02T10:00:00Z", band: 6.5 }),
        mock({ finishedAt: "2026-10-01T10:00:00Z", band: 6 }),
        mock({ finishedAt: "2026-10-03T10:00:00Z", section: "writing", band: 5.5 }),
        mock({ finishedAt: "2026-10-04T10:00:00Z", status: "interrupted", band: 7 }),
        mock({ finishedAt: "2026-10-05T10:00:00Z", band: undefined }),
        mock({ finishedAt: "2026-10-06T10:00:00Z", exam: "sat", section: "math", band: 7 }),
      ],
      [
        { exam: "ielts", date: "2026-09-20", kind: "official", ielts: { overall: 6.5 } },
        { exam: "ielts", date: "2026-11-01", kind: "self", ielts: { overall: 7 } },
        { exam: "sat", date: "2026-11-02", kind: "official" },
      ],
      [{ id: "a", finishedAt: "2026-10-10T10:00:00Z", overall: 6, criteria: [] }],
    );
    expect(s.reading.map((p) => p.v)).toEqual([6, 6.5]);
    expect(s.writing.map((p) => p.v)).toEqual([5.5]);
    expect(s.official.map((p) => p.kind)).toEqual(["official", "self"]);
    expect(s.speaking).toHaveLength(1);
    expect(ieltsLast(s)).toMatchObject({ v: 7, kind: "self" });
  });
  it("без официальных — главный балл из самого свежего мока; не больше 8 точек в ряду", () => {
    const many = Array.from({ length: 12 }, (_, i) => mock({ finishedAt: `2026-10-${String(i + 1).padStart(2, "0")}T10:00:00Z`, band: 5 + (i % 3) * 0.5 }));
    const s = ieltsSeries(many, [], []);
    expect(s.reading).toHaveLength(8);
    expect(ieltsLast(s)?.t).toBe(Date.parse("2026-10-12T10:00:00Z"));
    expect(ieltsLast(ieltsSeries([], [], []))).toBeNull();
  });
  it("шкала от 4 до 9, ниже 4 — если есть такие точки", () => {
    expect(ieltsScale(ieltsSeries([mock({ finishedAt: "2026-10-01T10:00:00Z", band: 6 })]))).toEqual({ lo: 4, hi: 9 });
    expect(ieltsScale(ieltsSeries([mock({ finishedAt: "2026-10-01T10:00:00Z", band: 3.5 })]))).toEqual({ lo: 3, hi: 9 });
  });
});
