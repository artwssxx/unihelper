import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { StepStatus } from "@/lib/roadmap";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { trackLabel, type Step } from "./roadmapStore";

const APath = Animated.createAnimatedComponent(Path);
const CHECK = 20; // длина галочки в координатах 24×24
const SPARKS = [0, 60, 120, 180, 240, 300];

/**
 * Кружок статуса: пусто → «в работе» (оранжевая точка дышит) → готово (заливка, галочка рисуется,
 * кружок «подпрыгивает», расходится волна и искры). При первом показе — без анимации.
 */
export function StatusDot({ status, onPress, label }: { status: StepStatus; onPress: () => void; label: string }) {
  const { t } = useTheme();
  const done = status === "done", doing = status === "doing", overdue = status === "overdue";
  const fill = useSharedValue(done ? 1 : 0);
  const check = useSharedValue(done ? 1 : 0);
  const pop = useSharedValue(1);
  const burst = useSharedValue(1);
  const breathe = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (done) {
      fill.value = withTiming(1, { duration: 200 });
      check.value = withDelay(110, withTiming(1, { duration: 340, easing: Easing.out(Easing.cubic) }));
      pop.value = withSequence(withTiming(0.78, { duration: 90 }), withSpring(1, { damping: 6, stiffness: 320 }));
      burst.value = 0;
      burst.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) });
    } else {
      fill.value = withTiming(0, { duration: 180 });
      check.value = withTiming(0, { duration: 140 });
      pop.value = withSequence(withTiming(0.88, { duration: 80 }), withSpring(1, { damping: 10, stiffness: 300 }));
    }
  }, [done, doing, fill, check, pop, burst]);
  useEffect(() => {
    breathe.value = doing ? withRepeat(withTiming(0.55, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true) : withTiming(1, { duration: 150 });
  }, [doing, breathe]);

  const circle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value, transform: [{ scale: 0.4 + 0.6 * fill.value }] }));
  const dot = useAnimatedStyle(() => ({ opacity: breathe.value, transform: [{ scale: 0.7 + 0.3 * breathe.value }] }));
  const ring = useAnimatedStyle(() => ({ opacity: (1 - burst.value) * 0.7, transform: [{ scale: 1 + burst.value * 1.2 }] }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK * (1 - check.value) }));
  const border = done ? t.good : doing ? t.acc : overdue ? t.bad : t.line2;

  return (
    <Press onPress={onPress} haptic={false} scale={0.88} style={styles.hit} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: t.good }, ring]} />
      {SPARKS.map((a) => <Spark key={a} angle={a} burst={burst} color={a % 120 ? t.gold : t.good} />)}
      <Animated.View style={[styles.circle, { borderColor: border, backgroundColor: t.surface }, circle]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.fill, { backgroundColor: t.good }, fillStyle]} />
        {doing && <Animated.View style={[styles.doing, { backgroundColor: t.acc }, dot]} />}
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <APath d="M5 12.5l4.5 4.5L19 7.5" stroke="#ffffff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={`${CHECK} ${CHECK}`} animatedProps={checkProps} />
          </Svg>
        </View>
      </Animated.View>
    </Press>
  );
}

function Spark({ angle, burst, color }: { angle: number; burst: { value: number }; color: string }) {
  const rad = (angle * Math.PI) / 180;
  const s = useAnimatedStyle(() => {
    const d = 12 + burst.value * 16;
    return { opacity: burst.value >= 1 ? 0 : 1 - burst.value, transform: [{ translateX: Math.cos(rad) * d }, { translateY: Math.sin(rad) * d }, { scale: 1 - burst.value * 0.6 }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.spark, { backgroundColor: color }, s]} />;
}

/** Шаг плана: кружок статуса на линии времени и карточка с подписями. */
export function StepCard({ step, onCycle, onOpen }: { step: Step; onCycle: () => void; onOpen?: () => void }) {
  const { t } = useTheme();
  const done = step.status === "done";
  const fade = useSharedValue(done ? 0.62 : 1);
  useEffect(() => { fade.value = withTiming(done ? 0.62 : 1, { duration: 260 }); }, [done, fade]);
  const cardStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const next = step.status === "doing" ? "готово" : done ? "не начато" : "в работе";
  return (
    <View style={styles.row}>
      <StatusDot status={step.status} onPress={onCycle} label={`${step.title}: отметить «${next}»`} />
      <Animated.View style={[{ flex: 1 }, cardStyle]}>
        <Press onPress={onCycle} haptic={false} scale={0.985} accessibilityLabel={step.title}>
          <Card style={[styles.card, step.status === "overdue" && { borderColor: t.bad }]}>
            <Txt v="title" style={done ? { color: t.faint, textDecorationLine: "line-through" } : undefined}>{step.title}</Txt>
            <View style={styles.chips}>
              {step.status === "doing" && <Tag text="в работе" fg={t.acc} bg={t.warnBg} />}
              {step.status === "overdue" && <Tag text="просрочено" fg={t.bad} bg={t.badBg} />}
              {done && <Tag text="готово" fg={t.good} bg={t.goodBg} />}
              <Tag text={trackLabel(step.track)} fg={t.muted} bg={t.fill} />
              {step.estimated && <Tag text="срок ориентировочный" fg={t.warn} bg={t.warnBg} />}
              {step.source === "manual" && <Tag text="мой шаг" fg={t.accent} bg={t.infoBg} />}
            </View>
            {step.link && onOpen && !done && (
              <Press onPress={onOpen} haptic="select" style={styles.go} hitSlop={6}>
                <Txt v="small" color="accent">Перейти</Txt>
                <Icon name="chevron" size={15} color={t.accent} width={2.4} />
              </Press>
            )}
          </Card>
        </Press>
      </Animated.View>
    </View>
  );
}

function Tag({ text, fg, bg }: { text: string; fg: string; bg: string }) {
  return <View style={[styles.tag, { backgroundColor: bg }]}><Txt v="tiny" style={{ color: fg }}>{text}</Txt></View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  hit: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: 8 },
  circle: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  fill: { borderRadius: 15 },
  center: { alignItems: "center", justifyContent: "center" },
  doing: { width: 12, height: 12, borderRadius: 6 },
  ring: { position: "absolute", width: 30, height: 30, borderRadius: 15, borderWidth: 2 },
  spark: { position: "absolute", width: 5, height: 5, borderRadius: 3 },
  card: { paddingVertical: 14, paddingHorizontal: 16, gap: 8, borderRadius: 20 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  go: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", minHeight: 32 },
});
