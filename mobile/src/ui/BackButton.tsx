import { router, type Href } from "expo-router";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "./Icon";
import { Press } from "./Press";

/** Назад: на прошлый экран, а если его нет (открыли по ссылке или из уведомления) — на fallback. */
export const goBackOr = (fallback: Href = "/") => (router.canGoBack() ? router.back() : router.replace(fallback));

/** Круглая кнопка «Назад» — одна на всё приложение (44×44, как кнопки в шапке моков и комьюнити).
 *  Раньше на части экранов была мелкая текстовая ссылка «‹ Назад» — в неё трудно попасть пальцем. */
export function BackButton({ onPress, fallback = "/", label = "Назад", style }: { onPress?: () => void; fallback?: Href; label?: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress ?? (() => goBackOr(fallback))}
      haptic="select"
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={[styles.round, { backgroundColor: t.surface, borderColor: t.line }, style]}
    >
      <Icon name="back" size={22} color={t.ink} />
    </Press>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
