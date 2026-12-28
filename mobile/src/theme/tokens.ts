// Цвета приложения — те же, что у сайта (app/globals.css, токены --nt-*): ночь над облаками и утро над облаками.
export type Theme = {
  dark: boolean;
  bg: string; bgTop: string; glow: string;
  surface: string; surface2: string; line: string; line2: string; fill: string;
  ink: string; muted: string; faint: string;
  eyebrow: string; accent: string; blue: string; acc: string; gold: string;
  cta: [string, string]; onCta: string; ctaGlow: string;
  navy: [string, string]; cardBlue: [string, string]; cardOrange: [string, string];
  good: string; goodBg: string; warn: string; warnBg: string; bad: string; badBg: string; infoBg: string;
  tabBar: string; star: string;
};

export const NIGHT: Theme = {
  dark: true,
  bg: "#0b1433", bgTop: "#17246a", glow: "#2d3f8f",
  surface: "#121d4b", surface2: "#16234f", line: "rgba(255,255,255,0.08)", line2: "rgba(255,255,255,0.16)", fill: "rgba(255,255,255,0.06)",
  ink: "#eef1fa", muted: "#a9b2ca", faint: "#7883a2",
  eyebrow: "#a9bcff", accent: "#8fa8ff", blue: "#5b7cff", acc: "#ee7f4f", gold: "#f6c45f",
  cta: ["#7290ff", "#3f5de9"], onCta: "#ffffff", ctaGlow: "rgba(91,124,255,0.55)",
  navy: ["#24357c", "#131d4a"], cardBlue: ["#4b6dff", "#3046c9"], cardOrange: ["#f58a52", "#c4532a"],
  good: "#6fd394", goodBg: "rgba(111,211,148,0.14)", warn: "#f6c45f", warnBg: "rgba(246,196,95,0.14)", bad: "#ff8a80", badBg: "rgba(255,138,128,0.14)", infoBg: "rgba(143,168,255,0.14)",
  tabBar: "rgba(18,29,75,0.96)", star: "#dfe7ff",
};

export const DAY: Theme = {
  dark: false,
  bg: "#eaf0fd", bgTop: "#ffe9cf", glow: "#ffd9b0",
  surface: "#ffffff", surface2: "#f2f5fc", line: "rgba(17,24,52,0.09)", line2: "rgba(17,24,52,0.18)", fill: "rgba(17,24,52,0.04)",
  ink: "#111834", muted: "#48526b", faint: "#6b748e",
  eyebrow: "#b84a1e", accent: "#2f62e8", blue: "#2f62e8", acc: "#ee7f4f", gold: "#d9931f",
  cta: ["#f6935f", "#ea7440"], onCta: "#14214d", ctaGlow: "rgba(238,127,79,0.45)",
  navy: ["#24357c", "#131d4a"], cardBlue: ["#4b6dff", "#3046c9"], cardOrange: ["#f58a52", "#c4532a"],
  good: "#1f7a3d", goodBg: "#e1f3e7", warn: "#9a5b00", warnBg: "#fdf0d8", bad: "#b42318", badBg: "#fdecea", infoBg: "#e8edfd",
  tabBar: "rgba(255,255,255,0.97)", star: "#ffffff",
};

export const FONT = {
  regular: "Manrope_500Medium",
  semi: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
  heavy: "Manrope_800ExtraBold",
  serif: "InstrumentSerif_400Regular_Italic",
};
