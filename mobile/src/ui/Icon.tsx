import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки — те же, что на сайте (components/icons.tsx), без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES: Record<string, ReactNode> = {
  home: <>{P("M3 11 12 4l9 7")}{P("M5 10v10h14V10")}</>,
  list: P("M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"),
  calendar: <><Rect x={3} y={5} width={18} height={16} rx={2} />{P("M3 10h18M8 3v4M16 3v4")}</>,
  spark: P("M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"),
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
  chevron: P("m9 6 6 6-6 6"),
  back: P("m15 6-6 6 6 6"),
  send: <>{P("M21 3 10 14")}{P("m21 3-7 18-4-7-7-4z")}</>,
  external: <>{P("M14 4h6v6")}{P("M20 4 11 13")}{P("M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")}</>,
  check: P("m5 12 5 5 9-10"),
  instagram: <><Rect x={3.5} y={3.5} width={17} height={17} rx={5} /><Circle cx={12} cy={12} r={4} /><Circle cx={17.2} cy={6.8} r={0.6} /></>,
  timer: <><Circle cx={12} cy={13} r={8} />{P("M12 9v4l2 2M9 2h6")}</>,
  globe: <><Circle cx={12} cy={12} r={9} />{P("M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18")}</>,
  bell: <>{P("M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9")}{P("M10 21a2 2 0 0 0 4 0")}</>,
  coin: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5.5} />{P("M10.5 10v2.6a1.5 1.5 0 0 0 3 0V10")}</>,
  sun: <><Circle cx={12} cy={12} r={4} />{P("M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4")}</>,
  moon: P("M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"),
  phone: <><Rect x={6} y={2.5} width={12} height={19} rx={3} />{P("M11 18.5h2")}</>,
  logout: <>{P("M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3")}{P("M10 17l-5-5 5-5M5 12h11")}</>,
  search: <><Circle cx={11} cy={11} r={7} />{P("m20 20-3.5-3.5")}</>,
  pin: <>{P("M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z")}<Circle cx={12} cy={9.5} r={2.5} /></>,
};
export type IconName = keyof typeof SHAPES;

export function Icon({ name, size = 22, color = "#fff", width = 2 }: { name: IconName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
