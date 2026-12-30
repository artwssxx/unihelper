import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки экранов моков (в стиле src/ui/Icon.tsx, но свои: флажок, пауза, сетка вопросов, предметы).
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  flag: <>{P("M5 21V4")}{P("M5 4h12l-2.5 4L17 12H5")}</>,
  close: P("M6 6l12 12M18 6 6 18"),
  pause: P("M9 5.5v13M15 5.5v13"),
  play: P("M8 5.5v13l10.5-6.5z"),
  grid: <><Rect x={4} y={4} width={6.5} height={6.5} rx={1.6} /><Rect x={13.5} y={4} width={6.5} height={6.5} rx={1.6} /><Rect x={4} y={13.5} width={6.5} height={6.5} rx={1.6} /><Rect x={13.5} y={13.5} width={6.5} height={6.5} rx={1.6} /></>,
  bulb: <>{P("M9.5 18h5M10.5 21h3")}{P("M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1v.1h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z")}</>,
  math: <>{P("M4 4v16h16")}{P("M7 17c2.2-7 4.4-10 6.5-10S17 9.5 19 13")}<Circle cx={13.5} cy={7} r={0.6} /></>,
  text: <>{P("M4 6h16M4 10.5h16M4 15h9")}{P("M17 13v7M15.5 13h3M15.5 20h3")}</>,
  book: <>{P("M3 5.6C5.6 4.2 8.6 4.3 12 6.4c3.4-2.1 6.4-2.2 9-.8v13.2c-2.6-1.4-5.6-1.3-9 .8-3.4-2.1-6.4-2.2-9-.8z")}{P("M12 6.4v13.4")}</>,
  pen: <>{P("M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z")}{P("M14.5 6.3l3.2 3.2")}</>,
  headphones: <>{P("M4 15v-3a8 8 0 0 1 16 0v3")}<Rect x={3} y={14} width={5} height={7} rx={2} /><Rect x={16} y={14} width={5} height={7} rx={2} /></>,
  mic: <><Rect x={9} y={3} width={6} height={11} rx={3} />{P("M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21")}</>,
  calc: <><Rect x={5} y={3} width={14} height={18} rx={2.5} />{P("M8.5 7.5h7")}<Circle cx={9} cy={12} r={0.5} /><Circle cx={12} cy={12} r={0.5} /><Circle cx={15} cy={12} r={0.5} /><Circle cx={9} cy={16} r={0.5} /><Circle cx={12} cy={16} r={0.5} /><Circle cx={15} cy={16} r={0.5} /></>,
  doc: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5M10 13h6M10 17h4")}</>,
  trend: <>{P("M4 18l5-6 4 3 7-8")}{P("M15 7h5v5")}</>,
  lock: <><Rect x={5} y={11} width={14} height={10} rx={2.5} />{P("M8.5 11V8a3.5 3.5 0 0 1 7 0v3")}</>,
  arrow: P("M5 12h14M13 6l6 6-6 6"),
  retry: <>{P("M20 12a8 8 0 1 1-2.4-5.7")}{P("M20 4.5v4h-4")}</>,
  history: <>{P("M3.5 12a8.5 8.5 0 1 0 2.6-6.1")}{P("M3.5 4.5v3.8h3.8")}{P("M12 8v4.2l2.8 1.8")}</>,
  down: P("m6 9 6 6 6-6"),
  backspace: <>{P("M9 5h11v14H9l-6-7z")}{P("M12.5 9.5l5 5M17.5 9.5l-5 5")}</>,
  check: P("m5 12.5 4.5 4.5L19 7"),
  checkCircle: <><Circle cx={12} cy={12} r={9} />{P("m8 12.3 2.8 2.8L16.2 9.5")}</>,
  xCircle: <><Circle cx={12} cy={12} r={9} />{P("M9 9l6 6M15 9l-6 6")}</>,
  target: <><Circle cx={12} cy={12} r={8.5} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={0.8} /></>,
  layers: <>{P("M12 3 3 8l9 5 9-5z")}{P("M3 13l9 5 9-5")}</>,
  spark: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  rewind: <>{P("M4.5 12a7.5 7.5 0 1 0 2.2-5.3")}{P("M4.5 4.5v3.8h3.8")}{P("M10 10.2v5.6M13 10.2h2.6v5.6H13z")}</>,
  forward: <>{P("M19.5 12a7.5 7.5 0 1 1-2.2-5.3")}{P("M19.5 4.5v3.8h-3.8")}{P("M9 10.2v5.6M12 10.2h2.6v5.6H12z")}</>,
  volume: <>{P("M4 9.5h3.5L12 5.5v13l-4.5-4H4z")}{P("M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11")}</>,
  timer: <><Circle cx={12} cy={13} r={8} />{P("M12 9v4l2 2M9 2h6")}</>,
  map: <>{P("M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z")}{P("M9 4v14M15 6v14")}</>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 22, color = "#fff", width = 2, fill = "none" }: { name: GlyphName; size?: number; color?: string; width?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
