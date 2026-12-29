import { useNetworkState } from "expo-network";
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refresh } from "~/lib/data";
import { refreshCoins } from "~/lib/coins";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "./Txt";

/** Нет сети — плашка сверху: показываем сохранённое на телефоне. Сеть вернулась — данные обновляются сами. */
export function OfflineBanner() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const net = useNetworkState();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  const y = useSharedValue(-120);
  const was = useRef(false);
  useEffect(() => {
    y.value = offline ? withSpring(0, { damping: 18, stiffness: 180 }) : withTiming(-120, { duration: 250 });
    if (was.current && !offline) { refresh(); refreshCoins(); }
    was.current = offline;
  }, [offline, y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { top: ins.top + 6 }, a]}>
      <View style={[styles.pill, { backgroundColor: t.ink }]}>
        <View style={[styles.dot, { backgroundColor: t.warn }]} />
        <Txt v="small" style={{ color: t.bg }}>Нет интернета — показываем сохранённое</Txt>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 50 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 10, elevation: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
