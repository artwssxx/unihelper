import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки раздела «Эссе» — в духе components/icons.tsx сайта, без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  back: P("m15 6-6 6 6 6"),
  close: P("M6 6l12 12M18 6 6 18"),
  plus: P("M12 5v14M5 12h14"),
  chevron: P("m9 6 6 6-6 6"),
  check: P("m5 12 5 5 9-10"),
  alert: <>{P("M12 4 2.8 19.5h18.4z")}{P("M12 10v4.5M12 17.2v.3")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  doc: <>{P("M6 3h8l4 4v14H6z")}{P("M14 3v4h4M9 12h6M9 16h4")}</>,
  quote: <>{P("M9 7H6a2 2 0 0 0-2 2v3h5V7zM9 12c0 3-1.5 4.5-4 5")}{P("M19 7h-3a2 2 0 0 0-2 2v3h5V7zM19 12c0 3-1.5 4.5-4 5")}</>,
  paragraphs: P("M4 6h16M4 10h11M4 15h16M4 19h9"),
  eye: <>{P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z")}<Circle cx={12} cy={12} r={3} /></>,
  target: <><Circle cx={12} cy={12} r={8.5} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={0.8} /></>,
  layers: <>{P("m12 3 9 5-9 5-9-5z")}{P("m3 13 9 5 9-5")}</>,
  history: <>{P("M3.5 12a8.5 8.5 0 1 0 2.6-6.1")}{P("M3 4v4.5h4.5")}{P("M12 8v4.5l3 2")}</>,
  trash: <>{P("M4 7h16M10 11v6M14 11v6")}{P("M6 7l1 13h10l1-13M9 7V4h6v3")}</>,
  flame: P("M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-5.5 1-8.5z"),
  spark: P("M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"),
  lock: <><Rect x={5} y={10.5} width={14} height={10} rx={2.5} />{P("M8 10.5V8a4 4 0 0 1 8 0v2.5")}</>,
  grad: <>{P("M2 9l10-5 10 5-10 5z")}{P("M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5")}</>,
  refresh: <>{P("M20 11a8 8 0 1 0-2.3 5.7")}{P("M20 4v7h-7")}</>,
  restore: <>{P("M4 12a8 8 0 1 0 2.3-5.7")}{P("M4 4v4.5h4.5")}</>,
  save: <>{P("M5 4h11l3 3v13H5z")}{P("M8 4v5h7V4M8 20v-6h8v6")}</>,
  keyboard: <><Rect x={2.5} y={5} width={19} height={11} rx={2} />{P("M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 12.5h10")}{P("m9 19 3 2.5 3-2.5")}</>,
  timer: <><Circle cx={12} cy={13} r={8} />{P("M12 9v4l2 2M9 2h6")}</>,
  cloudOff: <>{P("M7 18h10.5a3.5 3.5 0 0 0 .6-6.95A6 6 0 0 0 6.6 9.2 4.5 4.5 0 0 0 7 18z")}{P("M3 3l18 18")}</>,
  cloudOk: <>{P("M7 18h10.5a3.5 3.5 0 0 0 .6-6.95A6 6 0 0 0 6.6 9.2 4.5 4.5 0 0 0 7 18z")}{P("m9.5 13.5 2 2 3.5-4")}</>,
  bulb: <>{P("M9 18h6M10 21h4")}{P("M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z")}</>,
  coin: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5.5} />{P("M10.5 10v2.6a1.5 1.5 0 0 0 3 0V10")}</>,
  star: P("M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color = "#fff", width = 2 }: { name: GlyphName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
