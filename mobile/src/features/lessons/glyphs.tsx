import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки уроков (в стиле src/ui/Icon.tsx): темы курсов, состояние урока, конспект, заметки, тест.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  math: <>{P("M4 4v16h16")}{P("M7 17c2.2-7 4.4-10 6.5-10S17 9.5 19 13")}</>,
  text: <>{P("M4 6h16M4 10.5h16M4 15h9")}{P("M17 13v7M15.5 13h3M15.5 20h3")}</>,
  book: <>{P("M3 5.6C5.6 4.2 8.6 4.3 12 6.4c3.4-2.1 6.4-2.2 9-.8v13.2c-2.6-1.4-5.6-1.3-9 .8-3.4-2.1-6.4-2.2-9-.8z")}{P("M12 6.4v13.4")}</>,
  pen: <>{P("M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z")}{P("M14.5 6.3l3.2 3.2")}</>,
  play: P("M8 5.5v13l10.5-6.5z"),
  check: P("m5 12.5 4.5 4.5L19 7"),
  lock: <><Rect x={5} y={11} width={14} height={10} rx={2.5} />{P("M8.5 11V8a3.5 3.5 0 0 1 7 0v3")}</>,
  star: P("M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"),
  bookmark: P("M6.5 3.5h11v17L12 16.5l-5.5 4z"),
  calc: <><Rect x={5} y={3} width={14} height={18} rx={2.5} />{P("M8.5 7.5h7")}<Circle cx={9} cy={12} r={0.5} /><Circle cx={12} cy={12} r={0.5} /><Circle cx={15} cy={12} r={0.5} /><Circle cx={9} cy={16} r={0.5} /><Circle cx={12} cy={16} r={0.5} /><Circle cx={15} cy={16} r={0.5} /></>,
  cards: <><Rect x={3} y={6} width={14} height={14} rx={2.5} />{P("M7 3h11a3 3 0 0 1 3 3v11")}</>,
  note: <>{P("M5 3.5h10l4 4V20.5H5z")}{P("M15 3.5v4h4M8.5 12h7M8.5 16h5")}</>,
  spark: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  chevR: P("m9 6 6 6-6 6"),
  chevD: P("m6 9 6 6 6-6"),
  up: P("m6 15 6-6 6 6"),
  down: P("m6 9 6 6 6-6"),
  copy: <><Rect x={8} y={8} width={12} height={12} rx={2.5} />{P("M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8")}</>,
  retry: <>{P("M20 12a8 8 0 1 1-2.4-5.7")}{P("M20 4.5v4h-4")}</>,
  arrow: P("M5 12h14M13 6l6 6-6 6"),
  clock: <><Circle cx={12} cy={12} r={8.5} />{P("M12 7.5V12l3 2")}</>,
  video: <><Rect x={3} y={6} width={13} height={12} rx={2.5} />{P("m16 10.5 5-3v9l-5-3")}</>,
  close: P("M6 6l12 12M18 6 6 18"),
  checkCircle: <><Circle cx={12} cy={12} r={9} />{P("m8 12.3 2.8 2.8L16.2 9.5")}</>,
  xCircle: <><Circle cx={12} cy={12} r={9} />{P("M9 9l6 6M15 9l-6 6")}</>,
  half: <><Circle cx={12} cy={12} r={9} />{P("M12 3v18")}</>,
  refresh: <>{P("M20 11a8 8 0 1 0-2.3 5.7")}{P("M20 4v7h-7")}</>,
  search: <><Circle cx={11} cy={11} r={7} />{P("m20 20-3.5-3.5")}</>,
  coin: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5.5} /></>,
  target: <><Circle cx={12} cy={12} r={8.5} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={0.8} /></>,
} satisfies Record<string, ReactNode>;

export type LessonGlyph = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color = "#fff", width = 2, fill = "none" }: { name: LessonGlyph; size?: number; color?: string; width?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
