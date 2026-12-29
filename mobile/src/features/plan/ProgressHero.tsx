import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Floating } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import type { Step } from "./roadmapStore";
import { monthLabel } from "~/i18n/dates";
import { tr, trf } from "~/i18n";

/** Сводка плана: «готово X из Y» набирается, полоска заполняется (готово — зелёным, в работе — оранжевым). */
export function ProgressHero({ steps }: { steps: Step[] }) {
  const { t } = useTheme();
  const total = steps.length;
  const done = steps.filter((s) => s.status === "done").length;
  const doing = steps.filter((s) => s.status === "doing").length;
  const overdue = steps.filter((s) => s.status === "overdue").length;
  const next = steps.find((s) => s.status !== "done");

  const d = useSharedValue(0), w = useSharedValue(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    d.value = withDelay(250, withTiming(total ? done / total : 0, { duration: 1000, easing: Easing.out(Easing.cubic) }));
    w.value = withDelay(250, withTiming(total ? (done + doing) / total : 0, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [done, doing, total, d, w]);
  useAnimatedReaction(() => Math.round(d.value * total), (n, prev) => { if (n !== prev) runOnJS(setShown)(n); });
  const doneBar = useAnimatedStyle(() => ({ width: `${d.value * 100}%` }));
  const workBar = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));

  const all = total > 0 && done === total;
  return (
    <Card enamel="navy" style={{ gap: 16 }}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="tiny" style={{ color: t.gold, letterSpacing: 1.4 }}>ГОТОВО</Txt>
          <View style={styles.count}>
            <Txt v="num" color="white" style={{ fontSize: 52, lineHeight: 56 }}>{shown}</Txt>
            <Txt v="title" style={{ color: "rgba(255,255,255,0.7)" }}>{`из ${total}`}</Txt>
          </View>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }} noTranslate>
            {all ? tr("Все шаги закрыты — сверяй сроки и жди писем от вузов.") : next ? trf("Следующий срок — #", monthLabel(next.due)) : tr("Шагов пока нет.")}
          </Txt>
        </View>
        <View style={{ marginTop: -6, marginRight: -4 }}>
          <Floating source={require("../../../assets/renders/letter.webp")} w={104} h={92} amp={7} />
        </View>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, { backgroundColor: t.acc }, workBar]} />
        <Animated.View style={[styles.bar, { backgroundColor: t.good }, doneBar]} />
      </View>
      <View style={styles.stats}>
        <Stat color={t.good} text={`готово · ${done}`} />
        <Stat color={t.acc} text={`в работе · ${doing}`} />
        {overdue > 0 && <Stat color={t.bad} text={`просрочено · ${overdue}`} />}
      </View>
    </Card>
  );
}

function Stat({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.stat}>
      <View style={[styles.statDot, { backgroundColor: color }]} />
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.85)" }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  count: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  track: { height: 10, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.14)", overflow: "hidden" },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 6 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)" },
  statDot: { width: 7, height: 7, borderRadius: 4 },
});
