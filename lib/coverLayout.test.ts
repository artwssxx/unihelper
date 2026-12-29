import { describe, expect, it } from "vitest";
import { coverPlan, coverSrc, coverWidthFor, frameColors, isOurCover } from "./coverLayout";

const SB = "https://abcd.supabase.co";
const OUR = `${SB}/storage/v1/object/public/event-covers/2026-11/x.jpg`;

describe("isOurCover", () => {
  it("только наша корзина event-covers по https", () => {
    expect(isOurCover(OUR, SB)).toBe(true);
    expect(isOurCover(`${SB}/storage/v1/object/public/other/x.jpg`, SB)).toBe(false);
    expect(isOurCover("https://evil.example/storage/v1/object/public/event-covers/x.jpg", SB)).toBe(false);
    expect(isOurCover(OUR.replace("https", "http"), SB)).toBe(false);
    expect(isOurCover(`${SB}/storage/v1/object/public/event-covers/../secret`, SB)).toBe(false);
    expect(isOurCover("/landing/x.webp", SB)).toBe(false);
    expect(isOurCover(OUR, undefined)).toBe(false);
  });
});

describe("coverSrc и ширина", () => {
  it("нашу обложку ведёт через сервис, чужую — как есть", () => {
    expect(coverSrc(OUR, SB, 640)).toBe(`/api/cover?u=${encodeURIComponent(OUR)}&w=640`);
    expect(coverSrc(OUR, SB, 1280, "https://site")).toMatch(/^https:\/\/site\/api\/cover\?u=/);
    expect(coverSrc("https://img.example/a.png", SB, 640)).toBe("https://img.example/a.png");
    expect(coverSrc(null, SB, 640)).toBeNull();
  });
  it("ширина с учётом плотности экрана", () => {
    expect(coverWidthFor(360, 1)).toBe(640);
    expect(coverWidthFor(360, 2)).toBe(1280);
    expect(coverWidthFor(800, 3)).toBe(1280);
  });
});

describe("coverPlan", () => {
  it("почти 16:9 — заполнить кадр", () => {
    expect(coverPlan(1920, 1080, 1280)).toEqual({ mode: "crop", w: 1280, h: 720 });
    expect(coverPlan(1600, 1000, 640)).toEqual({ mode: "crop", w: 640, h: 360 });
  });
  it("вертикальная афиша — целиком по высоте в рамке, по центру", () => {
    const p = coverPlan(1080, 1350, 1280);
    expect(p.mode).toBe("frame");
    if (p.mode !== "frame") return;
    expect(p.box.h).toBe(Math.round(720 * 0.88));
    expect(p.box.w).toBeLessThan(p.w);
    expect(p.box.left * 2 + p.box.w).toBeCloseTo(1280, -1);
    expect(p.box.top * 2 + p.box.h).toBeCloseTo(720, -1);
  });
  it("мелкая картинка не раздувается больше чем в 2,4 раза — карточка на фоне", () => {
    const p = coverPlan(250, 138, 1280);
    expect(p.mode).toBe("frame");
    if (p.mode === "frame") expect(p.box.w).toBe(600);
    const sq = coverPlan(225, 225, 1280);
    if (sq.mode === "frame") expect(sq.box.h).toBe(540);
  });
  it("очень широкая — целиком по ширине", () => {
    const p = coverPlan(3000, 800, 1280);
    expect(p.mode).toBe("frame");
    if (p.mode === "frame") expect(p.box.w).toBe(Math.round(1280 * 0.88));
  });
});

describe("frameColors", () => {
  it("светлее сверху, темнее снизу", () => {
    const c = frameColors({ r: 200, g: 60, b: 40 });
    expect(c.top).toMatch(/^#[0-9a-f]{6}$/);
    const lum = (h: string) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
    expect(lum(c.top)).toBeGreaterThan(lum(c.bottom));
  });
});
