import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки карточек и повторения (в стиле src/ui/Icon.tsx): переворот, стопка, жесты, корзина.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  close: P("M6 6l12 12M18 6 6 18"),
  back: P("m15 6-6 6 6 6"),
  flip: <>{P("M4 12a8 8 0 0 1 13.7-5.6L20 8.5")}{P("M20 4v4.5h-4.5")}{P("M20 12a8 8 0 0 1-13.7 5.6L4 15.5")}{P("M4 20v-4.5h4.5")}</>,
  stack: <><Rect x={4} y={7} width={13} height={13} rx={2.5} />{P("M8 4h9.5A2.5 2.5 0 0 1 20 6.5V16")}</>,
  plus: P("M12 5v14M5 12h14"),
  check: P("m5 12.5 4.5 4.5L19 7"),
  trash: <>{P("M4 7h16")}{P("M9.5 7V4.5h5V7")}{P("M6.5 7l1 13h9l1-13")}{P("M10.5 11v5.5M13.5 11v5.5")}</>,
  pen: <>{P("M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z")}{P("M14.5 6.3l3.2 3.2")}</>,
  up: P("m6 15 6-6 6 6"),
  down: P("m6 9 6 6 6-6"),
  left: P("m15 6-6 6 6 6"),
  right: P("m9 6 6 6-6 6"),
  flame: P("M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-5.5 1-8.5z"),
  spark: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  wand: <>{P("M4 20 15 9")}{P("M14 4v3M12.5 5.5h3M19 9v3M17.5 10.5h3")}{P("M17 15.5v2M16 16.5h2")}</>,
  list: P("M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"),
  keyboard: <><Rect x={3} y={6} width={18} height={12} rx={2.5} />{P("M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M8 14.5h8")}</>,
  choice: <><Circle cx={6.5} cy={7} r={2.2} />{P("M11 7h9")}<Circle cx={6.5} cy={17} r={2.2} />{P("M11 17h9")}</>,
  mix: <>{P("M4 7h3.5c3.5 0 5.5 10 9 10H20")}{P("M4 17h3.5c1.4 0 2.5-1.6 3.4-3.5M13.1 10.5c.9-1.9 2-3.5 3.4-3.5H20")}{P("m17.5 4.5 2.5 2.5-2.5 2.5M17.5 14.5l2.5 2.5-2.5 2.5")}</>,
  reverse: <>{P("M7 4 4 7l3 3")}{P("M4 7h11a5 5 0 0 1 0 10h-2")}{P("M10 20l3-3-3-3")}</>,
  target: <><Circle cx={12} cy={12} r={8.5} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={0.8} /></>,
  clock: <><Circle cx={12} cy={12} r={8.5} />{P("M12 7.5V12l3 2")}</>,
  doc: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5M10 13h6M10 17h4")}</>,
  chat: P("M4 5h16v11H8l-4 4z"),
  warn: <>{P("M12 4 2.8 19.5h18.4z")}{P("M12 10v4.5M12 17.2h.01")}</>,
  checkCircle: <><Circle cx={12} cy={12} r={9} />{P("m8 12.3 2.8 2.8L16.2 9.5")}</>,
  xCircle: <><Circle cx={12} cy={12} r={9} />{P("M9 9l6 6M15 9l-6 6")}</>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 22, color = "#fff", width = 2, fill = "none" }: { name: GlyphName; size?: number; color?: string; width?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
