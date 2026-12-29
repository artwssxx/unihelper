import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { forwardRef, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import type { Letter } from "@/lib/activities";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";
import { letterTone } from "./model";
import type { SyncStatus } from "./store";

// Общие детали экранов «Активности» и «Разбор заявки»: шапка, пометки, буква оценки, поля формы.

export const go = (path: string) => router.push(path as Href);
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/" as Href));

/** Круглая кнопка шапки. */
export function RoundBtn({ glyph, label, onPress }: { glyph: GlyphName; label: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={[styles.round, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]}>
      <Glyph name={glyph} size={20} color={t.ink} />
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

/** Пометка-строка: предупреждение, ошибка, хорошо, нейтрально. */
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

/** Маленькая кнопка внутри пометки или карточки. */
export function MiniBtn({ title, glyph, onPress, tone, disabled, loading, filled }: { title: string; glyph?: GlyphName; onPress?: () => void; tone?: string; disabled?: boolean; loading?: boolean; filled?: boolean }) {
  const { t } = useTheme();
  const fg = filled ? t.onCta : tone ?? t.ink;
  const body = (
    <>
      {loading ? <ActivityIndicator size="small" color={fg} style={{ transform: [{ scale: 0.8 }] }} /> : glyph ? <Glyph name={glyph} size={16} color={fg} width={2.2} /> : null}
      <Txt v="small" style={{ color: fg }}>{title}</Txt>
    </>
  );
  return (
    <Press onPress={onPress} disabled={disabled || loading} haptic="select" scale={0.95} accessibilityRole="button" style={[{ opacity: disabled ? 0.45 : 1 }, filled && styles.miniGlow, filled && { shadowColor: t.ctaGlow }]}>
      {filled ? (
        <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.mini}>{body}</LinearGradient>
      ) : (
        <View style={[styles.mini, { borderWidth: 1, borderColor: tone ?? t.line2, backgroundColor: t.dark ? t.fill : t.surface }]}>{body}</View>
      )}
    </Press>
  );
}

/** Квадратная кнопка-иконка (выше, ниже, удалить). */
export function IconBtn({ glyph, label, onPress, disabled, tone }: { glyph: GlyphName; label: string; onPress: () => void; disabled?: boolean; tone?: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} haptic={false} scale={0.9} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={[styles.iconBtn, { borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface, opacity: disabled ? 0.35 : 1 }]}>
      <Glyph name={glyph} size={18} color={tone ?? t.ink} width={2.2} />
    </Press>
  );
}

/** Буква итоговой оценки A–E; без оценки — пустая рамка. */
export function LetterBadge({ letter, size = 52, stale }: { letter: Letter | null; size?: number; stale?: boolean }) {
  const { t } = useTheme();
  if (!letter) {
    return (
      <View style={[styles.badge, { width: size, height: size, borderRadius: size * 0.32, borderWidth: 1.5, borderStyle: "dashed", borderColor: t.line2 }]} accessible accessibilityLabel={tr("Ещё не оценено")}>
        <Txt v="title" color="faint" style={{ fontSize: size * 0.36 }}>A–E</Txt>
      </View>
    );
  }
  const c = letterTone(t, letter);
  return (
    <Animated.View key={letter} entering={ZoomIn.springify().damping(13)} style={[styles.badge, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: c.bg, borderWidth: 1, borderColor: c.fg + "55" }]} accessible accessibilityLabel={`${tr("Итог")} ${letter}`}>
      <Txt noTranslate style={{ color: c.fg, fontFamily: FONT.heavy, fontSize: size * 0.5, lineHeight: size * 0.6, letterSpacing: -0.5 }}>{letter}</Txt>
      {stale && <View style={[styles.staleDot, { backgroundColor: t.warn, borderColor: t.surface }]} />}
    </Animated.View>
  );
}

/** Плашка «Название B». */
export function LetterTag({ label, letter }: { label: string; letter: Letter }) {
  const { t } = useTheme();
  const c = letterTone(t, letter);
  return (
    <View style={[styles.tag, { backgroundColor: c.bg }]}>
      {label ? <Txt v="tiny" style={{ color: c.fg }}>{label}</Txt> : null}
      <Txt v="tiny" noTranslate style={{ color: c.fg, fontFamily: FONT.heavy }}>{letter}</Txt>
    </View>
  );
}

/** Выбор-«таблетка»: выбранная — заливка кнопки, остальные — с рамкой. */
export function Choice({ label, on, onPress, noTranslate, style }: { label: string; on: boolean; onPress: () => void; noTranslate?: boolean; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.95} accessibilityRole="button" accessibilityState={{ selected: on }} style={style}>
      {on ? (
        <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.choice}>
          <Txt v="small" color="onCta" noTranslate={noTranslate}>{label}</Txt>
        </LinearGradient>
      ) : (
        <View style={[styles.choice, { borderWidth: 1, borderColor: t.line2, backgroundColor: t.dark ? t.fill : t.surface }]}>
          <Txt v="small" noTranslate={noTranslate}>{label}</Txt>
        </View>
      )}
    </Press>
  );
}

/** Подпись поля и счётчик справа. */
export function FieldHead({ label, right }: { label: string; right?: ReactNode }) {
  return (
    <View style={styles.fieldHead}>
      <Txt v="title" style={{ flex: 1 }}>{label}</Txt>
      {right}
    </View>
  );
}

/** Счётчик «42/50»: за советом — оранжевый, с максимумом в скобках. */
export function Counter({ n, warn, max }: { n: number; warn: number; max: number }) {
  const { t } = useTheme();
  const over = n > warn;
  return <Txt v="tiny" style={{ color: n > max ? t.bad : over ? t.warn : t.faint }}>{over ? `${n}/${warn} (максимум ${max})` : `${n}/${warn}`}</Txt>;
}

type BoxProps = TextInputProps & { multiline?: boolean };
/** Поле ввода: рамка загорается при вводе. Текст ученика — без перевода. */
export const Box = forwardRef<TextInputInstance, BoxProps>(function Box({ multiline, style, onFocus, onBlur, placeholder, ...rest }, ref) {
  const { t } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.box, multiline && styles.boxMulti, { backgroundColor: t.surface, borderColor: focus ? t.accent : t.line2 }]}>
      <TextInput
        ref={ref}
        placeholderTextColor={t.faint}
        selectionColor={t.accent}
        cursorColor={t.accent}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        placeholder={placeholder ? tr(placeholder) : undefined}
        {...rest}
        onFocus={(e) => { setFocus(true); onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); onBlur?.(e); }}
        style={[styles.input, multiline && styles.inputMulti, { color: t.ink }, style]}
      />
    </View>
  );
});

/** Число с кнопками − и +; пусто — «не указано». */
export function Stepper({ value, max, onChange, label }: { value: number | null; max: number; onChange: (v: number | null) => void; label: string }) {
  const { t } = useTheme();
  // Пока ученик печатает — его текст; кнопки и уход из поля показывают само значение.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (value == null ? "" : String(value));
  const step = (d: number) => { setDraft(null); onChange(Math.min(max, Math.max(0, (value ?? 0) + d))); };
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <Txt v="small" color="muted">{label}</Txt>
      <View style={[styles.stepper, { borderColor: t.line2, backgroundColor: t.surface }]}>
        <Press onPress={() => step(-1)} disabled={!value} haptic="select" scale={0.9} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${label}: меньше`} style={[styles.stepBtn, { backgroundColor: t.fill, opacity: value ? 1 : 0.4 }]}>
          <Glyph name="minus" size={18} color={t.ink} width={2.4} />
        </Press>
        <TextInput
          value={text}
          onChangeText={(s) => {
            const digits = s.replace(/\D/g, "").slice(0, 2);
            setDraft(digits);
            onChange(digits === "" ? null : Math.min(max, Number(digits)));
          }}
          onBlur={() => setDraft(null)}
          keyboardType="number-pad"
          placeholder="—"
          placeholderTextColor={t.faint}
          selectionColor={t.accent}
          accessibilityLabel={tr(label)}
          style={[styles.stepInput, { color: t.ink }]}
        />
        <Press onPress={() => step(1)} disabled={value != null && value >= max} haptic="select" scale={0.9} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${label}: больше`} style={[styles.stepBtn, { backgroundColor: t.fill, opacity: value != null && value >= max ? 0.4 : 1 }]}>
          <Glyph name="plus" size={18} color={t.ink} width={2.4} />
        </Press>
      </View>
    </View>
  );
}

/** Мягкое «дыхание» — пока ИИ думает. */
export function Pulse({ children, on }: { children: ReactNode; on: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = on ? withRepeat(withTiming(0.45, { duration: 700 }), -1, true) : withTiming(1, { duration: 200 });
  }, [on, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={a}>{children}</Animated.View>;
}

/** Карточка-пустышка с пунктирной рамкой: «Добавить …». */
export function DashedAdd({ title, onPress }: { title: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="medium" scale={0.97} accessibilityRole="button" style={[styles.dashed, { borderColor: t.line2, backgroundColor: t.dark ? "rgba(255,255,255,0.025)" : "rgba(255,255,255,0.55)" }]}>
      <LinearGradient colors={t.cta} style={styles.dashedIco}><Glyph name="plus" size={18} color={t.onCta} width={2.6} /></LinearGradient>
      <Txt v="title">{title}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  sync: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 30, paddingHorizontal: 12, borderRadius: 999 },
  note: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  noteRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  mini: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 14 },
  miniGlow: { borderRadius: 14, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 10, elevation: 4 },
  iconBtn: { width: 40, height: 40, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: { alignItems: "center", justifyContent: "center" },
  staleDot: { position: "absolute", top: -3, right: -3, width: 14, height: 14, borderRadius: 7, borderWidth: 2.5 },
  tag: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  choice: { minHeight: 40, paddingHorizontal: 14, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  fieldHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  box: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, minHeight: 54, justifyContent: "center" },
  boxMulti: { paddingVertical: 10 },
  input: { fontFamily: FONT.regular, fontSize: 16, paddingVertical: 12 },
  inputMulti: { minHeight: 120, paddingVertical: 4, lineHeight: 23 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1.5, borderRadius: 16, padding: 5 },
  stepBtn: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  stepInput: { flex: 1, textAlign: "center", fontFamily: FONT.heavy, fontSize: 20, paddingVertical: 6 },
  dashed: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, minHeight: 64, borderRadius: 22, borderWidth: 1.5, borderStyle: "dashed" },
  dashedIco: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
