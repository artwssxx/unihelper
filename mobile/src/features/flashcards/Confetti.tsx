import { useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";

// Маленький праздник в конце занятия: конфетти разлетается из центра и падает, гаснет за полторы секунды.
// При «уменьшить движение» в системе — не показываем.

type Bit = { a: number; d: number; w: number; h: number; rot: number; color: number; delay: number; round: boolean };

const make = (n: number): Bit[] =>
  Array.from({ length: n }, (_, i) => ({
    a: (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.6,
    d: 90 + Math.random() * 140,
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 10,
    rot: (Math.random() - 0.5) * 900,
    color: i % 5,
    delay: Math.random() * 0.15,
    round: i % 4 === 0,
  }));

export function Confetti({ y = 0.32, count = 34 }: { y?: number; count?: number }) {
  const { t } = useTheme();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [bits] = useState(() => make(count));
  const p = useSharedValue(0);
  useEffect(() => { p.set(withDelay(120, withTiming(1, { duration: 1600, easing: Easing.linear }))); }, [p]);
  if (reduce) return null;
  const colors = [t.acc, t.gold, t.accent, t.good, "#ffffff"];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {bits.map((b, i) => <Piece key={i} b={b} p={p} x={width / 2} y={height * y} color={colors[b.color]} />)}
    </View>
  );
}

function Piece({ b, p, x, y, color }: { b: Bit; p: SharedValue<number>; x: number; y: number; color: string }) {
  const s = useAnimatedStyle(() => {
    const k = Math.min(1, Math.max(0, (p.get() - b.delay) / (1 - b.delay)));
    const e = 1 - (1 - k) ** 3;
    return {
      opacity: k <= 0 ? 0 : k < 0.75 ? 1 : Math.max(0, 1 - (k - 0.75) / 0.25),
      transform: [
        { translateX: Math.cos(b.a) * b.d * e },
        { translateY: Math.sin(b.a) * b.d * e - 60 * e + 340 * k * k },
        { rotate: `${b.rot * k}deg` },
      ],
    };
  });
  return <Animated.View style={[{ position: "absolute", left: x - b.w / 2, top: y - b.h / 2, width: b.w, height: b.round ? b.w : b.h, borderRadius: b.round ? b.w / 2 : 2, backgroundColor: color }, s]} />;
}
