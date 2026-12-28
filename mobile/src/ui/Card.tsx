import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { ReactNode } from "react";
import { useTheme } from "~/theme/ThemeProvider";

/** Карточка: обычная (плотная, без «стекла») или эмаль — тёмно-синяя, как карточки главной сайта. */
export function Card({ children, style, enamel }: { children: ReactNode; style?: StyleProp<ViewStyle>; enamel?: "navy" | "blue" | "orange" }) {
  const { t } = useTheme();
  if (enamel) {
    const colors = enamel === "navy" ? t.navy : enamel === "blue" ? t.cardBlue : t.cardOrange;
    return (
      <View style={[styles.shadow, style]}>
        <LinearGradient colors={colors} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.enamel}>
          <LinearGradient colors={["rgba(238,127,79,0.28)", "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.4, y: 0.6 }} style={StyleSheet.absoluteFill} />
          <View style={styles.rim} />
          {children}
        </LinearGradient>
      </View>
    );
  }
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 18 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  shadow: { borderRadius: 26, shadowColor: "#0a1238", shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  enamel: { borderRadius: 26, padding: 20, overflow: "hidden" },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.18)" },
});
