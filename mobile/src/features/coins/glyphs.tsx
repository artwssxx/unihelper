import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { COIN, COIN_FOX } from "@/lib/coinMark";
import type { ReactNode } from "react";

// Штриховые иконки экранов UniCoins и Pro (в стиле components/icons.tsx сайта, без эмодзи).
const P = (d: string) => <Path d={d} />;
const SHAPES = {
  flame: P("M12 3c.8 3.2 5 5.3 5 10a5 5 0 0 1-10 0c0-2.1 1-3.6 2.1-4.6.3 1.6 1.1 2.6 2.1 3C10.7 8.9 11 6 12 3z"),
  list: P("M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"),
  lock: <><Rect x={5} y={11} width={14} height={10} rx={2.5} />{P("M8 11V8a4 4 0 0 1 8 0v3")}</>,
  trophy: <>{P("M7 4h10v4.5a5 5 0 0 1-10 0V4z")}{P("M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3")}{P("M12 13.5V17M8 21h8M10 17h4")}</>,
  gift: <><Rect x={3} y={8} width={18} height={4} rx={1} />{P("M5 12v9h14v-9M12 8v13")}{P("M12 8C10.5 5 7 4.5 7 6.8 7 8 9.5 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z")}</>,
  copy: <><Rect x={9} y={9} width={11} height={11} rx={2.5} />{P("M5 15V6a2 2 0 0 1 2-2h9")}</>,
  share: <><Circle cx={18} cy={5.5} r={2.5} /><Circle cx={6} cy={12} r={2.5} /><Circle cx={18} cy={18.5} r={2.5} />{P("M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1")}</>,
  bag: <>{P("M5 8h14l-1.2 12.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9z")}{P("M9 10V7a3 3 0 0 1 6 0v3")}</>,
  key: <><Circle cx={8} cy={12} r={4} />{P("M12 12h9M18 12v3M21 12v2")}</>,
  crown: P("M3 7.5l4.5 4L12 5l4.5 6.5L21 7.5 19 18H5z"),
  image: <><Rect x={3} y={4} width={18} height={16} rx={2.5} /><Circle cx={9} cy={10} r={2} />{P("m21 16-5-5-9 9")}</>,
  clock: <><Circle cx={12} cy={12} r={9} />{P("M12 7v5l3 2")}</>,
  close: P("M6 6l12 12M18 6 6 18"),
  calendarCheck: <><Rect x={3} y={5} width={18} height={16} rx={2} />{P("M3 10h18M8 3v4M16 3v4")}{P("m9 15.5 2 2 4-4")}</>,
  book: <>{P("M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z")}{P("M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5")}</>,
  target: <><Circle cx={12} cy={12} r={9} /><Circle cx={12} cy={12} r={5} /><Circle cx={12} cy={12} r={1.2} /></>,
  flag: <>{P("M5 21V4")}{P("M5 4h12l-2.5 4.5L17 13H5")}</>,
  users: <><Circle cx={9} cy={8} r={3.5} />{P("M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5")}{P("M16 4.6a3.5 3.5 0 0 1 0 6.8M18 15.2c1.6.7 2.6 2.2 3 4.8")}</>,
  pen: <>{P("M4 20h4L19 9l-4-4L4 16z")}{P("M14 6l4 4")}</>,
  docCheck: <>{P("M7 3h7l5 5v13H7z")}{P("M14 3v5h5")}{P("m10 15 2 2 3-4")}</>,
  chat: P("M4 5h16v11H9.5L4 20z"),
  bolt: P("M13 2 4 14h7l-1 8 9-12h-7z"),
  layout: <><Rect x={3} y={4} width={18} height={16} rx={2.5} />{P("M3 9h18M9 9v11")}</>,
  reasons: <>{P("M4 6h11M4 12h6M4 18h6")}<Circle cx={15.5} cy={15} r={3.2} />{P("m18 17.5 3 3")}</>,
  trend: <>{P("M3 17l6-6 4 4 8-8")}{P("M15 7h6v6")}</>,
  plus: <><Circle cx={12} cy={12} r={9} />{P("M12 8v8M8 12h8")}</>,
  minus: <><Circle cx={12} cy={12} r={9} />{P("M8 12h8")}</>,
  building: <>{P("M3 21h18M5 21V10l7-5 7 5v11")}{P("M9.5 21v-5h5v5")}</>,
  cap: <>{P("M2 9.5 12 5l10 4.5L12 14z")}{P("M6 11.5V16c3.2 2.4 8.8 2.4 12 0v-4.5")}</>,
  refresh: <>{P("M20 11a8 8 0 1 0-2.3 5.7")}{P("M20 4v7h-7")}</>,
  hourglass: <>{P("M6 3h12M6 21h12")}{P("M7.5 3v3a4.5 4.5 0 0 0 9 0V3M7.5 21v-3a4.5 4.5 0 0 1 9 0v3")}</>,
  alert: <><Circle cx={12} cy={12} r={9} />{P("M12 7.5v5.5M12 16.5h.01")}</>,
  card: <><Rect x={2.5} y={5} width={19} height={14} rx={2.5} />{P("M2.5 10h19M6.5 15h4")}</>,
  arrowDown: P("M12 5v14M6 13l6 6 6-6"),
  star: P("M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"),
  check: P("m5 12 5 5 9-10"),
  checkCircle: <><Circle cx={12} cy={12} r={9} />{P("m8 12.5 3 3 5-6")}</>,
  chevron: P("m9 6 6 6-6 6"),
  back: P("m15 6-6 6 6 6"),
  chevronDown: P("m6 9 6 6 6-6"),
  send: <>{P("M21 3 10 14")}{P("m21 3-7 18-4-7-7-4z")}</>,
  instagram: <><Rect x={3.5} y={3.5} width={17} height={17} rx={5} /><Circle cx={12} cy={12} r={4} /><Circle cx={17.2} cy={6.8} r={0.6} /></>,
  play: <><Rect x={2.5} y={5} width={19} height={14} rx={4} />{P("M10 9v6l5-3z")}</>,
  note: <>{P("M9 18V5l11-2v13")}<Circle cx={6.5} cy={18} r={2.5} /><Circle cx={17.5} cy={16} r={2.5} /></>,
  spark: P("M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"),
  user: <><Circle cx={12} cy={8} r={4} />{P("M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}</>,
  external: <>{P("M14 4h6v6")}{P("M20 4 11 13")}{P("M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")}</>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof SHAPES;

export function Glyph({ name, size = 22, color = "#fff", width = 2, fill = "none" }: { name: GlyphName; size?: number; color?: string; width?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </Svg>
  );
}

/** Монетка UniCoin — та же монета, что на рендере и на сайте (lib/coinMark.ts): золотой ободок, синее поле,
 *  золотой лис в шапочке. color/rim — от старого плоского значка, больше не нужны (монета всегда золотая). */
export function CoinGlyph({ size = 16 }: { size?: number; color?: string; rim?: string }) {
  const { colors: c, fox } = COIN;
  const fine = size >= 26;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="uhc-gold" x1="0.15" y1="0.05" x2="0.85" y2="0.95">
          <Stop offset="0" stopColor={c.gold[0]} />
          <Stop offset="0.45" stopColor={c.gold[1]} />
          <Stop offset="1" stopColor={c.gold[2]} />
        </LinearGradient>
        <RadialGradient id="uhc-field" cx="0.38" cy="0.32" r="0.8">
          <Stop offset="0" stopColor={c.field[0]} />
          <Stop offset="0.6" stopColor={c.field[1]} />
          <Stop offset="1" stopColor={c.field[2]} />
        </RadialGradient>
        <LinearGradient id="uhc-fox" x1="0" y1="0" x2="0.7" y2="1">
          <Stop offset="0" stopColor={c.foxGold[0]} />
          <Stop offset="1" stopColor={c.foxGold[1]} />
        </LinearGradient>
        <ClipPath id="uhc-clip"><Circle cx={50} cy={50} r={COIN.fieldR} /></ClipPath>
      </Defs>
      <Circle cx={50} cy={50} r={COIN.rimR} fill="url(#uhc-gold)" />
      <Circle cx={50} cy={50} r={COIN.rimR - 1.2} fill="none" stroke={c.rim} strokeWidth={2.4} opacity={0.55} />
      {fine ? <Circle cx={50} cy={50} r={COIN.beadR} fill="none" stroke={c.bead} strokeWidth={2} strokeLinecap="round" strokeDasharray="0.01 4.6" opacity={0.9} /> : null}
      <Circle cx={50} cy={50} r={COIN.fieldR + 1.6} fill={c.rim} opacity={0.5} />
      <Circle cx={50} cy={50} r={COIN.fieldR} fill="url(#uhc-field)" />
      <G clipPath="url(#uhc-clip)">
        <G transform={`translate(${fox.x} ${fox.y}) scale(${fox.scale})`}>
          <Path d={COIN_FOX.fox} fill="url(#uhc-fox)" />
          {fine ? <Path d={COIN_FOX.fur} fill={c.fur} /> : null}
          <Path d={COIN_FOX.cap} fill={c.cap} />
        </G>
      </G>
      <Path d="M17 38a35 35 0 0 1 30-27" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" opacity={0.45} />
    </Svg>
  );
}

/** Четырёхлучевая искорка — для мерцания вокруг рендеров. */
export function SparkShape({ size = 14, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0c.9 6.6 4.4 10.4 12 12-7.6 1.6-11.1 5.4-12 12-.9-6.6-4.4-10.4-12-12C7.6 10.4 11.1 6.6 12 0z" fill={color} />
    </Svg>
  );
}
