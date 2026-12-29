import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "./Press";
import { Txt } from "./Txt";

/** Переключатель: подсветка переезжает пружиной. */
export function Segmented<T extends string>({ items, value, onChange, noTranslate }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void; noTranslate?: boolean }) {
  const { t } = useTheme();
  const [w, setW] = useState(0);
  const cell = w / items.length;
  const x = useSharedValue(0);
  const i = Math.max(0, items.findIndex((it) => it.key === value));
  useEffect(() => { x.value = withSpring(i * cell, { damping: 18, stiffness: 220 }); }, [i, cell, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={[styles.wrap, { backgroundColor: t.fill, borderColor: t.line }]} onLayout={(e) => setW(e.nativeEvent.layout.width - 8)}>
      {cell > 0 && <Animated.View style={[styles.thumb, { width: cell, backgroundColor: t.dark ? t.surface2 : "#ffffff" }, a]} />}
      {items.map((it) => (
        <Press key={it.key} onPress={() => onChange(it.key)} haptic="select" scale={0.97} style={styles.item}>
          <Txt v="small" color={it.key === value ? "ink" : "faint"} noTranslate={noTranslate}>{it.label}</Txt>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", borderRadius: 16, borderWidth: 1, padding: 4 },
  thumb: { position: "absolute", left: 4, top: 4, bottom: 4, borderRadius: 12, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  item: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center" },
});
