import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { forwardRef, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type TextInputInstance, type TextInputProps } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";
import type { SyncStatus } from "./store";

// Общие детали экранов «Портфолио»: шапка, переключатель, поля, пометки, лист снизу.

export const go = (path: string) => router.push(path as Href);
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/" as Href));

/** Круглая кнопка шапки. */
export function RoundBtn({ glyph, label, onPress, onDark }: { glyph: GlyphName; label: string; onPress: () => void; onDark?: boolean }) {
  const { t } = useTheme();
  const bg = onDark ? "rgba(10,14,28,0.42)" : t.dark ? t.fill : t.surface;
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={[styles.round, { backgroundColor: bg, borderColor: onDark ? "rgba(255,255,255,0.22)" : t.line }]}>
      <Glyph name={glyph} size={20} color={onDark ? "#ffffff" : t.ink} />
    </Press>
  );
}

/** Состояние сохранения в аккаунт: «Сохраняем…», «Сохранено», «Не сохранилось — повторить». */
export function SyncPill({ status, onRetry }: { status: SyncStatus; onRetry: () => void }) {
  const { t } = useTheme();
  if (status === "idle") return null;
  const err = status === "error";
  const text = err ? "Не сохранилось · повторить" : status === "saved" ? "Сохранено" : "Сохраняем…";
  const fg = err ? t.bad : status === "saved" ? t.good : t.faint;
  return (
    <Animated.View key={status} entering={FadeIn.duration(180)}>
      <Press onPress={err ? onRetry : undefined} disabled={!err} haptic={err ? "select" : false} accessibilityRole={err ? "button" : "text"} style={[styles.sync, { backgroundColor: err ? t.badBg : t.fill }]}>
        {err ? <Glyph name="cloud" size={14} color={fg} width={2.2} /> : status === "saved" ? <Glyph name="check" size={14} color={fg} width={2.6} /> : <ActivityIndicator size="small" color={fg} style={{ transform: [{ scale: 0.7 }] }} />}
        <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
      </Press>
    </Animated.View>
  );
}

/** Блок редактора: значок, заголовок, справа — действие. */
export function Block({ glyph, title, right, children, delay = 0, tone }: { glyph: GlyphName; title: string; right?: ReactNode; children: ReactNode; delay?: number; tone?: string }) {
  const { t } = useTheme();
  const c = tone ?? t.accent;
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(440)} style={[styles.block, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
      <View style={styles.blockHead}>
        <View style={[styles.blockIco, { backgroundColor: t.dark ? "rgba(143,168,255,0.12)" : t.infoBg }]}>
          <Glyph name={glyph} size={18} color={c} width={2.2} />
        </View>
        <Txt v="h3" style={{ flex: 1 }}>{title}</Txt>
        {right}
      </View>
      {children}
    </Animated.View>
  );
}

/** Переключатель: подложка перекрашивается, кружок переезжает пружиной. */
export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { t } = useTheme();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => { p.set(withSpring(on ? 1 : 0, { damping: 16, stiffness: 240 })); }, [on, p]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.get(), [0, 1], [t.dark ? "rgba(255,255,255,0.14)" : "rgba(17,24,52,0.16)", t.blue]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: p.get() * 20 }] }));
  return (
    <Press
      onPress={() => onChange(!on)}
      disabled={disabled}
      haptic="select"
      scale={0.92}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Press>
  );
}

/** Строка с переключателем: подпись, пояснение, справа — переключатель или свой элемент. */
export function SwitchRow({ glyph, title, sub, on, onChange, right }: { glyph?: GlyphName; title: string; sub?: string | null; on?: boolean; onChange?: (v: boolean) => void; right?: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={styles.switchRow}>
      {glyph && <Glyph name={glyph} size={19} color={t.muted} width={2} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="title">{title}</Txt>
        {sub ? <Txt v="tiny" color="faint">{sub}</Txt> : null}
      </View>
      {right ?? (onChange && <Toggle on={Boolean(on)} onChange={onChange} label={title} />)}
    </View>
  );
}

type BoxProps = TextInputProps & { multiline?: boolean; prefix?: string; minHeight?: number };
/** Поле ввода: рамка загорается при вводе. Текст ученика — без перевода. */
export const Box = forwardRef<TextInputInstance, BoxProps>(function Box({ multiline, style, onFocus, onBlur, placeholder, prefix, minHeight, accessibilityLabel, ...rest }, ref) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.box, multiline && styles.boxMulti, minHeight ? { minHeight } : null, { backgroundColor: t.dark ? "rgba(255,255,255,0.035)" : t.surface2, borderColor: focus ? t.accent : t.line2 }]}>
      {prefix ? <Txt v="title" color="faint" noTranslate>{prefix}</Txt> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        placeholder={placeholder ? tr(placeholder) : undefined}
        accessibilityLabel={accessibilityLabel ? tr(accessibilityLabel) : undefined}
        {...rest}
        onFocus={(e) => { setFocus(true); onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); onBlur?.(e); }}
        style={[styles.input, multiline && styles.inputMulti, minHeight ? { minHeight: minHeight - 24 } : null, { color: t.ink }, style]}
      />
    </View>
  );
});

/** Подпись поля и счётчик справа. */
export function FieldHead({ label, n, max }: { label: string; n?: number; max?: number }) {
  const { t } = useTheme();
  return (
    <View style={styles.fieldHead}>
      <Txt v="small" color="muted" style={{ flex: 1 }}>{label}</Txt>
      {n != null && max ? <Txt v="tiny" style={{ color: n >= max ? t.warn : t.faint }}>{`${n}/${max}`}</Txt> : null}
    </View>
  );
}

/** Пометка-строка: подсказка, предупреждение, ошибка, хорошо. */
export function Note({ kind = "info", glyph, children, action, onClose }: { kind?: "info" | "warn" | "bad" | "good" | "plain"; glyph?: GlyphName; children: ReactNode; action?: ReactNode; onClose?: () => void }) {
  const { t } = useTheme();
  const c = kind === "warn" ? { fg: t.warn, bg: t.warnBg } : kind === "bad" ? { fg: t.bad, bg: t.badBg } : kind === "good" ? { fg: t.good, bg: t.goodBg } : kind === "plain" ? { fg: t.muted, bg: t.fill } : { fg: t.accent, bg: t.infoBg };
  return (
    <Animated.View entering={FadeInDown.duration(260)} style={[styles.note, { backgroundColor: c.bg }]} accessibilityLiveRegion="polite">
      <View style={styles.noteRow}>
        <Glyph name={glyph ?? (kind === "good" ? "check" : kind === "info" || kind === "plain" ? "bulb" : "alert")} size={17} color={c.fg} width={2.2} />
        <View style={{ flex: 1 }}>{typeof children === "string" ? <Txt v="small" style={{ color: kind === "plain" ? t.muted : t.ink }}>{children}</Txt> : children}</View>
        {onClose && (
          <Press onPress={onClose} haptic={false} hitSlop={10} accessibilityRole="button" accessibilityLabel="Скрыть">
            <Glyph name="close" size={15} color={t.faint} />
          </Press>
        )}
      </View>
      {action}
    </Animated.View>
  );
}

/** Маленькая кнопка: обычная (с рамкой) или главная (градиент). */
export function MiniBtn({ title, glyph, onPress, tone, disabled, loading, filled, grow }: { title: string; glyph?: GlyphName; onPress?: () => void; tone?: string; disabled?: boolean; loading?: boolean; filled?: boolean; grow?: boolean }) {
  const { t } = useTheme();
  const fg = filled ? t.onCta : tone ?? t.ink;
  const body = (
    <>
      {loading ? <ActivityIndicator size="small" color={fg} style={{ transform: [{ scale: 0.8 }] }} /> : glyph ? <Glyph name={glyph} size={16} color={fg} width={2.2} /> : null}
      <Txt v="small" style={{ color: fg }}>{title}</Txt>
    </>
  );
  return (
    <Press onPress={onPress} disabled={disabled || loading} haptic="select" scale={0.95} accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} style={[{ opacity: disabled ? 0.45 : 1 }, grow && { flexGrow: 1 }, filled && styles.miniGlow, filled && { shadowColor: t.ctaGlow }]}>
      {filled ? (
        <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.mini}>{body}</LinearGradient>
      ) : (
        <View style={[styles.mini, { borderWidth: 1, borderColor: tone ?? t.line2, backgroundColor: t.dark ? t.fill : t.surface }]}>{body}</View>
      )}
    </Press>
  );
}

/** Квадратная кнопка-иконка. */
export function IconBtn({ glyph, label, onPress, disabled, tone, size = 36 }: { glyph: GlyphName; label: string; onPress: () => void; disabled?: boolean; tone?: string; size?: number }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} haptic="select" scale={0.88} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={[styles.iconBtn, { width: size, height: size, borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface, opacity: disabled ? 0.3 : 1 }]}>
      <Glyph name={glyph} size={17} color={tone ?? t.ink} width={2.2} />
    </Press>
  );
}

/** Пилюля-статус. */
export function Pill({ text, fg, bg, glyph }: { text: string; fg: string; bg: string; glyph?: GlyphName }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {glyph && <Glyph name={glyph} size={13} color={fg} width={2.4} />}
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}

/**
 * Лист снизу: выезжает пружиной поверх затемнения, закрывается крестиком, тапом по фону и «Назад».
 * open=false — сначала уезжает, потом пропадает.
 */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(open);
  const y = useSharedValue(height);
  const dim = useSharedValue(0);
  // Открыли — монтируем сразу (до анимации появления); закрыли — убираем после того, как лист уедет.
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open) {
      y.set(withSpring(0, { damping: 20, stiffness: 190, mass: 0.9 }));
      dim.set(withTiming(1, { duration: 220 }));
      return;
    }
    y.set(withTiming(height, { duration: 230, easing: Easing.in(Easing.cubic) }));
    dim.set(withTiming(0, { duration: 230 }));
    const id = setTimeout(() => setShown(false), 240);
    return () => clearTimeout(id);
  }, [open, height, y, dim]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const back = useAnimatedStyle(() => ({ opacity: dim.get() }));
  if (!shown) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, back]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.bottom} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { backgroundColor: t.surface, borderColor: t.line, maxHeight: height - ins.top - 24 }, sheet]}>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          <View style={styles.head}>
            <Txt v="h3" style={{ flex: 1 }} noTranslate={false}>{title ?? ""}</Txt>
            <Press onPress={onClose} haptic="select" style={[styles.close, { backgroundColor: t.fill }]} accessibilityRole="button" accessibilityLabel="Закрыть">
              <Glyph name="close" size={18} color={t.muted} />
            </Press>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            <View style={{ paddingHorizontal: 20, paddingBottom: footer ? 12 : ins.bottom + 20, gap: 14 }}>{children}</View>
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: ins.bottom + 16, borderTopWidth: 1, borderColor: t.line }}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  sync: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 30, paddingHorizontal: 12, borderRadius: 999 },
  block: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 14 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  blockHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  blockIco: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  track: { width: 46, height: 26, borderRadius: 13, padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#ffffff", shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  box: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, minHeight: 50 },
  boxMulti: { alignItems: "flex-start", paddingVertical: 12 },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 15.5, paddingVertical: 10 },
  inputMulti: { minHeight: 96, paddingVertical: 0, lineHeight: 22 },
  fieldHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  note: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  noteRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  mini: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 14 },
  miniGlow: { borderRadius: 14, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 10, elevation: 4 },
  iconBtn: { borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  dim: { backgroundColor: "rgba(5,9,28,0.62)" },
  bottom: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, overflow: "hidden", flexShrink: 1 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginTop: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
