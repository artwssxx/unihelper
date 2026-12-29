import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing, Extrapolation, FadeIn, FadeInDown, FadeOut, FadeOutDown, SlideInDown, SlideOutDown, interpolate,
  useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat,
  withSequence, withTiming, type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, SparkShape } from "./glyphs";
import { tr } from "~/i18n";

// Общие детали экранов UniCoins и Pro: шапка, лист снизу, всплывашка, свечение, искорки, счётчик.

/** Токен-цвет с прозрачностью: «#f6c45f» → rgba(…, a). Строки rgba возвращаются как есть. */
export function alpha(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Переход по адресу приложения (типы маршрутов обновляются только при запуске сборщика). */
export const go = (path: string, params?: Record<string, string>) => router.push((params ? { pathname: path, params } : path) as Href);
/** Раздел сайта внутри приложения (экран /web). */
export const goWeb = (path: string, title: string) => go("/web", { path, title });
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/" as Href));

/** 1240 → «1 240». */
export const fmtInt = (n: number) => Math.round(n).toLocaleString("ru-RU");

/** Плавный счётчик: число набирается до цели (и от прошлого значения к новому). */
export function useCountUp(target: number, duration = 1100) {
  const v = useSharedValue(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    v.value = withTiming(target, { duration, easing: Easing.out(Easing.cubic) });
  }, [target, duration, v]);
  useAnimatedReaction(() => Math.round(v.value), (n, prev) => {
    if (n !== prev) scheduleOnRN(setShown, n);
  });
  return shown;
}

/** Шапка поверх прокрутки: кнопка «назад», заголовок и фон проявляются при прокрутке. */
export function TopBar({ y, title, right, close }: { y: SharedValue<number>; title: string; right?: ReactNode; close?: boolean }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const bg = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [30, 110], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View style={[styles.bar, { paddingTop: ins.top + 6 }]} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, borderBottomWidth: 1, borderBottomColor: t.line }, bg]} pointerEvents="none" />
      <Press onPress={goBack} haptic="select" style={[styles.round, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]} accessibilityRole="button" accessibilityLabel={close ? "Закрыть" : "Назад"}>
        <Glyph name={close ? "close" : "back"} size={20} color={t.ink} />
      </Press>
      <Animated.View style={[{ flex: 1, alignItems: "center" }, bg]} pointerEvents="none">
        <Txt v="title" numberOfLines={1}>{title}</Txt>
      </Animated.View>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

/** Лист снизу (подтверждение, форма): затемнение, пружина, «назад» Android закрывает, поднимается над клавиатурой. */
export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => { onClose(); return true; });
    return () => back.remove();
  }, [open, onClose]);
  // Обёртка смонтирована всегда — иначе анимация закрытия не успевает сыграть.
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {open && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: alpha(t.navy[1], 0.62) }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
        </Animated.View>
      )}
      {/* Клавиатура (форма отзыва): KeyboardAvoidingView сам считает, насколько она закрывает лист. */}
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap} pointerEvents="box-none">
        {open && (
          <Animated.View
            entering={SlideInDown.springify().damping(19).stiffness(170)}
            exiting={SlideOutDown.duration(220)}
            style={[styles.sheet, { backgroundColor: t.surface, borderColor: t.line2, paddingBottom: ins.bottom + 20 }]}
            accessibilityViewIsModal
          >
            <View style={[styles.grabber, { backgroundColor: t.line2 }]} />
            {children}
          </Animated.View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

type ToastMsg = { id: number; ok: boolean; text: string };

/** Всплывашка снизу: результат действия виден там, где палец. */
export function useToast() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), msg.ok ? 3800 : 5200);
    return () => clearTimeout(id);
  }, [msg]);
  const show = useCallback((text: string, ok = true) => setMsg({ id: Date.now(), ok, text }), []);
  return { show, node: <ToastView msg={msg} /> };
}

function ToastView({ msg }: { msg: ToastMsg | null }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {msg && (
        <Animated.View
          key={msg.id}
          entering={FadeInDown.springify().damping(16)}
          exiting={FadeOutDown.duration(200)}
          style={[styles.toast, { bottom: ins.bottom + 18, backgroundColor: t.dark ? t.surface2 : t.surface, borderColor: msg.ok ? alpha(t.good, 0.45) : alpha(t.bad, 0.45) }]}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <View style={[styles.toastDot, { backgroundColor: msg.ok ? t.goodBg : t.badBg }]}>
            <Glyph name={msg.ok ? "check" : "alert"} size={16} color={msg.ok ? t.good : t.bad} width={2.4} />
          </View>
          <Txt v="small" style={{ flex: 1 }}>{msg.text}</Txt>
        </Animated.View>
      )}
    </View>
  );
}

/** Мягкое круглое свечение (радиальный градиент). */
export function Glow({ size, color, opacity = 0.6, style }: { size: number; color: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const id = `g${Math.round(size)}${color.replace(/[^0-9a-z]/gi, "")}`;
  return (
    <View style={[{ position: "absolute", width: size, height: size }, style]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.45" stopColor={color} stopOpacity={opacity * 0.38} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Искорка, которая мерцает на месте (при «уменьшении движения» — просто видна). */
export function Twinkle({ x, y, size = 12, delay = 0, color }: { x: number; y: number; size?: number; delay?: number; color: string }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(reduce ? 1 : 0.2);
  useEffect(() => {
    if (reduce) return;
    s.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }), withTiming(0.15, { duration: 1100, easing: Easing.in(Easing.quad) }), withTiming(0.15, { duration: 900 })), -1, false));
  }, [s, delay, reduce]);
  const a = useAnimatedStyle(() => ({ opacity: s.value, transform: [{ scale: 0.5 + s.value * 0.6 }, { rotate: `${s.value * 45}deg` }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: x, top: y }, a]} pointerEvents="none">
      <SparkShape size={size} color={color} />
    </Animated.View>
  );
}

/** Рендер, который парит и чуть поворачивается в объёме — монета или ключ «живые». */
export function Hover({ source, w, h, tilt = 14, amp = 9, spin = 0 }: { source: number; w: number; h: number; tilt?: number; amp?: number; spin?: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [p, reduce]);
  const a = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { translateY: -amp * p.value },
      { rotateY: `${(p.value - 0.5) * 2 * tilt}deg` },
      { rotateZ: `${spin + (p.value - 0.5) * 4}deg` },
    ],
  }));
  return (
    <Animated.View style={a}>
      <Image source={source} style={{ width: w, height: h }} contentFit="contain" />
    </Animated.View>
  );
}

/** Полоска прогресса, которая заполняется плавно. */
export function Bar({ value, color, track, height = 8, delay = 0 }: { value: number; color: string; track: string; height?: number; delay?: number }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(delay, withTiming(Math.max(0, Math.min(1, value)), { duration: 1000, easing: Easing.out(Easing.cubic) }));
  }, [value, delay, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: "hidden" }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color }, a]} />
    </View>
  );
}

/** Заголовок раздела: строчка-«бровь» и крупный заголовок, справа — подпись или кнопка. */
export function SectionHead({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return (
    <View style={styles.head}>
      <View style={{ flex: 1, gap: 2 }}>
        {eyebrow ? <Txt v="eyebrow">{eyebrow}</Txt> : null}
        <Txt v="h2">{title}</Txt>
      </View>
      {right}
    </View>
  );
}

/** Маленькая плашка: текст и, по желанию, значок слева. */
export function Pill({ text, fg, bg, icon }: { text: string; fg: string; bg: string; icon?: ReactNode }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon}
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}

/** Русское склонение: 1 день, 2 дня, 5 дней. */
export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingBottom: 8, gap: 8, zIndex: 10 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  right: { minWidth: 42, alignItems: "flex-end" },
  sheetWrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 20, paddingTop: 10, gap: 14, shadowColor: "#050a24", shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: -6 }, elevation: 24 },
  grabber: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 4 },
  toast: { position: "absolute", left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, shadowColor: "#050a24", shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 16 },
  toastDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  head: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
});
