import type { ReactNode } from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

// Штриховые иконки раздела «Вузы» (в стиле src/ui/Icon.tsx), без эмодзи и символов-стрелок.
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  close: P("M6 6l12 12M18 6 6 18"),
  sliders: <>{P("M4 7h9M17 7h3M4 17h3M11 17h9")}<Circle cx={15} cy={7} r={2} /><Circle cx={9} cy={17} r={2} /></>,
  compare: <><Rect x={3.5} y={4} width={7} height={16} rx={2} /><Rect x={13.5} y={4} width={7} height={16} rx={2} />{P("M6 9h2M6 13h2M16 9h2M16 13h2")}</>,
  trash: <>{P("M4 7h16M9 7V4.5h6V7")}{P("M6.5 7l1 13h9l1-13")}{P("M10 11v5.5M14 11v5.5")}</>,
  edit: <>{P("M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z")}{P("M14.5 6.3l3.2 3.2")}</>,
  building: <>{P("M3 21h18M5 21V10l7-5 7 5v11")}{P("M9 21v-6h6v6M9 11h.01M15 11h.01")}</>,
  info: <><Circle cx={12} cy={12} r={9} />{P("M12 11v5.5M12 7.6v.1")}</>,
  lock: <><Rect x={5} y={11} width={14} height={10} rx={2.5} />{P("M8.5 11V8a3.5 3.5 0 0 1 7 0v3")}</>,
  sort: P("M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3"),
  sparkle: P("M12 3.5c.6 4.3 2.2 5.9 6.5 6.5-4.3.6-5.9 2.2-6.5 6.5-.6-4.3-2.2-5.9-6.5-6.5 4.3-.6 5.9-2.2 6.5-6.5z"),
  coins: <><Circle cx={9} cy={9} r={5.5} />{P("M14.5 6.5a5.5 5.5 0 1 1-6 9")}</>,
  wallet: <>{P("M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3")}<Rect x={4} y={8} width={16} height={12} rx={2.5} />{P("M16 14h.01")}</>,
  clock: <><Circle cx={12} cy={12} r={8.5} />{P("M12 7.5V12l3 2")}</>,
  lang: <>{P("M4 5h8M8 3v2M5.5 5c.5 3 2.8 5.5 6 6.5M10.5 5c-.5 3-2.8 5.5-6 6.5")}{P("M12.5 21l4-9 4 9M13.8 18h5.4")}</>,
  doc: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5M10 13h6M10 17h4")}</>,
  layers: <>{P("M12 3 2.5 8 12 13l9.5-5z")}{P("M2.5 12.5 12 17.5l9.5-5M2.5 16.5 12 21.5l9.5-5")}</>,
  send: <>{P("M21 3 10 14")}{P("m21 3-7 18-4-7-7-4z")}</>,
  phone: P("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"),
  chevD: P("m6 9 6 6 6-6"),
  chevU: P("m6 15 6-6 6 6"),
  chevR: P("m9 6 6 6-6 6"),
  chevL: P("m15 6-6 6 6 6"),
  check: P("m5 12.5 4.5 4.5L19 7"),
  refresh: <>{P("M20 12a8 8 0 1 1-2.4-5.7")}{P("M20 4.5v4h-4")}</>,
  shield: <>{P("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z")}{P("m8.5 12 2.5 2.5 4.5-5")}</>,
} satisfies Record<string, ReactNode>;

export type UniGlyph = keyof typeof SHAPES;

export function Glyph({ name, size = 20, color = "#fff", width = 1.9 }: { name: UniGlyph; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}
