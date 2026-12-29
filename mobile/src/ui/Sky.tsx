import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "~/theme/ThemeProvider";

/** Статичный узор звёзд (один и тот же при каждом запуске). */
function makeStars(width: number, h: number) {
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 70 }, () => ({ x: rnd() * width, y: rnd() * h * 0.8, r: rnd() ** 3 * 1.4 + 0.35, o: 0.25 + rnd() * 0.65 }));
}

/** Фон экранов: ночью — тёмно-синее небо со звёздами, днём — утреннее с тёплым светом. Звёзды — статичный узор (дёшево). */
export function Sky({ height }: { height?: number }) {
  const { t } = useTheme();
  const { width, height: wh } = useWindowDimensions();
  const h = height ?? wh;
  const stars = useMemo(() => makeStars(width, h), [width, h]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg }]} pointerEvents="none">
      <LinearGradient colors={[t.bgTop, t.bg]} start={{ x: 0.7, y: 0 }} end={{ x: 0.4, y: 0.75 }} style={StyleSheet.absoluteFill} />
      {t.dark && (
        <Svg width={width} height={h} style={StyleSheet.absoluteFill}>
          {stars.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={t.star} opacity={p.o} />)}
        </Svg>
      )}
    </View>
  );
}

/** Полоса облаков, плывущая бесконечно (две копии подряд). */
export function Clouds({ front = false, height = 120, style }: { front?: boolean; height?: number; style?: object }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  useEffect(() => { x.value = withRepeat(withTiming(-width, { duration: front ? 42000 : 70000, easing: Easing.linear }), -1, false); }, [x, width, front]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const src = t.dark
    ? front ? require("../../assets/renders/cloud-front.webp") : require("../../assets/renders/cloud-back.webp")
    : front ? require("../../assets/renders/cloud-front-day.webp") : require("../../assets/renders/cloud-back-day.webp");
  return (
    <View style={[{ height, overflow: "hidden" }, style]} pointerEvents="none">
      <Animated.View style={[{ flexDirection: "row", width: width * 2, height }, a, !front && t.dark && { opacity: 0.8 }]}>
        <Image source={src} style={{ width, height }} contentFit="cover" />
        <Image source={src} style={{ width, height }} contentFit="cover" />
      </Animated.View>
    </View>
  );
}

/** Объект-рендер, который мягко парит. */
export function Floating({ source, w, h, delay = 0, amp = 10 }: { source: number; w: number; h: number; delay?: number; amp?: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    const id = setTimeout(() => { y.value = withRepeat(withTiming(-amp, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true); }, delay);
    return () => clearTimeout(id);
  }, [y, delay, amp]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={a}><Image source={source} style={{ width: w, height: h }} contentFit="contain" /></Animated.View>;
}
