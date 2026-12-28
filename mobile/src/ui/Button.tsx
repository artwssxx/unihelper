import { LinearGradient } from "expo-linear-gradient";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "./Press";
import { Txt } from "./Txt";
import type { ReactNode } from "react";

type Props = { title: string; onPress?: () => void; kind?: "primary" | "ghost"; icon?: ReactNode; loading?: boolean; style?: StyleProp<ViewStyle>; disabled?: boolean };

/** Главная кнопка: ночью — кобальт со свечением, днём — оранжевая; вторичная — прозрачная с рамкой. */
export function Button({ title, onPress, kind = "primary", icon, loading, style, disabled }: Props) {
  const { t } = useTheme();
  if (kind === "ghost")
    return (
      <Press onPress={onPress} disabled={disabled} style={[styles.base, { borderWidth: 1, borderColor: t.line2, backgroundColor: t.fill }, style]}>
        {icon}
        <Txt v="title">{title}</Txt>
      </Press>
    );
  return (
    <Press onPress={onPress} disabled={disabled || loading} haptic="medium" style={[styles.glowWrap, { shadowColor: t.ctaGlow }, style]}>
      <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.base, disabled && { opacity: 0.5 }]}>
        <View style={styles.shine} />
        {loading ? <ActivityIndicator color={t.onCta} /> : icon}
        <Txt v="title" color="onCta">{title}</Txt>
      </LinearGradient>
    </Press>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 54, borderRadius: 16, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, overflow: "hidden" },
  glowWrap: { borderRadius: 16, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 1, shadowRadius: 18, elevation: 8 },
  shine: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.35)" },
});
