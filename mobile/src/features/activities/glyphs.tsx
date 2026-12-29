import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки экранов «Активности» и «Разбор заявки» (в духе components/icons.tsx сайта), без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  back: P("m15 6-6 6 6 6"),
  close: P("M6 6l12 12M18 6 6 18"),
  chevron: P("m9 6 6 6-6 6"),
  up: P("m6 15 6-6 6 6"),
  down: P("m6 9 6 6 6-6"),
  plus: P("M12 5v14M5 12h14"),
  minus: P("M5 12h14"),
  trash: <>{P("M4 7h16")}{P("M9.5 7V4.5h5V7")}{P("M6 7l1 13h10l1-13")}{P("M10 11v5.5M14 11v5.5")}</>,
  spark: <>{P("M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z")}{P("M18.5 14.5v5M16 17h5")}</>,
  copy: <><Rect x={8.5} y={8.5} width={11.5} height={11.5} rx={2.5} />{P("M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5")}</>,
  share: <>{P("M12 3.5v11")}{P("m7.5 8 4.5-4.5L16.5 8")}{P("M5 13v5.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V13")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  check: P("m5 12 5 5 9-10"),
  alert: <><Circle cx={12} cy={12} r={9} />{P("M12 7.5v5.5M12 16.5h.01")}</>,
  bulb: <>{P("M9.5 18h5M10.5 21h3")}{P("M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z")}</>,
  medal: <><Circle cx={12} cy={9} r={5.5} />{P("M9 13.8 7.5 21l4.5-2.6 4.5 2.6-1.5-7.2")}{P("M12 6.6v4.8")}</>,
  target: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5} /><Circle cx={12} cy={12} r={1.2} /></>,
  clock: <><Circle cx={12} cy={12} r={9} />{P("M12 7v5l3.2 2")}</>,
  history: <>{P("M3.5 12a8.5 8.5 0 1 0 2.6-6.1")}{P("M3.5 4.5v4.5H8")}{P("M12 8v4l3 2")}</>,
  book: <>{P("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z")}{P("M4 21V5")}</>,
  timer: <><Circle cx={12} cy={13} r={8} />{P("M12 9v4l2 2M9 2h6")}</>,
  grad: <>{P("M2 9l10-5 10 5-10 5z")}{P("M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5")}</>,
  flag: <>{P("M5.5 21V4")}{P("M5.5 4.5h11l-2.2 4 2.2 4h-11")}</>,
  eye: <>{P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z")}<Circle cx={12} cy={12} r={3} /></>,
  link: <>{P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1")}{P("M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1")}</>,
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
  sort: <>{P("M7.5 4v16M3.5 8l4-4 4 4")}{P("M16.5 20V4M12.5 16l4 4 4-4")}</>,
  layers: <>{P("M12 3 2.5 8 12 13l9.5-5z")}{P("M2.5 12.5 12 17.5l9.5-5")}{P("M2.5 17 12 22l9.5-5")}</>,
  refresh: <>{P("M20 11a8 8 0 1 0-2.3 5.7")}{P("M20 4v7h-7")}</>,
  cloud: <>{P("M7 18.5h10a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.4 1.6A3.8 3.8 0 0 0 7 18.5z")}</>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color, width = 2 }: { name: GlyphName; size?: number; color: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
