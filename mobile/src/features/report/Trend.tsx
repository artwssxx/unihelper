import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, G, Line, Path, Text as SvgText } from "react-native-svg";
import { fmtNum } from "@/lib/format";
import { TREND_LAST_NOTE, TREND_NAME, TREND_SERIES, ieltsLast, ieltsScale, ieltsSeries, type TrendMock, type TrendSeries } from "@/lib/ieltsTrend";
import type { ScoreRecord } from "@/lib/scores";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";
import { shortDate } from "~/features/mocks/catalog";
import { SGlyph } from "~/features/speaking/glyphs";

// Динамика IELTS (как IeltsTrend у сайта): официальные и «со слов» результаты и моки Reading, Writing, Speaking
// на одной шкале band. Линии прорисовываются по очереди.

const APath = Animated.createAnimatedComponent(Path);

export function IeltsTrend({ mocks, scores, speaking }: { mocks: TrendMock[]; scores: ScoreRecord[]; speaking: unknown }) {
  const { t } = useTheme();
  const [w, setW] = useState(0);
  const s = ieltsSeries(mocks, scores, speaking);
  const last = ieltsLast(s);
  const COLOR: Record<TrendSeries, string> = { official: t.acc, listening: t.eyebrow, reading: t.blue, writing: t.gold, speaking: t.good };
  if (!last) {
    return (
      <View style={[styles.empty, { backgroundColor: t.fill }]}>
        <SGlyph name="chart" size={22} color={t.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title">Пока нет результатов IELTS</Txt>
          <Txt v="small" color="muted">Пройди мок IELTS Reading, Writing или Speaking или добавь свой результат — здесь появится динамика band.</Txt>
        </View>
      </View>
    );
  }
  const all = TREND_SERIES.flatMap((k) => s[k]);
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  const H = 170, L = 26, R = 10, T = 10, B = 10;
  const { lo, hi } = ieltsScale(s);
  const x = (tm: number) => (t1 === t0 ? (L + w - R) / 2 : L + ((tm - t0) / (t1 - t0)) * (w - L - R));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Txt v="num">{`≈ ${fmtNum(last.v)}`}</Txt>
        <Txt v="tiny" color="faint">{TREND_LAST_NOTE[last.kind]}</Txt>
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={all.map((p) => `${TREND_NAME[p.kind === "self" ? "official" : p.kind]} ${fmtNum(p.v)}`).join(", ")}>
        {w > 0 ? (
          <Svg width={w} height={H}>
            {ticks.map((v) => (
              <G key={v}>
                <Line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.line} strokeWidth={1} />
                <SvgText x={L - 8} y={y(v) + 4} fontSize={11} textAnchor="end" fill={t.faint} fontFamily={FONT.semi}>{String(v)}</SvgText>
              </G>
            ))}
            {TREND_SERIES.map((k, i) => {
              const pts = s[k];
              if (!pts.length) return null;
              const d = pts.map((p, j) => `${j ? "L" : "M"} ${x(p.t)} ${y(p.v)}`).join(" ");
              return (
                <G key={k}>
                  {pts.length > 1 ? <DrawPath d={d} color={COLOR[k]} delay={150 + i * 200} /> : null}
                  {pts.map((p, j) => (
                    <Circle key={j} cx={x(p.t)} cy={y(p.v)} r={k === "official" ? 5.5 : 4.5} fill={p.kind === "self" ? t.surface : COLOR[k]} stroke={COLOR[k]} strokeWidth={2} />
                  ))}
                </G>
              );
            })}
          </Svg>
        ) : <View style={{ height: H }} />}
      </View>
      <View style={styles.axis}>
        <Txt v="tiny" color="faint">{shortDate(new Date(t0).toISOString())}</Txt>
        {t1 !== t0 ? <Txt v="tiny" color="faint">{shortDate(new Date(t1).toISOString())}</Txt> : null}
      </View>
      <View style={styles.legend}>
        {TREND_SERIES.filter((k) => s[k].length).map((k) => (
          <View key={k} style={styles.leg}>
            <View style={[styles.legDot, { backgroundColor: COLOR[k] }]} />
            <Txt v="tiny" color="muted">{TREND_NAME[k]}</Txt>
          </View>
        ))}
      </View>
      {s.official.some((p) => p.kind === "self") ? <Txt v="tiny" color="faint">Пустой кружок — результат со слов, без отчёта.</Txt> : null}
    </View>
  );
}

function DrawPath({ d, color, delay }: { d: string; color: string; delay: number }) {
  const p = useSharedValue(0);
  const LEN = 2000;
  useEffect(() => { p.value = withDelay(delay, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [p, delay, d]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: LEN * (1 - p.value) }));
  return <APath d={d} stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" strokeDasharray={`${LEN} ${LEN}`} animatedProps={props} />;
}

const styles = StyleSheet.create({
  empty: { flexDirection: "row", gap: 12, alignItems: "center", borderRadius: 18, padding: 14 },
  axis: { flexDirection: "row", justifyContent: "space-between", paddingLeft: 26, marginTop: -4 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  leg: { flexDirection: "row", alignItems: "center", gap: 6 },
  legDot: { width: 9, height: 9, borderRadius: 5 },
});
