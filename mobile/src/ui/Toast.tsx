import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";

// Короткая плашка внизу экрана для iOS (на Android — системный тост, см. toast() в features/community/format.ts).
// Одна на приложение: ToastHost стоит в корневом layout, showToast() можно звать откуда угодно.
let push: ((text: string) => void) | null = null;

export function showToast(text: string) {
  push?.(text);
}

export function ToastHost() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ id: number; text: string } | null>(null);
  useEffect(() => {
    push = (text) => setMsg({ id: Date.now(), text });
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(id);
  }, [msg]);
  if (!msg) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", alignItems: "center", paddingBottom: ins.bottom + 96 }]}>
      <Animated.View key={msg.id} entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(200)} style={[styles.box, { backgroundColor: t.dark ? "#1c2a5c" : "#0b1433" }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
        <Txt v="small" color="white" noTranslate>{msg.text}</Txt>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { maxWidth: 340, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14 },
});
