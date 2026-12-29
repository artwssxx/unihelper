import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions,
  type StyleProp, type TextInputProps, type ViewStyle,
} from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";

// Общие детали экранов карточек и повторения ошибок.

/** Маршруты новых экранов: пока типы маршрутов не пересобраны, адрес приводится к Href вручную. */
export const href = (pathname: string, params?: Record<string, string>) => ({ pathname, params }) as unknown as Href;
export const goBack = (fallback = "/") => (router.canGoBack() ? router.back() : router.replace(href(fallback)));
export const openDeck = (id: string, start = false) => router.push(href("/flashcards/[deck]", start ? { deck: id, start: "1" } : { deck: id }));

/** Время по Ташкенту «14:05» (день карточек тоже считается по Ташкенту). */
export function hhmm(iso: string): string {
  const d = new Date(Date.parse(iso) + 5 * 3_600_000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

export const alpha = (hex: string, a: number) => {
  if (!hex.startsWith("#") || hex.length !== 7) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Круглая кнопка шапки. */
export function RoundBtn({ glyph, onPress, label, tone = "plain", style }: { glyph: GlyphName; onPress: () => void; label: string; tone?: "plain" | "accent"; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityLabel={tr(label)}
      hitSlop={6}
      style={[styles.round, { backgroundColor: tone === "accent" ? t.infoBg : t.surface, borderColor: tone === "accent" ? t.accent : t.line }, style]}
    >
      <Glyph name={glyph} size={20} color={tone === "accent" ? t.accent : t.ink} />
    </Press>
  );
}

/** Полоса прогресса: заполняется плавно. */
export function Bar({ share, color, track, h = 6 }: { share: number; color?: string; track?: string; h?: number }) {
  const { t } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.set(withTiming(Math.max(0, Math.min(1, share || 0)), { duration: 520, easing: Easing.out(Easing.cubic) })); }, [share, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.get() * 100}%` }));
  return (
    <View style={{ height: h, borderRadius: h, backgroundColor: track ?? t.line, overflow: "hidden" }}>
      <Animated.View style={[{ height: h, borderRadius: h, backgroundColor: color ?? t.blue }, a]} />
    </View>
  );
}

/** Маленькая плашка. */
export function Pill({ text, tone = "plain", noTranslate }: { text: string; tone?: "plain" | "accent" | "good" | "warn" | "bad" | "orange"; noTranslate?: boolean }) {
  const { t } = useTheme();
  const bg = tone === "accent" ? t.infoBg : tone === "good" ? t.goodBg : tone === "warn" ? t.warnBg : tone === "bad" ? t.badBg : tone === "orange" ? alpha(t.acc, 0.16) : t.fill;
  const fg = tone === "accent" ? t.accent : tone === "good" ? t.good : tone === "warn" ? t.warn : tone === "bad" ? t.bad : tone === "orange" ? t.acc : t.muted;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Txt v="tiny" style={{ color: fg }} noTranslate={noTranslate}>{text}</Txt>
    </View>
  );
}

/** Поле ввода в стиле приложения. placeholder переводится. */
export function Field({ style, multiline, placeholder, ...rest }: TextInputProps) {
  const { t } = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.faint}
      placeholder={placeholder ? tr(placeholder) : undefined}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      {...rest}
      style={[styles.field, { backgroundColor: t.fill, borderColor: t.line2, color: t.ink }, multiline && { minHeight: 140, paddingTop: 12 }, style]}
    />
  );
}

/** Выбор из нескольких «таблеток» (вид вопросов, число карточек). */
export function ChipRow<T extends string | number>({ items, value, onChange, inset = 18 }: { items: { key: T; label: string; glyph?: GlyphName }[]; value: T; onChange: (k: T) => void; inset?: number }) {
  const { t } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: inset }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press
            key={String(it.key)}
            onPress={() => onChange(it.key)}
            haptic="select"
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.chip, { backgroundColor: on ? t.infoBg : t.surface, borderColor: on ? t.accent : t.line }]}
          >
            {it.glyph ? <Glyph name={it.glyph} size={16} color={on ? t.accent : t.faint} /> : null}
            <Txt v="small" style={{ color: on ? t.ink : t.muted }}>{it.label}</Txt>
          </Press>
        );
      })}
    </ScrollView>
  );
}

/** Лист снизу: выезжает пружиной поверх затемнения, закрывается крестиком, тапом по фону и «Назад». */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(open);
  // Открыли — сразу на экран (состояние по свойству во время отрисовки), уезжает — после анимации.
  if (open && !shown) setShown(true);
  const y = useSharedValue(height);
  const dim = useSharedValue(0);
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
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.bottom} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { backgroundColor: t.bg, borderColor: t.line2, maxHeight: height - ins.top - 24 }, sheet]}>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          <View style={styles.head}>
            <Txt v="h3" style={{ flex: 1 }}>{title}</Txt>
            <Press onPress={onClose} haptic="select" style={[styles.close, { backgroundColor: t.fill }]} accessibilityLabel={tr("Закрыть")}>
              <Glyph name="close" size={18} color={t.muted} />
            </Press>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            <View style={{ paddingHorizontal: 20, paddingBottom: ins.bottom + 24, gap: 14 }}>{children}</View>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Подпись над полем. */
export function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt v="small" color="muted">{text}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  field: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 50, fontFamily: FONT.semi, fontSize: 15.5 },
  chip: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, minHeight: 40 },
  dim: { backgroundColor: "rgba(5,9,28,0.62)" },
  bottom: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, overflow: "hidden", flexShrink: 1 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginTop: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
