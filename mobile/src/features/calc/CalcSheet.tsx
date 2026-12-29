import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Keyboard, KeyboardAvoidingView, StyleSheet, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture, type PanGestureActiveEvent, type PanGestureConfig } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Calculator } from "./Calculator";
import { Glyph } from "./glyphs";

// Калькулятор листом снизу (~70% экрана) — в моке SAT Math и в уроках, не уходя с вопроса: верх экрана с вопросом
// остаётся видимым и живым. «Развернуть» — почти на весь экран, потянуть за шапку вниз или «Назад» — закрыть.
// Строки общие с полноэкранным калькулятором. Рисовать последним ребёнком корневого View экрана (поверх всего).

export function CalcSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(open);
  const [tall, setTall] = useState(false);
  const [avail, setAvail] = useState(height);
  const p = useSharedValue(0);
  const drag = useSharedValue(0);

  const close = useCallback(() => { Keyboard.dismiss(); onClose(); }, [onClose]);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; }, [close]);
  const fire = useCallback(() => closeRef.current(), []);

  useEffect(() => {
    if (open) {
      setMounted(true); // eslint-disable-line react-hooks/set-state-in-effect -- лист должен смонтироваться до анимации появления
      drag.set(0);
      p.set(withSpring(1, { damping: 22, stiffness: 210, mass: 0.9 }));
      return;
    }
    p.set(withTiming(0, { duration: 220, easing: Easing.in(Easing.quad) }));
    const id = setTimeout(() => setMounted(false), 240);
    return () => clearTimeout(id);
  }, [open, p, drag]);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { fire(); return true; });
    return () => sub.remove();
  }, [open, fire]);

  // Потянуть за шапку вниз — закрыть (порог — 110 px или быстрый взмах).
  const cfg = useMemo<PanGestureConfig>(() => ({
    activeOffsetY: [-8, 8],
    onUpdate: (e: PanGestureActiveEvent) => {
      "worklet";
      drag.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.translationY > 110 || e.velocityY > 900) scheduleOnRN(fire);
      else drag.set(withSpring(0, { damping: 20, stiffness: 240 }));
    },
  }), [drag, fire]);
  const pan = usePanGesture(cfg);

  const sheetH = Math.max(260, Math.min(height * (tall ? 0.94 : 0.7), avail - ins.top - 8));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - Math.min(1, p.get())) * sheetH + drag.get() }] }));

  if (!mounted) return null;
  const head = (
    <GestureDetector gesture={pan}>
      <View style={styles.head} collapsable={false}>
        <View style={[styles.grip, { backgroundColor: t.line2 }]} />
        <View style={styles.headRow}>
          <View style={[styles.badge, { backgroundColor: t.infoBg }]}><Glyph name="calc" size={18} color={t.accent} /></View>
          <Txt v="h3" style={{ flex: 1 }}>Калькулятор</Txt>
          <Press onPress={() => setTall(!tall)} haptic="select" accessibilityLabel={tall ? "Свернуть" : "Развернуть"} style={[styles.round, { backgroundColor: t.fill }]}>
            <Glyph name={tall ? "collapse" : "expand"} size={17} color={t.ink} />
          </Press>
          <Press onPress={close} haptic="select" accessibilityLabel="Закрыть калькулятор" style={[styles.round, { backgroundColor: t.fill }]}>
            <Glyph name="close" size={18} color={t.ink} />
          </Press>
        </View>
      </View>
    </GestureDetector>
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={[StyleSheet.absoluteFill, { zIndex: 70, elevation: 30 }]} pointerEvents="box-none">
      <View style={styles.fill} pointerEvents="box-none" onLayout={(e) => setAvail(e.nativeEvent.layout.height)}>
        <Animated.View
          style={[styles.panel, { height: sheetH, backgroundColor: t.bg, borderColor: t.line2 }, panel]}
          accessibilityLabel="Калькулятор"
          pointerEvents={open ? "auto" : "none"}
        >
          <Calculator mode="sheet" head={head} avail={sheetH} />
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  panel: { borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, overflow: "hidden", shadowColor: "#050a24", shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: -6 }, elevation: 24 },
  head: { paddingTop: 8, paddingBottom: 8 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 8 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 },
  badge: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
