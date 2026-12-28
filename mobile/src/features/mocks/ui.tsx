import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";
import type { Tone } from "./catalog";

/** Круглая кнопка в шапке (назад, закрыть). */
export function RoundButton({ glyph, onPress, label, style }: { glyph: GlyphName | "back"; onPress: () => void; label: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityLabel={label} style={[styles.round, { backgroundColor: t.surface, borderColor: t.line }, style]}>
      {glyph === "back" ? <Icon name="back" size={22} color={t.ink} /> : <Glyph name={glyph} size={20} color={t.ink} />}
    </Press>
  );
}

export const goBack = (fallback: "/mocks" | "/" = "/") => (router.canGoBack() ? router.back() : router.replace(fallback));

/** Значок предмета: эмалевый квадрат с глифом. */
export function GlyphBadge({ glyph, tone, size = 44 }: { glyph: GlyphName; tone: Tone; size?: number }) {
  const { t } = useTheme();
  return (
    <LinearGradient colors={tone === "blue" ? t.cardBlue : t.cardOrange} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[styles.badge, { width: size, height: size, borderRadius: size * 0.32 }]}>
      <View style={styles.badgeRim} />
      <Glyph name={glyph} size={size * 0.5} color="#ffffff" width={2.1} />
    </LinearGradient>
  );
}

/** Маленькая плашка-факт: «2 модуля», «44 вопроса». */
export function Fact({ text, tone = "plain" }: { text: string; tone?: "plain" | "accent" | "good" | "warn" }) {
  const { t } = useTheme();
  const bg = tone === "accent" ? t.infoBg : tone === "good" ? t.goodBg : tone === "warn" ? t.warnBg : t.fill;
  const fg = tone === "accent" ? t.accent : tone === "good" ? t.good : tone === "warn" ? t.warn : t.muted;
  return (
    <View style={[styles.fact, { backgroundColor: bg }]}>
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}

/** Заголовок блока с действием справа. */
export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.head}>
      <Txt v="h3">{title}</Txt>
      {action && onAction ? (
        <Press onPress={onAction} haptic="select" style={{ paddingVertical: 6, paddingLeft: 8 }}>
          <Txt v="small" color="accent">{action}</Txt>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  badgeRim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.3)" },
  fact: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
