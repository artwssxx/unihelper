import { z } from "zod";

// Режим школы: раздел поступления открывается в оформлении школы из my.school.
// my.school отдаёт бренд школы (/api/schools/<slug>/brand); здесь — проверка этих данных
// и перевод в токены дизайна UniHelper (CSS-переменные из app/globals.css).
// Только оформление: никаких данных учеников между сервисами не ходит.

export const SCHOOL_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const palette = z.object({
  primary: HEX,
  primaryText: HEX,
  accent: HEX,
  accentText: HEX,
});

/** Шрифты, которые можно подключить из Google Fonts (все с кириллицей). */
export const SCHOOL_FONTS = ["Manrope", "Inter", "Montserrat", "Playfair Display", "PT Serif", "Nunito", "Rubik", "Unbounded", "Golos Text", "JetBrains Mono"] as const;
type SchoolFont = (typeof SCHOOL_FONTS)[number];

export const schoolBrandSchema = z.object({
  version: z.literal(1),
  slug: z.string().regex(SCHOOL_SLUG_RE),
  name: z.object({ ru: z.string().min(1).max(120), uz: z.string().min(1).max(120) }),
  shortName: z.string().min(1).max(40),
  appName: z.string().min(1).max(40),
  portalUrl: z.url(),
  logoUrl: z.url(),
  admission: z.boolean(),
  font: z.object({ heading: z.string(), body: z.string() }),
  colors: z.object({ light: palette, dark: palette }),
});

export type SchoolBrandInput = z.infer<typeof schoolBrandSchema>;

/** То, что получает браузер: подписи, ссылки и готовый CSS. */
export interface SchoolBrand {
  slug: string;
  name: { ru: string; uz: string };
  shortName: string;
  appName: string;
  portalUrl: string;
  logoUrl: string;
  css: string;
}

// ——— цвет ———

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const hex = ([r, g, b]: RGB) => "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

function lum(h: string): number {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgb(h);
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}

export function contrast(a: string, b: string): number {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Затемняет цвет, пока белый текст на нём не станет читаемым (кнопки UniHelper — белый текст на --pri). */
export function darkenForWhite(color: string, target: number): string {
  for (let i = 0; i <= 20; i++) {
    const c = mix(color, "#000000", i * 0.05);
    if (contrast(c, "#ffffff") >= target) return c;
  }
  return "#000000";
}

const rgba = (h: string, a: number) => {
  const [r, g, b] = rgb(h);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

function fontHref(families: SchoolFont[]): string {
  const q = families.map((f) => `family=${f.replace(/ /g, "+")}:wght@400;500;600;700;800`).join("&");
  return `https://fonts.googleapis.com/css2?${q}&display=swap`;
}

const isFont = (f: string): f is SchoolFont => (SCHOOL_FONTS as readonly string[]).includes(f);

/**
 * CSS режима школы. Переменные ставятся на html[data-school] — специфичнее :root и
 * [data-theme="dark"] из globals.css, поэтому перекрывают бренд UniHelper в обеих темах.
 */
export function schoolCss(b: SchoolBrandInput): string {
  const L = b.colors.light;
  const D = b.colors.dark;

  const pri = darkenForWhite(L.primary, 4.5);
  const pri2 = darkenForWhite(mix(L.primary, L.accent, 0.3), 4.5);
  const acc = darkenForWhite(L.accent, 3);
  const light = {
    "--pri": pri,
    "--pri2": pri2,
    "--pri-tint": mix("#ffffff", L.primary, 0.11),
    "--pri-text": L.primaryText,
    "--pri-deep": mix(pri, "#000000", 0.18),
    "--primary-mid": mix("#ffffff", L.primary, 0.45),
    "--primary-soft-2": mix("#ffffff", L.primary, 0.22),
    "--acc": acc,
    "--acc-tint": mix("#ffffff", L.accent, 0.14),
    "--acc-text": L.accentText,
    "--acc-strong": mix(acc, "#000000", 0.15),
    "--acc-soft": mix("#ffffff", L.accent, 0.45),
    "--glow1": rgba(L.primary, 0.2),
    "--glow2": rgba(L.accent, 0.16),
  };
  const dpri = darkenForWhite(D.primary, 3.5);
  const dark = {
    "--pri": dpri,
    "--pri2": darkenForWhite(mix(D.primary, D.accent, 0.3), 3.5),
    "--pri-tint": rgba(D.primary, 0.15),
    "--pri-text": D.primaryText,
    "--primary-mid": mix(dpri, "#000000", 0.3),
    "--primary-soft-2": rgba(D.primary, 0.28),
    "--acc": D.accent,
    "--acc-tint": rgba(D.accent, 0.14),
    "--acc-text": D.accentText,
    "--acc-soft": D.accent,
    "--glow1": rgba(D.primary, 0.22),
    "--glow2": rgba(D.accent, 0.13),
  };
  const block = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(";");

  const fonts = [b.font.body, b.font.heading].filter(isFont).filter((f, i, a) => a.indexOf(f) === i);
  const body = isFont(b.font.body) ? b.font.body : null;
  const head = isFont(b.font.heading) ? b.font.heading : null;
  let css = fonts.length ? `@import url("${fontHref(fonts)}");` : "";
  css += `html[data-school]{${block(light)}}`;
  css += `html[data-school][data-theme="dark"]{${block(dark)}}`;
  // next/font ставит --font-manrope классом на <body>, поэтому перекрываем там же.
  if (body) css += `html[data-school] body{--font-manrope:"${body}"}`;
  if (head && head !== body) css += `html[data-school] main h1{font-family:"${head}",var(--font-manrope),system-ui,sans-serif;letter-spacing:-0.01em}`;
  return css;
}

/** Проверяет ответ my.school и готовит бренд для браузера; null — данные негодные. */
export function toSchoolBrand(raw: unknown, trustedOrigin: string): SchoolBrand | null {
  const parsed = schoolBrandSchema.safeParse(raw);
  if (!parsed.success) return null;
  const b = parsed.data;
  // Ссылки — только на сам my.school: логотип и «назад» не уведут на чужой сайт.
  const sameOrigin = (u: string) => {
    try {
      return new URL(u).origin === new URL(trustedOrigin).origin;
    } catch {
      return false;
    }
  };
  if (!sameOrigin(b.portalUrl) || !sameOrigin(b.logoUrl) || !b.admission) return null;
  return { slug: b.slug, name: b.name, shortName: b.shortName, appName: b.appName, portalUrl: b.portalUrl, logoUrl: b.logoUrl, css: schoolCss(b) };
}
