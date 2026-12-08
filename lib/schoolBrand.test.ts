import { describe, expect, it } from "vitest";
import { contrast, darkenForWhite, schoolCss, toSchoolBrand } from "./schoolBrand";

const ORIGIN = "https://my-school-uz.vercel.app";
const pal = (primary: string) => ({ primary, primaryText: "#1f3a6d", accent: "#c9a227", accentText: "#8d711b" });
const brand = (over: Record<string, unknown> = {}) => ({
  version: 1,
  slug: "chinor",
  name: { ru: "Школа", uz: "Maktab" },
  shortName: "Chinor",
  appName: "my.chinor",
  portalUrl: `${ORIGIN}/s/chinor/app`,
  logoUrl: `${ORIGIN}/api/schools/chinor/logo.svg`,
  admission: true,
  scheme: "light",
  font: { heading: "Playfair Display", body: "Inter" },
  colors: { light: pal("#1f3a6d"), dark: pal("#5e7196") },
  ...over,
});

describe("school brand", () => {
  it("белый текст на кнопках читается даже у светлого бренда", () => {
    const lime = darkenForWhite("#a3e635", 4.5);
    expect(contrast(lime, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(darkenForWhite("#1f3a6d", 4.5)).toBe("#1f3a6d");
  });

  it("строит CSS для обеих тем и подключает шрифты", () => {
    const css = schoolCss(brand() as never);
    expect(css).toContain('html[data-school]{--pri:#1f3a6d');
    expect(css).toContain('html[data-school][data-theme="dark"]{');
    expect(css).toContain("family=Inter");
    expect(css).toContain('--font-manrope:"Inter"');
    expect(css.startsWith("@import")).toBe(true);
  });

  it("отклоняет чужие ссылки, плохие цвета и школы без поступления", () => {
    expect(toSchoolBrand(brand(), ORIGIN)?.slug).toBe("chinor");
    expect(toSchoolBrand(brand({ logoUrl: "https://evil.example/x.svg" }), ORIGIN)).toBeNull();
    expect(toSchoolBrand(brand({ colors: { light: pal("red;}body{x:1"), dark: pal("#000000") } }), ORIGIN)).toBeNull();
    expect(toSchoolBrand(brand({ admission: false }), ORIGIN)).toBeNull();
    expect(toSchoolBrand(brand({ slug: "../x" }), ORIGIN)).toBeNull();
  });

  it("неизвестный шрифт не подключается", () => {
    const css = schoolCss(brand({ font: { heading: "Comic Sans", body: "x;}" } }) as never);
    expect(css).not.toContain("@import");
    expect(css).not.toContain("--font-manrope");
  });
});
