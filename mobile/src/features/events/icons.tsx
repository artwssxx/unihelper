import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки экранов ивентов и плана (в духе components/icons.tsx сайта), без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  share: <>{P("M12 3v12")}{P("m7 8 5-5 5 5")}{P("M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6")}</>,
  ticket: <>{P("M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z")}{P("M14 6v2M14 11v2M14 16v2")}</>,
  close: P("M6 6l12 12M18 6 6 18"),
  users: <><Circle cx={9} cy={8} r={3.5} />{P("M2.5 20c.8-3.4 3.3-5.5 6.5-5.5s5.7 2.1 6.5 5.5")}{P("M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.9 2.6 2.6 3 5.2")}</>,
  building: <><Rect x={4} y={3} width={16} height={18} rx={2} />{P("M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3")}</>,
  wifi: <>{P("M2 9a15 15 0 0 1 20 0")}{P("M5.5 12.5a10 10 0 0 1 13 0")}{P("M9 16a5 5 0 0 1 6 0")}<Circle cx={12} cy={19.5} r={0.6} /></>,
  link: <>{P("M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1")}{P("M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1")}</>,
  trophy: <>{P("M8 4h8v5a4 4 0 0 1-8 0z")}{P("M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4")}{P("M12 13v4M8.5 20h7M10 17h4")}</>,
  code: <>{P("m8 8-4 4 4 4M16 8l4 4-4 4")}{P("m13.5 5-3 14")}</>,
  heart: P("M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"),
  sunrise: <>{P("M4 17h16M7 20h10")}{P("M7.5 17a4.5 4.5 0 0 1 9 0")}{P("M12 4v4M5 9.5l1.6 1.4M19 9.5l-1.6 1.4")}</>,
  mic: <><Rect x={9} y={3} width={6} height={11} rx={3} />{P("M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21")}</>,
  people: <><Circle cx={12} cy={8} r={3.5} />{P("M5 20c1-3.6 3.6-5.6 7-5.6s6 2 7 5.6")}</>,
  spark: P("M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"),
  clock: <><Circle cx={12} cy={12} r={9} />{P("M12 7v5l3 2")}</>,
  flag: <>{P("M5 21V4")}{P("M5 4h11l-2 4 2 4H5")}</>,
  doc: <>{P("M7 3h7l4 4v14H7z")}{P("M14 3v4h4M10 12h5M10 16h5")}</>,
  plus: P("M12 5v14M5 12h14"),
  sliders: <>{P("M4 7h10M18 7h2M4 17h4M12 17h8")}<Circle cx={16} cy={7} r={2} /><Circle cx={10} cy={17} r={2} /></>,
} satisfies Record<string, ReactNode>;
export type XIconName = keyof typeof SHAPES;

export function XIcon({ name, size = 20, color, width = 2 }: { name: XIconName; size?: number; color: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
