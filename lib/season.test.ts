import { describe, expect, it } from "vitest";
import { DEFAULT_SEASON, greetingKind, parseSeason, seasonAllowed, seasonParts } from "./season";

describe("season", () => {
  it("parses stored values and falls back to defaults", () => {
    expect(parseSeason(null)).toEqual(DEFAULT_SEASON);
    expect(parseSeason({ winter: true, snow: false, garland: "yes" })).toEqual({ winter: true, snow: false, garland: true, caps: true, decor: true, greeting: true });
  });
  it("is off unless the main switch is on", () => {
    expect(seasonParts({ ...DEFAULT_SEASON, winter: false }, "/")).toEqual({ snow: false, garland: false, caps: false, decor: false, greeting: false });
    expect(seasonParts({ ...DEFAULT_SEASON, winter: true }, "/")).toEqual({ snow: true, garland: true, caps: true, decor: true, greeting: true });
    expect(seasonParts({ ...DEFAULT_SEASON, winter: true, snow: false, caps: false, decor: false }, "/dashboard")).toEqual({ snow: false, garland: true, caps: false, decor: false, greeting: true });
  });
  it("keeps the exam, admin, certificates and public portfolios quiet", () => {
    for (const p of ["/mocks/run", "/mocks/run/x", "/admin", "/admin/season", "/cert/UH-1", "/p/aziz", "/muns/chair/K7MPQ2", "/muns/chair/K7MPQ2/display"]) expect(seasonAllowed(p)).toBe(false);
    for (const p of ["/", "/dashboard", "/mocks", "/mocks/report", "/programs", "/pricing", "/muns", "/muns/chair"]) expect(seasonAllowed(p)).toBe(true);
    expect(seasonParts({ ...DEFAULT_SEASON, winter: true }, "/mocks/run").snow).toBe(false);
  });
  it("greets by the Tashkent calendar", () => {
    expect(greetingKind(new Date("2026-12-28T10:00:00Z"))).toEqual({ kind: "soon", year: 2027 });
    expect(greetingKind(new Date("2026-12-31T19:30:00Z"))).toEqual({ kind: "ny", year: 2027 }); // уже 1 января в Ташкенте
    expect(greetingKind(new Date("2027-01-14T12:00:00Z"))).toEqual({ kind: "ny", year: 2027 });
    expect(greetingKind(new Date("2027-01-20T12:00:00Z"))).toBeNull();
    expect(greetingKind(new Date("2026-11-30T12:00:00Z"))).toBeNull();
  });
});
