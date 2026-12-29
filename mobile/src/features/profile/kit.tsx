import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph, type PGlyph } from "./glyphs";

// Детали профиля, входа в eMaktab/EMIS и кабинета родителя: экран с небом и клавиатурой, шапка «Назад»,
// карточки-разделы, галочки, пояснения — всё крупное (от 44 пунктов), с пружинкой и вибрацией (Press).

export const back = (fallback: Href = "/") => (router.canGoBack() ? router.back() : router.replace(fallback));

/** Экран раздела: небо, прокрутка, клавиатура не закрывает поля, обновление свайпом (по желанию). */
export function Page({ children, onRefresh, refreshing = false, bottom = 48 }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean; bottom?: number }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + bottom, paddingHorizontal: 18, gap: 16 }}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} /> : undefined}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Шапка экрана: «Назад» и что-то справа. */
export function TopBar({ right, onBack, label = "Назад" }: { right?: ReactNode; onBack?: () => void; label?: string }) {
  const { t } = useTheme();
  return (
    <View style={styles.top}>
      <Press onPress={onBack ?? (() => back())} haptic="select" style={styles.back} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
        <Glyph name="back" size={20} color={t.accent} />
        <Txt v="small" color="accent">{label}</Txt>
      </Press>
      {right}
    </View>
  );
}

/** Заголовок экрана с акцентным словом (Instrument Serif). */
export function Title({ eyebrow, a, em, b, lead }: { eyebrow?: string; a: string; em?: string; b?: string; lead?: string }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
      {eyebrow ? <Txt v="eyebrow">{eyebrow}</Txt> : null}
      <Txt v="h1" accessibilityRole="header">
        {a}
        {em ? <Txt v="h1" serif style={{ color: t.acc }}>{em}</Txt> : null}
        {b ?? ""}
      </Txt>
      {lead ? <Txt v="small" color="muted">{lead}</Txt> : null}
    </Animated.View>
  );
}

/** Каскадное появление блоков. */
export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Animated.View entering={FadeInDown.delay(60 + i * 60).duration(460).easing(Easing.out(Easing.cubic))} style={style}>{children}</Animated.View>;
}

/** Иконка в цветной плашке. */
export function IconBox({ name, tone = "info", size = 40 }: { name: PGlyph; tone?: "info" | "warn" | "good" | "bad"; size?: number }) {
  const { t } = useTheme();
  const bg = tone === "warn" ? t.warnBg : tone === "good" ? t.goodBg : tone === "bad" ? t.badBg : t.infoBg;
  const fg = tone === "warn" ? t.acc : tone === "good" ? t.good : tone === "bad" ? t.bad : t.accent;
  return <View style={[styles.iconBox, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg }]}><Glyph name={name} size={size * 0.5} color={fg} /></View>;
}

/** Карточка-раздел: иконка, заголовок, пояснение, справа — кнопка. */
export function Section({ icon, tone, title, sub, right, children, style }: { icon: PGlyph; tone?: "info" | "warn" | "good" | "bad"; title: string; sub?: string; right?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Card style={[{ gap: 14 }, style]}>
      <View style={styles.head}>
        <IconBox name={icon} tone={tone} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h3" accessibilityRole="header">{title}</Txt>
          {sub ? <Txt v="small" color="muted">{sub}</Txt> : null}
        </View>
        {right}
      </View>
      {children}
    </Card>
  );
}

/** Галочка с подписью и пояснением (согласие, настройка). */
export function Check({ on, onChange, title, sub, disabled, light }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string; disabled?: boolean; light?: boolean }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={() => onChange(!on)}
      disabled={disabled}
      haptic="select"
      scale={0.98}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      style={[styles.check, disabled && { opacity: 0.5 }]}
    >
      <View style={[styles.box, { borderColor: on ? "transparent" : light ? "rgba(255,255,255,0.5)" : t.line2 }]}>
        {on && (
          <Animated.View entering={ZoomIn.springify().damping(14)} style={StyleSheet.absoluteFill}>
            <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, styles.boxFill]}><Glyph name="check" size={16} color={t.onCta} width={2.6} /></LinearGradient>
          </Animated.View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="title" style={[{ fontSize: 15 }, light && { color: "#fff" }]}>{title}</Txt>
        {sub ? <Txt v="small" style={light ? { color: "rgba(255,255,255,0.72)" } : undefined} color={light ? undefined : "muted"}>{sub}</Txt> : null}
      </View>
    </Press>
  );
}

/** Пояснение или итог: зелёное (готово), жёлтое (замечание), красное (ошибка), синее (подсказка). */
export function Notice({ tone = "info", icon, title, text, children }: { tone?: "info" | "warn" | "good" | "bad"; icon?: PGlyph; title?: string; text?: string; children?: ReactNode }) {
  const { t } = useTheme();
  const bg = tone === "warn" ? t.warnBg : tone === "good" ? t.goodBg : tone === "bad" ? t.badBg : t.infoBg;
  const fg = tone === "warn" ? t.warn : tone === "good" ? t.good : tone === "bad" ? t.bad : t.accent;
  const g: PGlyph = icon ?? (tone === "good" ? "checkCircle" : tone === "bad" || tone === "warn" ? "warn" : "info");
  return (
    <Animated.View entering={FadeIn.duration(200)} style={[styles.notice, { backgroundColor: bg }]} accessibilityLiveRegion="polite">
      <Glyph name={g} size={18} color={fg} />
      <View style={{ flex: 1, gap: 3 }}>
        {title ? <Txt v="title" style={{ fontSize: 15, color: tone === "info" ? t.ink : fg }}>{title}</Txt> : null}
        {text ? <Txt v="small" color={title ? "muted" : undefined} style={title ? undefined : { color: tone === "info" ? t.ink : fg }}>{text}</Txt> : null}
        {children}
      </View>
    </Animated.View>
  );
}

/** Строка-действие в списке (настройки, выход, отключение). */
export function ActionRow({ glyph, title, sub, onPress, danger, last, right, busy }: { glyph: PGlyph; title: string; sub?: string; onPress: () => void; danger?: boolean; last?: boolean; right?: ReactNode; busy?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} disabled={busy} haptic="select" scale={0.98} accessibilityRole="button" accessibilityLabel={sub ? `${title}. ${sub}` : title} style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <View style={[styles.rowIcon, { backgroundColor: danger ? t.badBg : t.infoBg }]}><Glyph name={glyph} size={19} color={danger ? t.bad : t.accent} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt v="title" style={danger ? { color: t.bad } : undefined}>{title}</Txt>
        {sub ? <Txt v="tiny" color="faint">{sub}</Txt> : null}
      </View>
      {busy ? <ActivityIndicator color={t.accent} /> : right ?? <Glyph name="chevron" size={18} color={t.faint} />}
    </Press>
  );
}

/** Небольшая кнопка-«таблетка» (вторичное действие). */
export function Small({ title, onPress, glyph, tone = "plain", disabled, busy, a11y }: { title: string; onPress: () => void; glyph?: PGlyph; tone?: "plain" | "accent" | "danger" | "light"; disabled?: boolean; busy?: boolean; a11y?: string }) {
  const { t } = useTheme();
  const fg = tone === "accent" ? t.accent : tone === "danger" ? t.bad : tone === "light" ? "#fff" : t.ink;
  const bg = tone === "light" ? "rgba(255,255,255,0.12)" : tone === "danger" ? t.badBg : t.fill;
  const border = tone === "light" ? "rgba(255,255,255,0.2)" : tone === "danger" ? "transparent" : t.line2;
  return (
    <Press onPress={onPress} disabled={disabled || busy} haptic="select" scale={0.95} accessibilityRole="button" accessibilityLabel={a11y ?? title} accessibilityState={{ disabled: disabled || busy, busy }} style={[styles.small, { backgroundColor: bg, borderColor: border }, (disabled || busy) && { opacity: 0.55 }]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : glyph ? <Glyph name={glyph} size={16} color={fg} /> : null}
      <Txt v="small" style={{ color: fg }}>{title}</Txt>
    </Press>
  );
}

/** Плитка с числом. */
export function Stat({ label, value, hint, tone, hintRaw }: { label: string; value: string; hint?: string; tone?: "good" | "warn"; hintRaw?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: tone === "warn" ? t.warnBg : tone === "good" ? t.goodBg : t.fill, borderColor: t.line }]}>
      <Txt v="tiny" color="faint" numberOfLines={1}>{label}</Txt>
      <Txt v="h3" numberOfLines={1} adjustsFontSizeToFit>{value}</Txt>
      {hint ? <Txt v="tiny" color="muted" numberOfLines={2} noTranslate={hintRaw}>{hint}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 10, paddingRight: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: { alignItems: "center", justifyContent: "center" },
  check: { flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 44, paddingVertical: 4 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, marginTop: 1, overflow: "hidden" },
  boxFill: { borderRadius: 8, alignItems: "center", justifyContent: "center" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 6 },
  rowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  small: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  stat: { flex: 1, minWidth: 0, borderRadius: 16, borderWidth: 1, padding: 12, gap: 2 },
});
