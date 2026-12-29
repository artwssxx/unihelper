import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";
import { alpha } from "./kit";
import { SparkShape } from "./glyphs";

// «Монетный взрыв»: монетки разлетаются из точки нажатия, падают с ускорением и гаснут,
// кольцо-волна и крупное «+N» — награда ощущается. Плюс вибрация «звона».

const COIN = require("../../../assets/renders/coin.webp");

type Shot = { id: number; x: number; y: number; text: string };
type Bit = { a: number; d: number; size: number; rot: number; delay: number; spark: boolean };

export function useCoinBurst() {
  const [shots, setShots] = useState<Shot[]>([]);
  /** amount — «+N»; text — своя подпись вместо суммы (например, после покупки). */
  const fire = useCallback((amount: number, at?: { x: number; y: number }, text?: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    [140, 230, 330].forEach((ms) => setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), ms));
    setShots((s) => [...s, { id: Date.now() + Math.random(), x: at?.x ?? -1, y: at?.y ?? -1, text: text ?? `+${amount}` }]);
  }, []);
  const done = useCallback((id: number) => setShots((s) => s.filter((x) => x.id !== id)), []);
  const node = (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {shots.map((s) => <Burst key={s.id} shot={s} onDone={done} />)}
    </View>
  );
  return { fire, node };
}

function makeBits(): Bit[] {
  return Array.from({ length: 18 }, (_, i) => ({
    a: (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.5 - Math.PI / 2,
    d: 70 + Math.random() * 110,
    size: 16 + Math.random() * 16,
    rot: (Math.random() - 0.5) * 540,
    delay: Math.random() * 0.12,
    spark: i % 4 === 0,
  }));
}

function Burst({ shot, onDone }: { shot: Shot; onDone: (id: number) => void }) {
  const { t } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [bits] = useState(makeBits);
  const p = useSharedValue(0);
  const pop = useSharedValue(0);
  const out = useSharedValue(0);
  const x = shot.x >= 0 ? shot.x : width / 2;
  const y = shot.y >= 0 ? shot.y : height * 0.45;
  useEffect(() => {
    const finish = () => onDone(shot.id);
    p.value = withTiming(1, { duration: reduce ? 10 : 1250, easing: Easing.linear });
    pop.value = withSpring(1, { damping: 10, stiffness: 190 });
    // Убираем вспышку, когда догорит подпись «+N» (она живёт дольше монеток).
    out.value = withDelay(1000, withTiming(1, { duration: 380 }, (ok) => { if (ok) scheduleOnRN(finish); }));
  }, [p, pop, out, onDone, shot.id, reduce]);
  const ring = useAnimatedStyle(() => ({
    opacity: Math.max(0, 0.9 - p.value * 2.2),
    transform: [{ scale: 0.3 + p.value * 3.2 }],
  }));
  const plus = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 1.4) * (1 - out.value),
    transform: [{ translateY: -36 - pop.value * 14 - out.value * 46 }, { scale: 0.4 + pop.value * 0.6 + out.value * 0.08 }],
  }));
  return (
    <View style={[StyleSheet.absoluteFill]} pointerEvents="none">
      <Animated.View style={[styles.ring, { left: x - 40, top: y - 40, borderColor: alpha(t.gold, 0.85) }, ring]} />
      {!reduce && bits.map((b, i) => <BitView key={i} bit={b} p={p} x={x} y={y} color={t.gold} />)}
      <Animated.View style={[styles.plusWrap, { left: Math.max(8, Math.min(width - 228, x - 110)), top: Math.max(90, y - 30) }, plus]}>
        <View style={[styles.plus, { backgroundColor: t.dark ? t.surface2 : t.surface, borderColor: alpha(t.gold, 0.6), shadowColor: t.gold }]}>
          <Image source={COIN} style={{ width: 26, height: 28 }} contentFit="contain" />
          <Txt v="h3" numberOfLines={1} style={{ color: t.dark ? t.gold : t.ink }}>{shot.text}</Txt>
        </View>
      </Animated.View>
    </View>
  );
}

function BitView({ bit, p, x, y, color }: { bit: Bit; p: SharedValue<number>; x: number; y: number; color: string }) {
  const s = useAnimatedStyle(() => {
    const k = Math.min(1, Math.max(0, (p.value - bit.delay) / (1 - bit.delay)));
    const e = 1 - (1 - k) ** 3;
    const dx = Math.cos(bit.a) * bit.d * e;
    const dy = Math.sin(bit.a) * bit.d * e - 40 * e + 300 * k * k;
    return {
      opacity: k <= 0 ? 0 : k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3),
      transform: [{ translateX: dx }, { translateY: dy }, { rotate: `${bit.rot * k}deg` }, { scale: k < 0.12 ? k / 0.12 : 1 - k * 0.25 }],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: x - bit.size / 2, top: y - bit.size / 2 }, s]}>
      {bit.spark ? <SparkShape size={bit.size * 0.8} color={color} /> : <Image source={COIN} style={{ width: bit.size, height: bit.size * 1.1 }} contentFit="contain" />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ring: { position: "absolute", width: 80, height: 80, borderRadius: 40, borderWidth: 3 },
  plusWrap: { position: "absolute", width: 220, alignItems: "center" },
  plus: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, borderWidth: 1, paddingLeft: 10, paddingRight: 16, paddingVertical: 6, shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 10 },
});
