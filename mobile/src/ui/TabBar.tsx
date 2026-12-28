import * as Haptics from "expo-haptics";
import { usePathname } from "expo-router";
import { TabTrigger } from "expo-router/ui";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon, type IconName } from "./Icon";
import { Txt } from "./Txt";

export const TABS: { name: string; href: "/" | "/programs" | "/events" | "/yuni" | "/profile"; label: string; icon: IconName }[] = [
  { name: "index", href: "/", label: "Главная", icon: "home" },
  { name: "programs", href: "/programs", label: "Вузы", icon: "list" },
  { name: "yuni", href: "/yuni", label: "Юни", icon: "spark" },
  { name: "events", href: "/events", label: "Ивенты", icon: "calendar" },
  { name: "profile", href: "/profile", label: "Профиль", icon: "user" },
];

/** Нижняя панель: светящаяся «таблетка» переезжает пружиной под активную вкладку, иконка подпрыгивает, телефон коротко вибрирует. */
export function TabBar() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const path = usePathname();
  const active = Math.max(0, TABS.findIndex((x) => (x.href === "/" ? path === "/" : path.startsWith(x.href))));
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const cell = w / TABS.length;
  useEffect(() => { if (cell) x.value = withSpring(active * cell, { damping: 18, stiffness: 190, mass: 0.8 }); }, [active, cell, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(ins.bottom, 10) }]} pointerEvents="box-none">
      <View style={[styles.bar, { backgroundColor: t.tabBar, borderColor: t.line }]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width - 12)}>
        {cell > 0 && (
          <Animated.View style={[styles.pill, { width: cell, backgroundColor: t.dark ? "rgba(114,144,255,0.18)" : "rgba(47,98,232,0.1)" }, pill]}>
            <View style={[styles.dot, { backgroundColor: t.dark ? t.accent : t.blue }]} />
          </Animated.View>
        )}
        {TABS.map((tab, i) => (
          <TabTrigger key={tab.name} name={tab.name} asChild>
            <Item tab={tab} on={i === active} />
          </TabTrigger>
        ))}
      </View>
    </View>
  );
}

function Item({ tab, on, ...rest }: { tab: (typeof TABS)[number]; on: boolean; onPress?: () => void }) {
  const { t } = useTheme();
  const s = useSharedValue(1);
  useEffect(() => { if (on) s.value = withSequence(withTiming(1.18, { duration: 120 }), withSpring(1, { damping: 9, stiffness: 260 })); }, [on, s]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const color = on ? (t.dark ? t.ink : t.blue) : t.faint;
  return (
    <Pressable
      {...rest}
      onPress={() => { if (!on) Haptics.selectionAsync().catch(() => {}); rest.onPress?.(); }}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={tab.label}
    >
      <Animated.View style={a}><Icon name={tab.icon} size={22} color={color} width={on ? 2.2 : 1.9} /></Animated.View>
      <Txt v="tiny" style={{ color, marginTop: 3 }}>{tab.label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bar: { flexDirection: "row", borderRadius: 24, borderWidth: 1, padding: 6, shadowColor: "#050a24", shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  pill: { position: "absolute", left: 6, top: 6, bottom: 6, borderRadius: 18, alignItems: "center", justifyContent: "flex-end", paddingBottom: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 8, minHeight: 54 },
});
