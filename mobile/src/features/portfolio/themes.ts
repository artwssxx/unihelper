import type { PortfolioSnapshot } from "@/lib/portfolio";

// Цвета публичной страницы /p/<адрес> — те же, что в components/portfolio/PortfolioView.tsx сайта (THEMES).
// Страница выглядит одинаково днём и ночью: это сайт ученика, а не оформление приложения.

export type PageTheme = {
  page: string; ink: string; muted: string; card: string; line: string; heroInk: string;
  /** Фон шапки: сплошной цвет или градиент 135° (сверху слева → снизу справа). */
  hero: (accent: string) => string[];
  /** Мягкое свечение в правом верхнем углу шапки (radial-gradient сайта). */
  glow?: (accent: string) => { color: string; opacity: number };
  /** Светлая шапка — тёмные значки строки состояния. */
  lightHero: boolean;
};

export const PAGE_THEMES: Record<PortfolioSnapshot["template"], PageTheme> = {
  minimal: { page: "#FFFFFF", ink: "#111834", muted: "#566079", card: "#F5F6FA", line: "rgba(17,24,52,0.1)", heroInk: "#111834", hero: () => ["#FFFFFF", "#FFFFFF"], lightHero: true },
  creative: { page: "#FFF8F3", ink: "#111834", muted: "#5B5470", card: "#FFFFFF", line: "rgba(17,24,52,0.08)", heroInk: "#FFFFFF", hero: (a) => [a, "#EE7F4F"], lightHero: false },
  academic: { page: "#FBFAF7", ink: "#1B1F2E", muted: "#5A5F70", card: "#FFFFFF", line: "rgba(27,31,46,0.12)", heroInk: "#FFFFFF", hero: () => ["#1B1F2E", "#1B1F2E"], lightHero: false },
  bold: { page: "#F5F6FA", ink: "#111834", muted: "#566079", card: "#FFFFFF", line: "rgba(17,24,52,0.08)", heroInk: "#FFFFFF", hero: (a) => [a, "#4B4DDB"], glow: () => ({ color: "#EE7F4F", opacity: 0.33 }), lightHero: false },
  night: { page: "#0A0E1C", ink: "#EAEEF8", muted: "#A3ADC6", card: "#131B34", line: "rgba(255,255,255,0.1)", heroInk: "#EAEEF8", hero: () => ["#0E1427", "#0E1427"], glow: (a) => ({ color: a, opacity: 0.4 }), lightHero: false },
};

export const themeOf = (s: Pick<PortfolioSnapshot, "template">) => PAGE_THEMES[s.template] ?? PAGE_THEMES.minimal;

/** Цвет с прозрачностью: «#2F62E8» + 0.12 → rgba(…). */
export function withAlpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Цвета для своего выбора (Pro): спокойные и яркие, все читаются на белом. */
export const EXTRA_COLORS = ["#4B4DDB", "#7C3AED", "#C026D3", "#DB2777", "#DC2626", "#B45309", "#0E7490", "#0EA5E9", "#0F766E", "#111834"];
