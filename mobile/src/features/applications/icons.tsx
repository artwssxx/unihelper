import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки заявок и уведомлений (в духе components/icons.tsx сайта), без эмодзи.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  doc: <>{P("M7 3h7l4 4v14H7z")}{P("M14 3v4h4M10 12h5M10 16h5")}</>,
  docCheck: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5")}{P("m10 15 2 2 3-4")}</>,
  pdf: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5")}{P("M9.5 17v-4h1.2a1.2 1.2 0 0 1 0 2.4H9.5M14 13v4M14 13h2M14 15h1.6")}</>,
  image: <><Rect x={3} y={4} width={18} height={16} rx={2.5} /><Circle cx={9} cy={10} r={2} />{P("m21 16-5-5-9 9")}</>,
  folder: P("M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"),
  clip: P("M20 11.5 12.2 19.3a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"),
  copy: <><Rect x={9} y={9} width={11} height={11} rx={2.5} />{P("M5 15V6a2 2 0 0 1 2-2h9")}</>,
  check: P("m5 12 5 5 9-10"),
  checkCircle: <><Circle cx={12} cy={12} r={9} />{P("m8 12.5 2.8 2.8L16.5 9.5")}</>,
  alert: <><Circle cx={12} cy={12} r={9} />{P("M12 7.5v5.5M12 16.5h.01")}</>,
  card: <><Rect x={2.5} y={5} width={19} height={14} rx={2.5} />{P("M2.5 10h19M6.5 15h4")}</>,
  clock: <><Circle cx={12} cy={12} r={9} />{P("M12 7v5l3 2")}</>,
  bell: <>{P("M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9")}{P("M10 21a2 2 0 0 0 4 0")}</>,
  bellOff: <>{P("M8.7 3.6A6 6 0 0 1 18 8c0 2.6.4 4.5 1 5.9M18 17H3s3-2 3-9c0-.5 0-1 .2-1.5")}{P("M10 21a2 2 0 0 0 4 0M3 3l18 18")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  trash: <>{P("M4 7h16M10 11v6M14 11v6")}{P("M6 7l1 13h10l1-13M9 7V4h6v3")}</>,
  chevron: P("m9 6 6 6-6 6"),
  chevronDown: P("m6 9 6 6 6-6"),
  back: P("m15 6-6 6 6 6"),
  close: P("M6 6l12 12M18 6 6 18"),
  send: <>{P("M21 3 10 14")}{P("m21 3-7 18-4-7-7-4z")}</>,
  undo: <>{P("M9 14 4 9l5-5")}{P("M4 9h10.5a5.5 5.5 0 0 1 0 11H11")}</>,
  inbox: <>{P("M3 13h5l1.5 3h5L16 13h5")}{P("M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z")}</>,
  calendar: <><Rect x={3} y={5} width={18} height={16} rx={2} />{P("M3 10h18M8 3v4M16 3v4")}</>,
  ticket: <>{P("M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z")}{P("M14 6v2M14 11v2M14 16v2")}</>,
  chat: P("M4 5h16v11H9.5L4 20z"),
  coin: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5.5} /></>,
  star: P("M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
  timer: <><Circle cx={12} cy={13} r={8} />{P("M12 9v4l2 2M9 2h6")}</>,
  search: <><Circle cx={11} cy={11} r={7} />{P("m20 20-3.5-3.5")}</>,
  sparkle: P("M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"),
  external: <>{P("M14 4h6v6")}{P("M20 4 11 13")}{P("M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")}</>,
  reset: <>{P("M4 12a8 8 0 1 0 2.3-5.7")}{P("M4 4v5h5")}</>,
  at: <><Circle cx={12} cy={12} r={4} />{P("M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8")}</>,
  phone: P("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"),
  mail: <><Rect x={3} y={5} width={18} height={14} rx={2} />{P("m3 7 9 6 9-6")}</>,
  link: <>{P("M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1")}{P("M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1")}</>,
  hash: P("M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"),
  list: P("M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"),
  drag: P("M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"),
} satisfies Record<string, ReactNode>;
export type AIconName = keyof typeof SHAPES;

export function AIcon({ name, size = 20, color, width = 2 }: { name: AIconName; size?: number; color: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
