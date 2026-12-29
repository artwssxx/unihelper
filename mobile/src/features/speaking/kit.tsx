import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { BARS, type Levels } from "./audio";
import { SGlyph } from "./glyphs";

// Живые элементы Speaking: «волна» микрофона, экзаменатор, который говорит, кольцо подготовки, кнопка записи.

export const fmtSec = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/** Волна последних ~3 секунд записи: столбики растут от середины. Без перерисовки экрана. */
export function Wave({ levels, color, height = 56 }: { levels: Levels; color: string; height?: number }) {
  return (
    <View style={[styles.wave, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: BARS }, (_, i) => <Bar key={i} i={i} levels={levels} color={color} max={height} />)}
    </View>
  );
}

function Bar({ i, levels, color, max }: { i: number; levels: Levels; color: string; max: number }) {
  const a = useAnimatedStyle(() => {
    const v = levels.value[i] ?? 0;
    return { height: withTiming(Math.max(4, Math.min(max, 4 + v * max)), { duration: 110 }), opacity: 0.35 + Math.min(0.65, v * 1.4) };
  });
  return <Animated.View style={[styles.bar, { backgroundColor: color }, a]} />;
}

/** Экзаменатор: круг с динамиком; пока говорит — расходятся кольца. */
export function Examiner({ speaking, size = 64 }: { speaking: boolean; size?: number }) {
  const { t } = useTheme();
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {speaking ? <Ripple color={t.accent} size={size} delay={0} /> : null}
      {speaking ? <Ripple color={t.accent} size={size} delay={600} /> : null}
      <View style={[styles.orb, { width: size, height: size, borderRadius: size / 2, backgroundColor: t.infoBg, borderColor: t.accent }]}>
        <SGlyph name="speaker" size={size * 0.44} color={t.accent} />
      </View>
    </View>
  );
}

function Ripple({ color, size, delay }: { color: string; size: number; delay: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(p);
  }, [p, delay]);
  const a = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - p.value), transform: [{ scale: 1 + p.value * 0.7 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: 2, borderColor: color }, a]} />;
}

const ACircle = Animated.createAnimatedComponent(Circle);

/** Кольцо обратного отсчёта (подготовка Part 2): тает по секундам, в центре — сколько осталось. */
export function Countdown({ left, total, size = 132 }: { left: number; total: number; size?: number }) {
  const { t } = useTheme();
  const r = size / 2 - 8, L = 2 * Math.PI * r;
  const p = useSharedValue(left / total);
  useEffect(() => { p.value = withTiming(Math.max(0, left / total), { duration: 280 }); }, [left, total, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: L * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.line2} strokeWidth={8} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={left <= 10 ? t.acc : t.blue} strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={`${L} ${L}`} animatedProps={props} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Txt style={{ fontFamily: FONT.heavy, fontSize: 32, lineHeight: 36, color: t.ink, fontVariant: ["tabular-nums"] }}>{fmtSec(left)}</Txt>
      <Txt v="tiny" color="faint">подготовка</Txt>
    </View>
  );
}

/** Большая кнопка записи: красная с пульсом, пока идёт запись; нажатие — закончить. */
export function MicButton({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const { t } = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    if (on) p.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }), -1, false);
    else { cancelAnimation(p); p.value = 0; }
  }, [on, p]);
  const ring = useAnimatedStyle(() => ({ opacity: on ? 0.5 * (1 - p.value) : 0, transform: [{ scale: 1 + p.value * 0.55 }] }));
  return (
    <Press onPress={onPress} haptic="medium" scale={0.92} accessibilityRole="button" accessibilityLabel={label} style={styles.micWrap}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 44, backgroundColor: t.bad }, ring]} />
      <View style={[styles.mic, { backgroundColor: on ? t.bad : t.cta[1] }]}>
        <SGlyph name={on ? "stop" : "mic"} size={34} color="#ffffff" fill={on ? "#ffffff" : "none"} width={2.2} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  wave: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  bar: { width: 5, borderRadius: 3 },
  orb: { borderWidth: 2, alignItems: "center", justifyContent: "center" },
  micWrap: { width: 88, height: 88, alignItems: "center", justifyContent: "center" },
  mic: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", elevation: 6, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
});
