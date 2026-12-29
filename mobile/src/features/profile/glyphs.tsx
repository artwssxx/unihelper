import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ReactNode } from "react";

// Штриховые иконки профиля, входа в eMaktab/EMIS и кабинета родителя (в стиле src/ui/Icon.tsx, без эмодзи).
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  lock: <><Rect x={5} y={11} width={14} height={10} rx={2.5} />{P("M8.5 11V8a3.5 3.5 0 0 1 7 0v3")}</>,
  shield: <>{P("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z")}{P("m8.5 12 2.5 2.5 4.5-5")}</>,
  eye: <>{P("M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z")}<Circle cx={12} cy={12} r={3} /></>,
  eyeOff: <>{P("M3 3l18 18")}{P("M10.6 5.6A10 10 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.6 6.7C4 8.4 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.2-1")}{P("M9.9 9.9a3 3 0 0 0 4.2 4.2")}</>,
  image: <><Rect x={3.5} y={4.5} width={17} height={15} rx={2.5} /><Circle cx={9} cy={10} r={1.8} />{P("m4 18 5-5 4 4 2.5-2.5L20 19")}</>,
  folder: P("M3.5 7.5A2 2 0 0 1 5.5 5.5H10l2 2.5h6.5a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"),
  file: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5M10 13h6M10 17h4")}</>,
  table: <><Rect x={3.5} y={4.5} width={17} height={15} rx={2} />{P("M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15")}</>,
  school: <>{P("M2.5 9.5 12 4.5l9.5 5-9.5 5z")}{P("M6.5 11.6V16c0 1.2 2.5 3 5.5 3s5.5-1.8 5.5-3v-4.4")}</>,
  award: <><Circle cx={12} cy={9} r={5.5} />{P("m8.5 13.3-1.5 7.2 5-2.6 5 2.6-1.5-7.2")}</>,
  lang: <>{P("M4 5h8M8 3v2M10.5 5c-.8 4-3.5 7-6.5 8.5M6 9c1 2 3 3.5 5 4")}{P("m13 21 4-9 4 9M14.3 18h5.4")}</>,
  link: <>{P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1")}{P("M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1")}</>,
  unlink: <>{P("M9.5 14.5 14.5 9.5")}{P("M7.5 11 5.6 12.9a3.5 3.5 0 0 0 5 5l1.9-1.9")}{P("M16.5 13l1.9-1.9a3.5 3.5 0 0 0-5-5L11.5 8")}{P("M4 4l2 2M18 18l2 2")}</>,
  trash: <>{P("M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13")}{P("M10 11v5.5M14 11v5.5")}</>,
  copy: <><Rect x={8} y={8} width={12} height={12} rx={2.5} />{P("M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2")}</>,
  share: <><Circle cx={18} cy={5.5} r={2.5} /><Circle cx={6} cy={12} r={2.5} /><Circle cx={18} cy={18.5} r={2.5} />{P("m8.3 10.8 7.4-4.1M8.3 13.2l7.4 4.1")}</>,
  send: <>{P("M21 3 10 14")}{P("m21 3-7 18-4-7-7-4z")}</>,
  key: <><Circle cx={8} cy={15} r={4} />{P("m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2")}</>,
  check: P("m5 12.5 4.5 4.5L19 7"),
  checkCircle: <><Circle cx={12} cy={12} r={9} />{P("m8 12.3 2.8 2.8L16.5 9.5")}</>,
  warn: <>{P("M12 3.5 2.5 20h19z")}{P("M12 10v4.5M12 17.4v.1")}</>,
  info: <><Circle cx={12} cy={12} r={9} />{P("M12 11v6M12 7.5v.1")}</>,
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
  family: <><Circle cx={8} cy={7} r={3} /><Circle cx={17} cy={9} r={2.4} />{P("M2.5 19.5c.8-3.6 3-5.5 5.5-5.5s4.7 1.9 5.5 5.5")}{P("M14 15.2c.9-.8 1.9-1.2 3-1.2 2.1 0 3.8 1.5 4.5 4.5")}</>,
  mail: <><Rect x={3} y={5.5} width={18} height={13} rx={2.5} />{P("m3.5 7 8.5 6 8.5-6")}</>,
  plus: P("M12 5v14M5 12h14"),
  minus: P("M5 12h14"),
  close: P("M6 6l12 12M18 6 6 18"),
  chevron: P("m9 6 6 6-6 6"),
  back: P("m15 6-6 6 6 6"),
  down: P("m6 9 6 6 6-6"),
  refresh: <>{P("M20 12a8 8 0 1 1-2.4-5.7")}{P("M20 4.5v4h-4")}</>,
  bolt: P("M13 3 5 13.5h6L10 21l8-10.5h-6z"),
  chart: P("M4 20V11M10 20V5M16 20v-6M2.5 20h19"),
  map: <>{P("M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z")}{P("M9 4v14M15 6v14")}</>,
  timer: <><Circle cx={12} cy={13} r={8} />{P("M12 9v4l2 2M9 2h6")}</>,
  grad: <>{P("M2 9l10-5 10 5-10 5z")}{P("M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5")}</>,
  book: <>{P("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z")}{P("M4 21V5")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  star: P("M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
  logout: <>{P("M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3")}{P("M10 17l-5-5 5-5M5 12h11")}</>,
  phone: <><Rect x={6} y={2.5} width={12} height={19} rx={3} />{P("M11 18.5h2")}</>,
  spark: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  bell: <>{P("M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9")}{P("M10 21a2 2 0 0 0 4 0")}</>,
} satisfies Record<string, ReactNode>;

export type PGlyph = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color, width = 2 }: { name: PGlyph; size?: number; color: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
