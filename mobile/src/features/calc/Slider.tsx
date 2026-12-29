import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture, type PanGestureActiveEvent, type PanGestureConfig, type TapGestureConfig } from "react-native-gesture-handler";
import { useTheme } from "~/theme/ThemeProvider";

// Ползунок параметра (a = 2): перетаскивание и нажатие в любое место дорожки. Значение кратно шагу, как у сайта.
// Горизонтальное движение — ползунок, вертикальное — прокрутка списка строк.

const PAD = 12;

export function Slider({ value, min, max, color, onChange, label }: { value: number; min: number; max: number; color: string; onChange: (v: number) => void; label: string }) {
  const { t } = useTheme();
  const [width, setWidth] = useState(0);
  const span = max - min || 1;
  const share = Math.min(1, Math.max(0, (value - min) / span));
  const track = Math.max(1, width - PAD * 2);

  const at = useRef((x: number) => { void x; });
  useEffect(() => {
    at.current = (x: number) => {
      const k = Math.min(1, Math.max(0, (x - PAD) / track));
      onChange(min + k * span);
    };
  });

  const panCfg = useMemo<PanGestureConfig>(() => ({
    runOnJS: true,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onActivate: (e) => at.current(e.x),
    onUpdate: (e: PanGestureActiveEvent) => at.current(e.x),
  }), []);
  const tapCfg = useMemo<TapGestureConfig>(() => ({ runOnJS: true, onActivate: (e) => at.current(e.x) }), []);
  const pan = usePanGesture(panCfg);
  const tap = useTapGesture(tapCfg);
  const gesture = useCompetingGestures(pan, tap);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.wrap}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => onChange(value + (e.nativeEvent.actionName === "increment" ? 1 : -1) * span / 20)}
      >
        <View style={[styles.track, { backgroundColor: t.line2, left: PAD, right: PAD }]} />
        <View style={[styles.track, { backgroundColor: color, left: PAD, width: share * track }]} />
        {width > 0 ? <View style={[styles.thumb, { left: PAD + share * track - 11, backgroundColor: color, borderColor: t.dark ? t.surface : "#ffffff" }]} /> : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 40, justifyContent: "center", flex: 1 },
  track: { position: "absolute", height: 4, borderRadius: 2, top: 18 },
  thumb: { position: "absolute", top: 9, width: 22, height: 22, borderRadius: 11, borderWidth: 3, elevation: 3, shadowColor: "#0a1238", shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
});
