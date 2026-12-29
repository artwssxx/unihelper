import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые значки калькулятора (в стиле src/ui/Icon.tsx, без эмодзи и символов-стрелок).
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  back: P("m15 6-6 6 6 6"),
  close: P("M6 6l12 12M18 6 6 18"),
  undo: <>{P("M9 14 4 9l5-5")}{P("M4 9h10.5a5.5 5.5 0 0 1 0 11H11")}</>,
  redo: <>{P("m15 14 5-5-5-5")}{P("M20 9H9.5a5.5 5.5 0 0 0 0 11H13")}</>,
  grid: <><Rect x={4} y={4} width={16} height={16} rx={2} />{P("M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16")}</>,
  keyboard: <><Rect x={2.5} y={6} width={19} height={12} rx={2.5} />{P("M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14.5h8")}</>,
  table: <><Rect x={3.5} y={4.5} width={17} height={15} rx={2} />{P("M3.5 9.5h17M12 4.5v15")}</>,
  plus: P("M12 5v14M5 12h14"),
  minus: P("M5 12h14"),
  home: <>{P("M3 11 12 4l9 7")}{P("M5 10v10h14V10")}</>,
  trash: <>{P("M4 7h16M10 11v6M14 11v6")}{P("M6 7l1 13h10l1-13M9 7V4h6v3")}</>,
  play: P("M8 5.5v13l10.5-6.5z"),
  pause: P("M9 5.5v13M15 5.5v13"),
  backspace: <>{P("M9 5h11v14H9l-6-7z")}{P("M12.5 9.5l5 5M17.5 9.5l-5 5")}</>,
  left: P("m14.5 6-6 6 6 6"),
  right: P("m9.5 6 6 6-6 6"),
  enter: <>{P("M19 5v7a3 3 0 0 1-3 3H5")}{P("m9 11-4 4 4 4")}</>,
  expand: <>{P("M4 10V4h6M20 14v6h-6")}{P("M4 4l6 6M20 20l-6-6")}</>,
  collapse: <>{P("M10 4v6H4M14 20v-6h6")}{P("M4 4l6 6M20 20l-6-6")}</>,
  angle: <>{P("M4 19h16M4 19 15 6")}{P("M9.5 19a6 6 0 0 0-1.8-4.3")}</>,
  chart: <>{P("M4 4v16h16")}{P("M7 16c2-6 4-9 6-9s3.5 2.5 6 7")}</>,
  eye: <>{P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z")}<Circle cx={12} cy={12} r={3} /></>,
  calc: <><Rect x={5} y={3} width={14} height={18} rx={2.5} />{P("M8.5 7.5h7")}<Circle cx={9} cy={12} r={0.5} /><Circle cx={12} cy={12} r={0.5} /><Circle cx={15} cy={12} r={0.5} /><Circle cx={9} cy={16} r={0.5} /><Circle cx={12} cy={16} r={0.5} /><Circle cx={15} cy={16} r={0.5} /></>,
  sigma: P("M17 5H7l6 7-6 7h10"),
} satisfies Record<string, ReactNode>;

export type CalcGlyph = keyof typeof SHAPES;

export function Glyph({ name, size = 22, color = "#fff", width = 2, fill = "none" }: { name: CalcGlyph; size?: number; color?: string; width?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
