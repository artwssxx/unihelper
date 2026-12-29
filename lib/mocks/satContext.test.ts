import { describe, expect, it } from "vitest";
import { SAT_BENCHMARKS, SAT_PERCENTILES, benchmarkStatus, percentileLabel, percentileTable, percentileValue, rangeMid, satPercentile, satScoreContext } from "./satContext";
import facts from "@/data/knowledge/tests.json";

describe("процентили SAT по официальной таблице (sat-percentiles-total)", () => {
  it("точки таблицы — как в факте College Board", () => {
    const f = (facts as { id: string; text: string; excerpt: string }[]).find((x) => x.id === "sat-percentiles-total")!;
    for (const [s, p] of SAT_PERCENTILES.total) expect(f.excerpt).toMatch(new RegExp(`${s} \\| \\d+ \\| ${p}\\b`));
    for (const [s, p] of SAT_PERCENTILES.rw) expect(f.text).toContain(`${s} — ${p}`);
    for (const [s, p] of SAT_PERCENTILES.math) expect(f.text).toContain(`${s} — ${p}`);
    expect(satPercentile(1200, "total")).toEqual({ kind: "exact", score: 1200, pct: 75 });
    expect(satPercentile(1400, "total")).toEqual({ kind: "exact", score: 1400, pct: 93 });
  });
  it("между точками — «между», без придуманных чисел; за краями — «ниже» и «выше»", () => {
    expect(satPercentile(1250, "total")).toEqual({ kind: "between", low: { score: 1200, pct: 75 }, high: { score: 1300, pct: 85 } });
    expect(satPercentile(550, "rw")).toEqual({ kind: "between", low: { score: 500, pct: 43 }, high: { score: 600, pct: 72 } });
    expect(satPercentile(450, "math")).toEqual({ kind: "below", score: 500, pct: 50 });
    expect(satPercentile(760, "rw")).toEqual({ kind: "above", score: 700, pct: 92 });
    expect(percentileValue(satPercentile(550, "rw"))).toBe("43–72");
    expect(percentileValue(satPercentile(450, "math"))).toBe("ниже 50");
    expect(percentileValue(satPercentile(780, "math"))).toBe("выше 91");
    expect(percentileValue(satPercentile(600, "math"))).toBe("75");
    expect(percentileTable("math")).toBe("500 — 50 · 600 — 75 · 700 — 91");
    expect(percentileLabel(satPercentile(550, "rw"))).toBe("≈ 43–72");
    expect(percentileLabel(satPercentile(450, "math"))).toBe("ниже 50");
  });
  it("для диапазона берётся середина с шагом 10", () => {
    expect(rangeMid(560, 640)).toBe(600);
    expect(rangeMid(570, 620)).toBe(600);
    expect(rangeMid(200, 260)).toBe(230);
    const c = satScoreContext(560, 640, "rw");
    expect(c.value).toBe("72");
    expect(c.detail).toContain("600");
  });
});

describe("пороги готовности (sat-benchmarks)", () => {
  it("480 RW и 530 Math", () => {
    expect(SAT_BENCHMARKS).toEqual({ rw: 480, math: 530 });
    const f = (facts as { id: string; excerpt: string }[]).find((x) => x.id === "sat-benchmarks")!;
    expect(f.excerpt).toContain("480 for the Reading and Writing section and 530 for the Math section");
  });
  it("весь диапазон выше — выше порога; весь ниже — ниже; порог внутри — около", () => {
    expect(benchmarkStatus(540, 600, "math").status).toBe("above");
    expect(benchmarkStatus(530, 590, "math").status).toBe("above");
    expect(benchmarkStatus(460, 520, "math").status).toBe("below");
    expect(benchmarkStatus(500, 560, "math").status).toBe("near");
    expect(benchmarkStatus(470, 530, "rw").status).toBe("near");
    expect(benchmarkStatus(420, 470, "rw").text).toContain("480");
  });
});
