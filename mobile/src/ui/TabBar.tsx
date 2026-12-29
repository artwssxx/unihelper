import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { usePathname } from "expo-router";
import { TabTrigger } from "expo-router/ui";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon, type IconName } from "./Icon";
import { LearnSheet } from "./LearnSheet";
import { Txt } from "./Txt";
import { tr, useLang } from "~/i18n";

export const TABS: { name: string; href: "/" | "/programs" | "/events" | "/more"; label: string; icon: IconName; slot: number }[] = [
  { name: "index", href: "/", label: "Главная", icon: "home", slot: 0 },
  { name: "programs", href: "/programs", label: "Вузы", icon: "grad", slot: 1 },
  { name: "events", href: "/events", label: "Ивенты", icon: "calendar", slot: 3 },
  { name: "more", href: "/more", label: "Ещё", icon: "more", slot: 4 },
];

/** Нижняя панель-капсула: 4 вкладки и поднятая центральная кнопка «Учиться» (лист с моками, Юни, уроками).
 *  Подсветка переезжает пружиной, иконка подпрыгивает, телефон коротко вибрирует. */
export function TabBar() {
  const { t } = useTheme();
  useLang(); // подписи для озвучки — на языке приложения
  const ins = useSafeAreaInsets();
  const path = usePathname();
  const cur = TABS.find((x) => (x.href === "/" ? path === "/" : path.startsWith(x.href))) ?? TABS[0];
  const [w, setW] = useState(0);
  const [open, setOpen] = useState(false);
  const x = useSharedValue(0);
  const rot = useSharedValue(0);
  const cell = w / 5;
  useEffect(() => { if (cell) x.value = withSpring(cur.slot * cell, { damping: 18, stiffness: 190, mass: 0.8 }); }, [cur.slot, cell, x]);
  useEffect(() => { rot.value = withSpring(open ? 1 : 0, { damping: 14, stiffness: 200 }); }, [open, rot]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  // Закрыто — книга («учиться»), открыто — крестик («закрыть»): плюс читался как «добавить», шапочка уже у вкладки «Вузы».
  const cap = useAnimatedStyle(() => ({ opacity: 1 - rot.value, transform: [{ scale: 1 - rot.value * 0.4 }, { rotate: `${-rot.value * 30}deg` }] }));
  const cross = useAnimatedStyle(() => ({ opacity: rot.value, transform: [{ rotate: `${45 + (1 - rot.value) * 90}deg` }, { scale: 0.6 + rot.value * 0.4 }] }));
  const fab = useAnimatedStyle(() => ({ transform: [{ scale: 1 + rot.value * 0.04 }] }));
  return (
    <>
      <LearnSheet open={open} onClose={() => setOpen(false)} />
      <View style={[styles.wrap, { paddingBottom: Math.max(ins.bottom, 10) }]} pointerEvents="box-none">
        <View style={[styles.bar, { backgroundColor: t.tabBar, borderColor: t.line2 }]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width - 12)}>
          {cell > 0 && (
            <Animated.View style={[styles.pill, { width: cell, backgroundColor: t.dark ? "rgba(114,144,255,0.18)" : "rgba(47,98,232,0.1)" }, pill]}>
              <View style={[styles.dot, { backgroundColor: t.dark ? t.accent : t.blue }]} />
            </Animated.View>
          )}
          {TABS.slice(0, 2).map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} asChild>
              <Item tab={tab} on={tab.name === cur.name} />
            </TabTrigger>
          ))}
          <View style={styles.item}><Txt v="tiny" style={{ color: open ? t.ink : t.faint, marginTop: 30 }}>Учиться</Txt></View>
          {TABS.slice(2).map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} asChild>
              <Item tab={tab} on={tab.name === cur.name} />
            </TabTrigger>
          ))}
        </View>
        <Animated.View style={[styles.fabWrap, { borderColor: t.bg, shadowColor: t.ctaGlow }, fab]} pointerEvents="box-none">
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setOpen((o) => !o); }}
            accessibilityRole="button"
            accessibilityLabel={tr(open ? "Закрыть" : "Учиться: моки, Юни, уроки")}
            style={{ borderRadius: 32 }}
          >
            <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={styles.fab}>
              <View style={styles.fabShine} />
              <Animated.View style={cap}><Icon name="book" size={28} color={t.onCta} width={2.4} /></Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, styles.center, cross]}><Icon name="plus" size={28} color={t.onCta} width={2.6} /></Animated.View>
            </LinearGradient>
          </Pressable>
        </Animated.View>
      </View>
    </>
  );
}

function Item({ tab, on, ...rest }: { tab: (typeof TABS)[number]; on: boolean; onPress?: () => void }) {
  const { t } = useTheme();
  const s = useSharedValue(1);
  useEffect(() => { if (on) s.value = withSequence(withTiming(1.2, { duration: 120 }), withSpring(1, { damping: 9, stiffness: 260 })); }, [on, s]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const color = on ? (t.dark ? t.ink : t.blue) : t.faint;
  return (
    <Pressable
      {...rest}
      onPress={() => { if (!on) Haptics.selectionAsync().catch(() => {}); rest.onPress?.(); }}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={tr(tab.label)}
    >
      <Animated.View style={a}><Icon name={tab.icon} size={22} color={color} width={on ? 2.2 : 1.9} /></Animated.View>
      <Txt v="tiny" style={{ color, marginTop: 3 }}>{tab.label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bar: { flexDirection: "row", borderRadius: 26, borderWidth: 1, padding: 6, shadowColor: "#050a24", shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  pill: { position: "absolute", left: 6, top: 6, bottom: 6, borderRadius: 20, alignItems: "center", justifyContent: "flex-end", paddingBottom: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 8, minHeight: 56 },
  fabWrap: { position: "absolute", alignSelf: "center", top: -24, borderRadius: 40, borderWidth: 5, shadowOpacity: 1, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 14 },
  fab: { width: 62, height: 62, borderRadius: 31, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  fabShine: { position: "absolute", left: 10, right: 10, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.45)" },
});
