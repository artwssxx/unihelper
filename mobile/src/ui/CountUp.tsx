import { useEffect, useState } from "react";
import type { TextStyle } from "react-native";
import { Easing, runOnJS, useAnimatedReaction, useSharedValue, withTiming } from "react-native-reanimated";
import { Txt } from "./Txt";

/** Число, которое плавно набирается до нового значения (баланс монет, баллы). */
export function CountUp({ value, v = "title", style, duration = 900 }: { value: number; v?: "title" | "h3" | "h2" | "num"; style?: TextStyle; duration?: number }) {
  const p = useSharedValue(0);
  const [n, setN] = useState(0);
  useEffect(() => { p.value = withTiming(value, { duration, easing: Easing.out(Easing.cubic) }); }, [value, duration, p]);
  useAnimatedReaction(() => Math.round(p.value), (x, prev) => { if (x !== prev) runOnJS(setN)(x); });
  return <Txt v={v} style={style}>{n.toLocaleString("ru-RU")}</Txt>;
}
