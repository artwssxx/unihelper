import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки Speaking и разбора результата (в стиле ~/features/mocks/glyphs.tsx).
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  mic: <><Rect x={9} y={3} width={6} height={11} rx={3} />{P("M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21")}</>,
  stop: <Rect x={7} y={7} width={10} height={10} rx={2.2} />,
  speaker: <>{P("M4 9.5h3.5L12 5.5v13l-4.5-4H4z")}{P("M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11")}</>,
  replay: <>{P("M4 12a8 8 0 1 0 2.4-5.7")}{P("M4 4.5v4h4")}</>,
  keyboard: <><Rect x={2.5} y={6} width={19} height={12} rx={2.5} />{P("M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6.5 14h11")}</>,
  notes: <>{P("M5 4h14v16H5z")}{P("M8.5 8.5h7M8.5 12h7M8.5 15.5h4")}</>,
  read: <>{P("M3 5.6C5.6 4.2 8.6 4.3 12 6.4c3.4-2.1 6.4-2.2 9-.8v13.2c-2.6-1.4-5.6-1.3-9 .8-3.4-2.1-6.4-2.2-9-.8z")}{P("M12 6.4v13.4")}</>,
  shield: <>{P("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z")}{P("m8.8 12 2.3 2.3 4.2-4.5")}</>,
  chart: <>{P("M4 4v16h16")}{P("M7.5 15l3.5-4 3 2.5 4.5-6")}</>,
  check: P("m5 12.5 4.5 4.5L19 7"),
  warn: <>{P("M12 4 2.8 19.5h18.4z")}{P("M12 10v4.2M12 17h.01")}</>,
  spark: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  file: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5")}</>,
  image: <><Rect x={3.5} y={4.5} width={17} height={15} rx={2.5} /><Circle cx={9} cy={10} r={1.8} />{P("m5 18 5-5 3.5 3.5L16 14l3.5 3.5")}</>,
  trash: <>{P("M4.5 7h15M10 11v6M14 11v6")}{P("M6.5 7l1 13h9l1-13M9.5 7V4.5h5V7")}</>,
  calendar: <><Rect x={3.5} y={5} width={17} height={15.5} rx={2.5} />{P("M3.5 10h17M8 3v4M16 3v4")}</>,
  target: <><Circle cx={12} cy={12} r={8.5} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={0.8} /></>,
  plus: P("M12 5v14M5 12h14"),
} satisfies Record<string, ReactNode>;

export type SpGlyph = keyof typeof SHAPES;

export function SGlyph({ name, size = 22, color = "#fff", width = 2, fill = "none" }: { name: SpGlyph; size?: number; color?: string; width?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
