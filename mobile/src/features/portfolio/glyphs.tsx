import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки экрана «Портфолио» (в духе components/icons.tsx сайта), без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  back: P("m15 6-6 6 6 6"),
  close: P("M6 6l12 12M18 6 6 18"),
  up: P("m6 15 6-6 6 6"),
  chevron: P("m9 6 6 6-6 6"),
  down: P("m6 9 6 6 6-6"),
  plus: P("M12 5v14M5 12h14"),
  check: P("m5 12 5 5 9-10"),
  grip: <>{P("M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  trash: <>{P("M4 7h16")}{P("M9.5 7V4.5h5V7")}{P("M6 7l1 13h10l1-13")}{P("M10 11v5.5M14 11v5.5")}</>,
  spark: <>{P("M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z")}{P("M18.5 14.5v5M16 17h5")}</>,
  copy: <><Rect x={8.5} y={8.5} width={11.5} height={11.5} rx={2.5} />{P("M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5")}</>,
  share: <>{P("M12 3.5v11")}{P("m7.5 8 4.5-4.5L16.5 8")}{P("M5 13v5.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V13")}</>,
  external: <>{P("M14 4h6v6")}{P("M20 4 11 13")}{P("M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")}</>,
  globe: <><Circle cx={12} cy={12} r={9} />{P("M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18")}</>,
  link: <>{P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1")}{P("M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1")}</>,
  eye: <>{P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z")}<Circle cx={12} cy={12} r={3} /></>,
  eyeOff: <>{P("M3 3l18 18")}{P("M10.6 5.6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.9 0 3.5-.6 4.9-1.5")}{P("M9.9 9.9a3 3 0 0 0 4.2 4.2")}</>,
  lock: <><Rect x={4.5} y={10.5} width={15} height={10} rx={2.5} />{P("M8 10.5V7.5a4 4 0 0 1 8 0v3")}</>,
  star: P("M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
  coin: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5.5} />{P("M10.5 10v2.6a1.5 1.5 0 0 0 3 0V10")}</>,
  alert: <><Circle cx={12} cy={12} r={9} />{P("M12 7.5v5.5M12 16.5h.01")}</>,
  bulb: <>{P("M9.5 18h5M10.5 21h3")}{P("M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z")}</>,
  shield: P("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"),
  palette: <>{P("M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.9 0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.4 0-1.1.9-1.9 2-1.9H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z")}<Circle cx={7.5} cy={11} r={1} /><Circle cx={10} cy={7} r={1} /><Circle cx={15} cy={7.5} r={1} /></>,
  text: <>{P("M4 6h16M4 12h16M4 18h10")}</>,
  tag: <>{P("M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z")}<Circle cx={8} cy={8} r={1.3} /></>,
  layers: <>{P("M12 3 2.5 8 12 13l9.5-5z")}{P("M2.5 12.5 12 17.5l9.5-5")}{P("M2.5 17 12 22l9.5-5")}</>,
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
  phone: <><Rect x={6} y={2.5} width={12} height={19} rx={3} />{P("M11 18.5h2")}</>,
  mail: <><Rect x={3} y={5} width={18} height={14} rx={2.5} />{P("m4 7 8 6 8-6")}</>,
  pin: <>{P("M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z")}<Circle cx={12} cy={9.5} r={2.5} /></>,
  chart: <>{P("M4 20V10M10 20V4M16 20v-7M21 20H3")}</>,
  badge: <><Circle cx={12} cy={9} r={5.5} />{P("M9 13.8 7.5 21l4.5-2.6 4.5 2.6-1.5-7.2")}</>,
  cloud: P("M7 18.5h10a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.4 1.6A3.8 3.8 0 0 0 7 18.5z"),
  refresh: <>{P("M20 11a8 8 0 1 0-2.3 5.7")}{P("M20 4v7h-7")}</>,
  book: <>{P("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z")}{P("M4 21V5")}</>,
  folder: P("M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"),
  medal: <><Circle cx={12} cy={9} r={5.5} />{P("M9 13.8 7.5 21l4.5-2.6 4.5 2.6-1.5-7.2")}{P("M12 6.6v4.8")}</>,
  flame: P("M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-5.5 1-8.5z"),
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color, width = 2 }: { name: GlyphName; size?: number; color: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}

/** Иконка встроенного раздела портфолио. */
export const SECTION_GLYPH: Record<string, GlyphName> = {
  about: "user", projects: "folder", achievements: "medal", activities: "flame", tests: "chart", contact: "phone",
};
export const BLOCK_GLYPH: Record<"text" | "links" | "skills", GlyphName> = { text: "text", links: "link", skills: "tag" };
