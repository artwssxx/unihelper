import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming, runOnJS, useAnimatedReaction } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "./Txt";

const ACircle = Animated.createAnimatedComponent(Circle);

/** Кольцо силы профиля (1–100, «из 100»): заполняется плавно, число набирается вместе с ним. */
/** tone="theme" — на фоне экрана (цвета темы), по умолчанию — на тёмной эмали (белый текст). */
export function Ring({ value, size = 132, stroke = 11, label, tone = "light" }: { value: number | null; size?: number; stroke?: number; label?: string; tone?: "light" | "theme" }) {
  const { t } = useTheme();
  const ink = tone === "theme" ? t.ink : "#ffffff";
  const sub = tone === "theme" ? t.faint : "rgba(255,255,255,0.7)";
  const track = tone === "theme" ? t.line2 : "rgba(255,255,255,0.12)";
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  const [shown, setShown] = useState(0);
  useEffect(() => { p.value = withTiming(Math.max(0, Math.min(100, Number.isFinite(value) ? (value as number) : 0)) / 100, { duration: 1300, easing: Easing.out(Easing.cubic) }); }, [value, p]);
  useAnimatedReaction(() => Math.round(p.value * 100), (n, prev) => { if (n !== prev) runOnJS(setShown)(n); });
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Defs>
          <LinearGradient id="rg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffb38a" />
            <Stop offset="0.55" stopColor="#ee7f4f" />
            <Stop offset="1" stopColor="#8fa8ff" />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke="url(#rg)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
      </Svg>
      <Txt v="num" style={{ color: ink, fontSize: size > 150 ? 52 : 40, lineHeight: size > 150 ? 56 : 44 }}>{value == null || !Number.isFinite(value) ? "—" : shown}</Txt>
      <Txt v="tiny" style={{ color: sub, marginTop: -2 }}>{label ?? "из 100"}</Txt>
    </View>
  );
}
