import { useEffect } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";
import { Glow, Hover, Twinkle } from "~/features/coins/kit";

const KEY = require("../../../assets/renders/key.webp");

/** Первый экран Pro: золотой ключ парит в лучах света, вокруг мерцают искры. */
export function KeyHero() {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const stage = Math.min(340, width - 36);
  const h = 270;
  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ width: stage, height: h, alignItems: "center", justifyContent: "center" }}>
        <Rays size={stage + 60} color={t.gold} style={{ left: -30, top: (h - stage - 60) / 2 }} />
        <Glow size={stage} color={t.gold} opacity={t.dark ? 0.6 : 0.55} style={{ left: 0, top: (h - stage) / 2 }} />
        <Glow size={170} color={t.acc} opacity={0.3} style={{ left: stage / 2 - 10, top: h - 170 }} />
        <Hover source={KEY} w={166} h={204} tilt={12} amp={10} spin={-10} />
        <Twinkle x={stage * 0.14} y={60} size={18} color={t.gold} />
        <Twinkle x={stage * 0.82} y={36} size={13} delay={600} color={t.dark ? t.star : t.gold} />
        <Twinkle x={stage * 0.88} y={196} size={16} delay={1200} color={t.gold} />
        <Twinkle x={stage * 0.06} y={190} size={11} delay={1800} color={t.dark ? t.star : t.acc} />
        <Twinkle x={stage * 0.6} y={8} size={9} delay={2300} color={t.gold} />
      </View>
      <Txt v="eyebrow" style={{ color: t.dark ? t.gold : t.eyebrow }}>Тариф</Txt>
      <View style={styles.title}>
        <Txt style={[styles.h, { color: t.ink }]}>UniHelper</Txt>
        <Txt serif style={[styles.h, styles.serif, { color: t.dark ? t.gold : t.acc }]}>Pro</Txt>
      </View>
      <Txt color="muted" style={{ textAlign: "center", maxWidth: 330, marginTop: 6 }}>
        Снимает лимиты, открывает хард-режим и больше проверок ИИ.
      </Txt>
    </View>
  );
}

/** Лучи света: веер тонких клиньев, медленно вращается (при «уменьшении движения» — стоит). */
function Rays({ size, color, style }: { size: number; color: string; style?: object }) {
  const reduce = useReducedMotion();
  const r = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    r.value = withRepeat(withTiming(360, { duration: 60000, easing: Easing.linear }), -1, false);
  }, [r, reduce]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  const c = size / 2, R = size / 2, n = 14;
  const d = Array.from({ length: n }, (_, i) => {
    const mid = (i / n) * Math.PI * 2, w = i % 2 ? 0.05 : 0.09;
    const p = (ang: number) => `${(c + R * Math.cos(ang)).toFixed(1)} ${(c + R * Math.sin(ang)).toFixed(1)}`;
    return `M${c} ${c}L${p(mid - w)}L${p(mid + w)}Z`;
  }).join("");
  return (
    <Animated.View style={[{ position: "absolute", width: size, height: size }, style, a]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="rays" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.42} />
            <Stop offset="0.55" stopColor={color} stopOpacity={0.12} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={d} fill="url(#rays)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 4 },
  h: { fontFamily: FONT.heavy, fontSize: 38, lineHeight: 46, letterSpacing: -1.1 },
  serif: { fontFamily: FONT.serif, fontSize: 48, letterSpacing: 0 },
});
