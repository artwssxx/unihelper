import { describe, expect, it } from "vitest";
import { DEFAULT_SEASON, parseSeason, seasonAllowed, seasonFlags, seasonParts } from "./season";

describe("season", () => {
  it("parses stored values and falls back to defaults", () => {
    expect(parseSeason(null)).toEqual(DEFAULT_SEASON);
    expect(parseSeason({ winter: true, snow: false, garland: "yes" })).toEqual({ winter: true, snow: false, garland: true, caps: true });
  });
  it("is off unless the main switch is on", () => {
    expect(seasonParts({ ...DEFAULT_SEASON, winter: false }, "/")).toEqual({ snow: false, garland: false, caps: false });
    expect(seasonParts({ ...DEFAULT_SEASON, winter: true }, "/")).toEqual({ snow: true, garland: true, caps: true });
    expect(seasonParts({ winter: true, snow: false, garland: true, caps: false }, "/dashboard")).toEqual({ snow: false, garland: true, caps: false });
  });
  it("keeps the exam, admin, certificates and public portfolios quiet", () => {
    for (const p of ["/mocks/run", "/mocks/run/x", "/admin", "/admin/season", "/cert/UH-1", "/p/aziz"]) expect(seasonAllowed(p)).toBe(false);
    for (const p of ["/", "/dashboard", "/mocks", "/mocks/report", "/programs", "/pricing"]) expect(seasonAllowed(p)).toBe(true);
    expect(seasonParts({ ...DEFAULT_SEASON, winter: true }, "/mocks/run").snow).toBe(false);
  });
  it("encodes flags for the head script", () => {
    expect(seasonFlags({ ...DEFAULT_SEASON, winter: false })).toBe("");
    expect(seasonFlags({ winter: true, snow: true, garland: false, caps: true })).toBe("wsc");
  });
});
