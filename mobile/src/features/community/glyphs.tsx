import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки раздела «Комьюнити» — в духе components/icons.tsx сайта, без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  back: P("m15 6-6 6 6 6"),
  close: P("M6 6l12 12M18 6 6 18"),
  plus: P("M12 5v14M5 12h14"),
  chevron: P("m9 6 6 6-6 6"),
  check: P("m5 12 5 5 9-10"),
  more: <><Circle cx={5} cy={12} r={1.3} /><Circle cx={12} cy={12} r={1.3} /><Circle cx={19} cy={12} r={1.3} /></>,
  send: <>{P("M21 3 10 14")}{P("m21 3-7 18-4-7-7-4z")}</>,
  chat: <>{P("M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4z")}{P("M8.5 9h7M8.5 12h4.5")}</>,
  people: <><Circle cx={9} cy={8} r={3.5} />{P("M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5")}<Circle cx={17} cy={9} r={2.5} />{P("M17 14c2.3 0 4 1.3 4.5 4")}</>,
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
  rocket: <>{P("M12 15c-1.5 0-3-1.5-3-3 0-5 3-8.5 8-9 .5 5-4 8-5 12z")}{P("M9 12l-3 1-2 4 4-1.5M12 15l-1 3-4 2 1.5-4")}<Circle cx={14.5} cy={8.5} r={1.4} /></>,
  flag: <>{P("M5 21V4")}{P("M5 4h11l-2 4 2 4H5")}</>,
  shield: <>{P("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z")}{P("m8.5 12 2.5 2.5 4.5-5")}</>,
  ban: <><Circle cx={12} cy={12} r={8.5} />{P("M6 6l12 12")}</>,
  unlock: <><Rect x={5} y={10.5} width={14} height={10} rx={2.5} />{P("M8 10.5V8a4 4 0 0 1 7.6-1.7")}</>,
  lock: <><Rect x={5} y={10.5} width={14} height={10} rx={2.5} />{P("M8 10.5V8a4 4 0 0 1 8 0v2.5")}</>,
  search: <><Circle cx={11} cy={11} r={7} />{P("m20 20-3.5-3.5")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  trash: <>{P("M4 7h16M10 11v6M14 11v6")}{P("M6 7l1 13h10l1-13M9 7V4h6v3")}</>,
  copy: <><Rect x={8} y={8} width={12} height={12} rx={2.5} />{P("M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8")}</>,
  pin: <>{P("M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z")}<Circle cx={12} cy={9.5} r={2.5} /></>,
  grad: <>{P("M2 9l10-5 10 5-10 5z")}{P("M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5")}</>,
  spark: P("M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"),
  alert: <>{P("M12 4 2.8 19.5h18.4z")}{P("M12 10v4.5M12 17.2v.3")}</>,
  eye: <>{P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z")}<Circle cx={12} cy={12} r={3} /></>,
  eyeOff: <>{P("M3 3l18 18")}{P("M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.5M6.6 6.6C4 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.5-1.2")}{P("M9.9 9.9a3 3 0 0 0 4.2 4.2")}</>,
  star: P("M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
  book: <>{P("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z")}{P("M4 21V5")}</>,
  question: <><Circle cx={12} cy={12} r={9} />{P("M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01")}</>,
  door: <>{P("M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4")}{P("M10 16l4-4-4-4M14 12H4")}</>,
  refresh: <>{P("M20 11a8 8 0 1 0-2.3 5.7")}{P("M20 4v7h-7")}</>,
  verified: <>{P("M12 2.8l2.3 1.7 2.9-.1.9 2.7 2.3 1.7-.9 2.7.9 2.7-2.3 1.7-.9 2.7-2.9-.1L12 21.2l-2.3-1.7-2.9.1-.9-2.7-2.3-1.7.9-2.7-.9-2.7 2.3-1.7.9-2.7 2.9.1z")}{P("m8.8 12 2.2 2.2 4.2-4.4")}</>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color = "#fff", width = 2 }: { name: GlyphName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
