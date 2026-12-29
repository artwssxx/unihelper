import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { forwardRef, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView, Modal, PanResponder, Pressable, StyleSheet, TextInput, View, useWindowDimensions,
  type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle,
} from "react-native";
import Animated, {
  Easing, FadeIn, FadeInDown, SlideInDown, ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseDecimal, typingDecimal } from "@/lib/num";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Icon, type IconName } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { QIcon, type QIconName } from "./icons";
import { comma } from "./model";
import { tr } from "~/i18n";

// Детали анкеты: всё крупное, нажимается пальцем, отвечает пружинкой и вибрацией.

/** Каскадное появление блоков шага. */
export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(70 + i * 60).duration(420).easing(Easing.out(Easing.cubic))} style={style}>
      {children}
    </Animated.View>
  );
}

/** Вопрос: раздел, крупный заголовок с акцентным словом (Instrument Serif), подсказка. */
export function Ask({ section, a, em, b, hint, optional }: { section: string; a: string; em?: string; b?: string; hint?: string; optional?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Rise i={0} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Txt v="eyebrow">{section}</Txt>
        {optional && (
          <View style={[styles.tag, { borderColor: t.line2 }]}>
            <Txt v="tiny" color="faint">по желанию</Txt>
          </View>
        )}
      </Rise>
      <Rise i={1}>
        <Txt v="h2" style={styles.title} accessibilityRole="header">
          {a}
          {em ? <Txt v="h2" serif style={[styles.title, styles.em, { color: t.acc }]}>{em}</Txt> : null}
          {b ?? ""}
        </Txt>
      </Rise>
      {hint ? <Rise i={2}><Txt color="muted">{hint}</Txt></Rise> : null}
    </View>
  );
}

/** Отметка выбора: круг (один вариант) или квадрат (несколько), заполняется цветом главной кнопки. */
export function Mark({ on, multi }: { on: boolean; multi?: boolean }) {
  const { t } = useTheme();
  const r = multi ? 8 : 13;
  return (
    <View style={[styles.mark, { borderRadius: r, borderColor: on ? "transparent" : t.line2 }]}>
      {on && (
        <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.over}>
          <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, { borderRadius: r, alignItems: "center", justifyContent: "center" }]}>
            <Icon name="check" size={16} color={t.onCta} width={2.6} />
          </LinearGradient>
        </Animated.View>
      )}
    </View>
  );
}

/** Пружинка при выборе (не при первом показе). */
function usePop(on: boolean) {
  const s = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (on) s.value = withSequence(withTiming(1.03, { duration: 110 }), withSpring(1, { damping: 10, stiffness: 240 }));
  }, [on, s]);
  return useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
}

/** Карточка-вариант во всю ширину. */
export function Option({ on, onPress, title, sub, right, multi, disabled, label }: {
  on: boolean; onPress: () => void; title: string; sub?: string; right?: ReactNode; multi?: boolean; disabled?: boolean; label?: string;
}) {
  const { t } = useTheme();
  const pop = usePop(on);
  return (
    <Animated.View style={pop}>
      <Press
        onPress={onPress}
        disabled={disabled}
        haptic="select"
        scale={0.98}
        accessibilityRole={multi ? "checkbox" : "radio"}
        accessibilityState={{ checked: on, disabled }}
        accessibilityLabel={label ?? (sub ? `${title}. ${sub}` : title)}
        style={[styles.option, { backgroundColor: t.surface, borderColor: on ? t.accent : t.line }, disabled && { opacity: 0.45 }]}
      >
        {on && <View style={[StyleSheet.absoluteFill, { backgroundColor: t.infoBg }]} />}
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title">{title}</Txt>
          {sub ? <Txt v="small" color="muted">{sub}</Txt> : null}
        </View>
        {right}
        <Mark on={on} multi={multi} />
      </Press>
    </Animated.View>
  );
}

/** Крупная плитка (класс/курс): выбранная заливается цветом главной кнопки. */
export function Tile({ on, onPress, big, small, label }: { on: boolean; onPress: () => void; big: string; small: string; label: string }) {
  const { t } = useTheme();
  const pop = usePop(on);
  return (
    <Animated.View style={[{ flex: 1 }, pop]}>
      <Press
        onPress={onPress}
        haptic="select"
        scale={0.95}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={label}
        style={[styles.tile, { backgroundColor: t.surface, borderColor: on ? "transparent" : t.line }, on && { shadowColor: t.ctaGlow }, on && styles.tileGlow]}
      >
        {on && <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={[styles.over, { borderRadius: 22 }]} />}
        <Txt v="num" color={on ? "onCta" : "ink"}>{big}</Txt>
        <Txt v="small" color={on ? "onCta" : "muted"}>{small}</Txt>
      </Press>
    </Animated.View>
  );
}

/** Чип: страны, быстрые ответы, уровни. */
export function Pill({ on, label, onPress, trail, disabled, a11y, small }: {
  on?: boolean; label: string; onPress: () => void; trail?: ReactNode; disabled?: boolean; a11y?: string; small?: boolean;
}) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      haptic="select"
      scale={0.94}
      accessibilityRole={on === undefined ? "button" : "checkbox"}
      accessibilityState={on === undefined ? { disabled } : { checked: on, disabled }}
      accessibilityLabel={a11y ?? label}
      style={[
        styles.pill,
        small && styles.pillSmall,
        { backgroundColor: t.surface, borderColor: on ? t.accent : t.line },
        disabled && { opacity: 0.4 },
      ]}
    >
      {on && <View style={[StyleSheet.absoluteFill, { backgroundColor: t.infoBg }]} />}
      {on && <Animated.View entering={ZoomIn.duration(180)}><Icon name="check" size={15} color={t.accent} width={2.6} /></Animated.View>}
      <Txt v={small ? "small" : "title"} style={small ? undefined : { fontSize: 15 }}>{label}</Txt>
      {trail}
    </Press>
  );
}

type FieldProps = TextInputProps & { label?: string; invalid?: boolean; big?: boolean };

/** Текстовое поле в стиле приложения: рамка подсвечивается при вводе. */
export const Field = forwardRef<TextInputInstance, FieldProps>(function Field({ label, invalid, big, style, onFocus, onBlur, ...rest }, ref) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {label ? <Txt v="small" color="muted">{label}</Txt> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        {...rest}
        onFocus={(e) => { setFocus(true); onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); onBlur?.(e); }}
        style={[
          styles.field,
          big && styles.fieldBig,
          { color: t.ink, backgroundColor: t.surface, borderColor: invalid ? t.bad : focus ? t.accent : t.line2 },
          style,
        ]}
      />
    </View>
  );
});

/**
 * Крупное числовое поле: принимает и запятую, и точку («4,2»), не стирает ввод, отдаёт число или null —
 * как NumberInput сайта. Целые (SAT) — decimals={false}.
 */
export function NumberField({ value, onChange, decimals = true, placeholder, suffix, maxLength = 5, label, invalid }: {
  value: number | null; onChange: (v: number | null) => void; decimals?: boolean; placeholder?: string; suffix?: string; maxLength?: number; label: string; invalid?: boolean;
}) {
  const { t } = useTheme();
  const ref = useRef<TextInputInstance>(null);
  const [focus, setFocus] = useState(false);
  const [raw, setRaw] = useState(value == null ? "" : comma(value));
  // Значение поменяли снаружи (быстрый выбор, смена шкалы) — показываем его.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (parseDecimal(raw) !== (value ?? null)) setRaw(value == null ? "" : comma(value));
  }
  return (
    <Pressable
      onPress={() => ref.current?.focus()}
      accessible={false}
      style={[styles.numBox, { backgroundColor: t.surface, borderColor: invalid ? t.bad : focus ? t.accent : t.line2 }]}
    >
      <TextInput
        ref={ref}
        value={raw}
        onChangeText={(v) => {
          if (!typingDecimal(v) || (!decimals && /[.,]/.test(v))) return;
          setRaw(v);
          onChange(parseDecimal(v));
        }}
        keyboardType={decimals ? "decimal-pad" : "number-pad"}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        accessibilityLabel={label}
        autoComplete="off"
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[styles.numInput, { color: t.ink }]}
      />
      {suffix ? <Txt v="h3" color="faint">{suffix}</Txt> : null}
    </Pressable>
  );
}

/** Сообщение, что не так с ответом. */
export function Problem({ text }: { text: string }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(180)} style={[styles.problem, { backgroundColor: t.badBg }]} accessibilityLiveRegion="polite">
      <Txt v="small" style={{ color: t.bad }}>{text}</Txt>
    </Animated.View>
  );
}

/** Пояснение с кнопкой (например, «это можно сделать потом на сайте»). */
export function Note({ icon = "globe", title, text, action, onAction }: { icon?: IconName; title: string; text: string; action?: string; onAction?: () => void }) {
  const { t } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: t.infoBg, borderColor: t.line }]}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={[styles.noteIcon, { backgroundColor: t.surface }]}><Icon name={icon} size={18} color={t.accent} /></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title" style={{ fontSize: 15 }}>{title}</Txt>
          <Txt v="small" color="muted">{text}</Txt>
        </View>
      </View>
      {action && onAction ? (
        <Press onPress={onAction} scale={0.97} accessibilityRole="button" accessibilityLabel={action} style={[styles.noteBtn, { borderColor: t.line2, backgroundColor: t.surface }]}>
          <Txt v="small" color="accent">{action}</Txt>
          <Icon name="chevron" size={16} color={t.accent} />
        </Press>
      ) : null}
    </View>
  );
}

/** Круглая кнопка с иконкой (не меньше 44 пунктов). */
export function RoundBtn({ icon, q, onPress, label, disabled, size = 48 }: { icon?: IconName; q?: QIconName; onPress: () => void; label: string; disabled?: boolean; size?: number }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      haptic="select"
      scale={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: t.surface, borderColor: t.line2 }, disabled && { opacity: 0.35 }]}
    >
      {q ? <QIcon name={q} size={20} color={t.ink} /> : icon ? <Icon name={icon} size={20} color={t.ink} /> : null}
    </Press>
  );
}

/** Счётчик − число +. */
export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onChange(Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === "increment" ? 1 : -1))))}
    >
      <RoundBtn q="minus" size={60} label="Меньше" disabled={value <= min} onPress={() => onChange(Math.max(min, value - 1))} />
      <View style={{ minWidth: 110, alignItems: "center" }}>
        <Animated.View key={value} entering={ZoomIn.springify().damping(13)}>
          <Txt v="num" style={{ fontSize: 64, lineHeight: 70 }}>{value}</Txt>
        </Animated.View>
      </View>
      <RoundBtn q="plus" size={60} label="Больше" disabled={value >= max} onPress={() => onChange(Math.min(max, value + 1))} />
    </View>
  );
}

const THUMB = 30;

/** Ползунок с шагом: палец тянет «таблетку», каждые 5000 — лёгкий щелчок вибрацией. */
export function Slider({ value, min, max, step, onChange, label, valueText, onActive }: {
  value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; valueText: string; onActive?: (on: boolean) => void;
}) {
  const { t } = useTheme();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const grow = useSharedValue(1);
  const wRef = useRef(0);
  const start = useRef(0);
  const last = useRef(value);
  const dragging = useRef(false);
  const cb = useRef({ onChange, onActive, min, max, step });
  useEffect(() => { cb.current = { onChange, onActive, min, max, step }; });
  const frac = (Math.min(max, Math.max(min, value)) - min) / (max - min);
  useEffect(() => {
    last.current = value;
    if (!dragging.current) x.set(withSpring(frac * w, { damping: 20, stiffness: 220 }));
  }, [frac, w, value, x]);

  const pan = useMemo(() => {
    const to = (px: number) => {
      const W = wRef.current;
      if (!W) return;
      const { min: lo, max: hi, step: st } = cb.current;
      const cx = Math.max(0, Math.min(W, px));
      x.set(cx);
      const v = Math.min(hi, Math.max(lo, Math.round((lo + (cx / W) * (hi - lo)) / st) * st));
      if (v !== last.current) {
        if (Math.floor(v / 5000) !== Math.floor(last.current / 5000) || v === lo || v === hi) Haptics.selectionAsync().catch(() => {});
        last.current = v;
        cb.current.onChange(v);
      }
    };
    const end = () => {
      dragging.current = false;
      grow.set(withSpring(1, { damping: 12, stiffness: 260 }));
      const { min: lo, max: hi } = cb.current;
      x.set(withSpring(((last.current - lo) / (hi - lo)) * wRef.current, { damping: 20, stiffness: 260 }));
      cb.current.onActive?.(false);
    };
    // Ссылки читаются только в обработчиках жеста, не при отрисовке; PanResponder создаётся один раз.
    // eslint-disable-next-line react-hooks/refs
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        dragging.current = true;
        cb.current.onActive?.(true);
        grow.set(withSpring(1.18, { damping: 12, stiffness: 300 }));
        start.current = e.nativeEvent.locationX - THUMB / 2;
        to(start.current);
      },
      onPanResponderMove: (_, g) => to(start.current + g.dx),
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  }, [x, grow]);

  const fill = useAnimatedStyle(() => ({ width: x.value }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: grow.value }] }));
  const nudge = (d: number) => onChange(Math.max(min, Math.min(max, value + d * step)));

  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => { const W = e.nativeEvent.layout.width - THUMB; wRef.current = W; setW(W); }}
      style={styles.slider}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: valueText }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? 1 : -1)}
    >
      <View pointerEvents="none" style={[styles.track, { backgroundColor: t.fill, borderColor: t.line }]}>
        <Animated.View style={[styles.trackFill, fill]}>
          <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: t.surface, borderColor: t.accent, shadowColor: t.ctaGlow }, thumb]}>
        <LinearGradient colors={t.cta} style={styles.thumbDot} />
      </Animated.View>
    </View>
  );
}

/** Нижний лист поверх экрана: тянется снизу пружиной, закрывается по фону, крестиком и кнопкой «Назад». */
export function Sheet({ open, onClose, title, children, tall, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean; footer?: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Animated.View entering={FadeIn.duration(220)} style={StyleSheet.absoluteFill}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, opacity: 0.78 }]} onPress={onClose} accessibilityRole="button" accessibilityLabel={tr("Закрыть")} />
        </Animated.View>
        <View style={{ flex: 1, justifyContent: "flex-end", paddingTop: tall ? Math.max(ins.top + 16, height * 0.1) : ins.top + 40 }} pointerEvents="box-none">
          <Animated.View
            entering={SlideInDown.springify().damping(22).stiffness(190)}
            style={[styles.sheet, { backgroundColor: t.surface, borderColor: t.line2, paddingBottom: ins.bottom + 14 }, tall && { flex: 1 }]}
          >
            <View style={[styles.handle, { backgroundColor: t.line2 }]} />
            <View style={styles.sheetHead}>
              <Txt v="h3" style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
              <RoundBtn q="close" size={44} label="Закрыть" onPress={onClose} />
            </View>
            <View style={tall ? { flex: 1 } : undefined}>{children}</View>
            {footer ? <View style={{ paddingHorizontal: 18, paddingTop: 10 }}>{footer}</View> : null}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Строка-кнопка, которая выглядит как поле (открывает лист). */
export function PickerRow({ icon = "search", text, onPress, label }: { icon?: IconName; text: string; onPress: () => void; label: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} scale={0.98} accessibilityRole="button" accessibilityLabel={label} style={[styles.pickerRow, { backgroundColor: t.surface, borderColor: t.line2 }]}>
      <Icon name={icon} size={20} color={t.faint} />
      <Txt v="title" color="faint" style={{ flex: 1, fontSize: 15 }} numberOfLines={1}>{text}</Txt>
      <QIcon name="down" size={18} color={t.faint} />
    </Press>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 29, lineHeight: 35 },
  em: { fontSize: 33, letterSpacing: 0 },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  mark: { width: 26, height: 26, borderWidth: 1.5 },
  /** Заливка поверх рамки 1,5 — без светлого ободка по краю. */
  over: { position: "absolute", top: -1.5, left: -1.5, right: -1.5, bottom: -1.5 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 14, overflow: "hidden" },
  tile: { minHeight: 104, borderRadius: 22, borderWidth: 1.5, alignItems: "center", justifyContent: "center", gap: 0 },
  tileGlow: { shadowOffset: { width: 0, height: 10 }, shadowOpacity: 1, shadowRadius: 16, elevation: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 46, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 16, overflow: "hidden" },
  pillSmall: { minHeight: 44, paddingHorizontal: 14 },
  field: { minHeight: 56, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 16, fontFamily: FONT.semi, fontSize: 16 },
  fieldBig: { minHeight: 64, fontSize: 21, fontFamily: FONT.bold },
  numBox: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 10, borderRadius: 24, borderWidth: 1.5, paddingHorizontal: 18, paddingVertical: 18, minHeight: 104 },
  numInput: { fontFamily: FONT.heavy, fontSize: 54, letterSpacing: -1.5, minWidth: 120, textAlign: "center", paddingVertical: 0, includeFontPadding: false },
  problem: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  note: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 12 },
  noteIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  noteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14 },
  round: { alignItems: "center", justifyContent: "center", borderWidth: 1.5 },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18, paddingVertical: 8 },
  slider: { height: 56, justifyContent: "center", paddingHorizontal: THUMB / 2 },
  track: { height: 12, borderRadius: 6, borderWidth: 1, overflow: "hidden" },
  trackFill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 6, overflow: "hidden" },
  thumb: { position: "absolute", left: 0, top: (56 - THUMB) / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 2.5, alignItems: "center", justifyContent: "center", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 10, elevation: 6 },
  thumbDot: { width: 12, height: 12, borderRadius: 6 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, paddingTop: 8 },
  handle: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 6 },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingBottom: 10 },
  pickerRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 16 },
});
