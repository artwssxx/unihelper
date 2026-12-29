import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки дневника (в стиле src/ui/Icon.tsx): расписание, домашка, оценки, пропуски, связь с eMaktab/EMIS.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  chart: <>{P("M4 20V11M10 20V5M16 20v-6M2.5 20h19")}</>,
  target: <><Circle cx={12} cy={12} r={8.5} /><Circle cx={12} cy={12} r={4.5} /><Circle cx={12} cy={12} r={0.8} /></>,
  calendar: <><Rect x={3.5} y={5} width={17} height={15.5} rx={2.5} />{P("M3.5 10h17M8 3v4M16 3v4")}</>,
  pen: <>{P("M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z")}{P("M14.5 6.3l3.2 3.2")}</>,
  warn: <>{P("M12 3.5 2.5 20h19z")}{P("M12 10v4.5M12 17.4v.1")}</>,
  check: P("m5 12.5 4.5 4.5L19 7"),
  clock: <><Circle cx={12} cy={12} r={8.5} />{P("M12 7.5V12l3 2")}</>,
  file: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5M10 13h6M10 17h4")}</>,
  refresh: <>{P("M20 12a8 8 0 1 1-2.4-5.7")}{P("M20 4.5v4h-4")}</>,
  bolt: P("M13 3 5 13.5h6L10 21l8-10.5h-6z"),
  unlink: <>{P("M9.5 14.5 14.5 9.5")}{P("M7.5 11 5.6 12.9a3.5 3.5 0 0 0 5 5l1.9-1.9")}{P("M16.5 13l1.9-1.9a3.5 3.5 0 0 0-5-5L11.5 8")}{P("M4 4l2 2M18 18l2 2")}</>,
  chevL: P("m15 6-6 6 6 6"),
  chevR: P("m9 6 6 6-6 6"),
  chevD: P("m6 9 6 6 6-6"),
  school: <>{P("M2.5 9.5 12 4.5l9.5 5-9.5 5z")}{P("M6.5 11.6V16c0 1.2 2.5 3 5.5 3s5.5-1.8 5.5-3v-4.4")}</>,
  lock: <><Rect x={5} y={11} width={14} height={10} rx={2.5} />{P("M8.5 11V8a3.5 3.5 0 0 1 7 0v3")}</>,
  sun: <><Circle cx={12} cy={12} r={4} />{P("M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4")}</>,
  door: <>{P("M5 21V4.5A1.5 1.5 0 0 1 6.5 3h8A1.5 1.5 0 0 1 16 4.5V21")}{P("M3 21h16")}{P("M12.5 12v.5")}{P("M16 7l3.5 1v13")}</>,
  spark: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  external: <>{P("M14 4h6v6")}{P("M20 4 11 13")}{P("M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")}</>,
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
} satisfies Record<string, ReactNode>;

export type DiaryGlyph = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color = "#fff", width = 2 }: { name: DiaryGlyph; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
