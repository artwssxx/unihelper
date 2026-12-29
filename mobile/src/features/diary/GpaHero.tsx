import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedProps, useAnimatedReaction, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from "react-native-svg";
import type { GpaTone } from "@/lib/diary";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";

// GPA ученика на тёмной эмали: число, оценка кода (gpaLabel — пороги оси «Учёба» 75/88/95) и полукруг-шкала из 100,
// на которой отмечены эти пороги. Ниже — четыре плитки: сильнейший предмет, что подтянуть, пропуски, домашка.

const APath = Animated.createAnimatedComponent(Path);
/** Цвета на эмали — всегда «ночные» (эмаль тёмная в обеих темах). */
export const ON_ENAMEL: Record<GpaTone, string> = { great: "#6fd394", good: "#6fd394", ok: "#8fa8ff", weak: "#f6c45f", bad: "#ff8a80" };
const THRESHOLDS = [75, 88, 95];

function Gauge({ value, tone }: { value: number; tone: GpaTone }) {
  const W = 132, H = 76, sw = 10;
  const r = (W - sw) / 2 - 4, cx = W / 2, cy = H - 6;
  const len = Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.value = withDelay(200, withTiming(Math.max(0, Math.min(100, value)) / 100, { duration: 1200, easing: Easing.out(Easing.cubic) })); }, [value, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value) }));
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const tick = (v: number) => {
    const a = Math.PI * (1 - v / 100);
    const c = Math.cos(a), s = Math.sin(a);
    return { x1: cx + (r - sw) * c, y1: cy - (r - sw) * s, x2: cx + (r + sw * 0.9) * c, y2: cy - (r + sw * 0.9) * s };
  };
  return (
    <Svg width={W} height={H}>
      <Defs>
        <LinearGradient id="gpaArc" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#ffb38a" />
          <Stop offset="0.6" stopColor="#ee7f4f" />
          <Stop offset="1" stopColor={ON_ENAMEL[tone]} />
        </LinearGradient>
      </Defs>
      <Path d={arc} stroke="rgba(255,255,255,0.12)" strokeWidth={sw} fill="none" strokeLinecap="round" />
      <APath d={arc} stroke="url(#gpaArc)" strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${len}`} animatedProps={props} />
      {THRESHOLDS.map((v) => <Line key={v} {...tick(v)} stroke="rgba(255,255,255,0.55)" strokeWidth={1.5} strokeLinecap="round" />)}
      <Circle cx={cx} cy={cy} r={3} fill="rgba(255,255,255,0.5)" />
    </Svg>
  );
}

/** Число с двумя знаками после запятой, которое плавно набирается. */
function GpaNumber({ value }: { value: number }) {
  const p = useSharedValue(0);
  const [n, setN] = useState(0);
  useEffect(() => { p.value = withTiming(value, { duration: 1000, easing: Easing.out(Easing.cubic) }); }, [value, p]);
  useAnimatedReaction(() => Math.round(p.value * 100), (x, prev) => { if (x !== prev) runOnJS(setN)(x / 100); });
  return <Txt v="num" color="white" style={{ fontSize: 52, lineHeight: 56 }}>{n.toFixed(2).replace(".", ",")}</Txt>;
}

export type Tile = { label: string; value: string; sub?: string; tone?: "good" | "warn" };

export function GpaHero({ gpa, scale, g100, tone, label, hint, source, tiles }: {
  gpa: number | null; scale: number; g100: number | null; tone: GpaTone | null; label: string | null; hint: string | null; source: string; tiles: Tile[];
}) {
  return (
    <Card enamel="navy" style={{ gap: 14 }}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="eyebrow" style={{ color: "#a9bcff" }}>{`GPA · ${source}`}</Txt>
          <View style={styles.numRow}>
            {gpa != null ? <GpaNumber value={gpa} /> : <Txt v="num" color="white">—</Txt>}
            <Txt v="title" style={{ color: "rgba(255,255,255,0.65)", marginBottom: 9 }}>{`из ${scale}`}</Txt>
          </View>
          {label && tone ? (
            <View style={[styles.pill, { backgroundColor: `${ON_ENAMEL[tone]}26` }]}>
              <View style={[styles.dot, { backgroundColor: ON_ENAMEL[tone] }]} />
              <Txt v="small" style={{ color: ON_ENAMEL[tone] }}>{label}</Txt>
            </View>
          ) : null}
        </View>
        {g100 != null && tone ? (
          <View style={{ alignItems: "center" }}>
            <Gauge value={g100} tone={tone} />
            <Txt v="h3" color="white" style={{ marginTop: -26 }}>{`≈ ${Math.round(g100)}`}</Txt>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)" }}>из 100</Txt>
          </View>
        ) : null}
      </View>
      {hint ? <Txt v="small" style={{ color: "rgba(255,255,255,0.82)" }}>{hint.charAt(0).toUpperCase() + hint.slice(1) + "."}</Txt> : null}
      <View style={styles.grid}>
        {tiles.map((x) => (
          <View key={x.label} style={[styles.tile, x.tone === "good" ? { backgroundColor: "rgba(111,211,148,0.16)" } : x.tone === "warn" ? { backgroundColor: "rgba(246,196,95,0.16)" } : null]}>
            <Txt v="tiny" style={styles.tileLabel} numberOfLines={1}>{x.label}</Txt>
            <Txt v="h2" color="white" style={{ fontSize: 24, lineHeight: 29 }}>{x.value}</Txt>
            {x.sub ? <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }} numberOfLines={1}>{x.sub}</Txt> : null}
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  numRow: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { flexBasis: "47%", flexGrow: 1, borderRadius: 16, padding: 12, backgroundColor: "rgba(255,255,255,0.08)", gap: 1 },
  tileLabel: { color: "rgba(255,255,255,0.62)", textTransform: "uppercase", letterSpacing: 0.6 },
});
