import { useEffect, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import cfg from "@/config/mocks.json";
import { isPartial, scopeLabel, type MockScope } from "@/lib/mocks/scope";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "~/features/mocks/glyphs";
import { GlyphBadge, RoundButton } from "~/features/mocks/ui";
import { AiOffer, writingPrice } from "./Offer";

// Перед стартом Writing: что внутри, сколько длится, будет ли оценка ИИ.

const WR = cfg.ielts.writing;

function lines(scope: MockScope): { glyph: GlyphName; text: string }[] {
  const out: { glyph: GlyphName; text: string }[] = [];
  if (scope.kind !== "task" || scope.n === 1) out.push({ glyph: "trend", text: `Task 1 — описать диаграмму, от ${WR.task1MinWords} слов, около 20 минут` });
  if (scope.kind !== "task" || scope.n === 2) out.push({ glyph: "doc", text: `Task 2 — эссе-рассуждение, от ${WR.task2MinWords} слов, около 40 минут` });
  out.push({ glyph: "history", text: scope.kind === "task" ? `Таймер — ${scope.n === 1 ? 20 : 40} минут, мягкий: можно поставить паузу` : `Таймер — ${WR.minutes} минут на оба задания, мягкий: можно поставить паузу` });
  out.push({ glyph: "pen", text: "Без автоисправления и подсказок клавиатуры — как на экзамене" });
  out.push({ glyph: "layers", text: "Текст сохраняется на телефоне — можно выйти и продолжить" });
  return out;
}

export function WritingIntro(props: {
  scope: MockScope; busy: boolean; error: string | null; other: boolean; ai: { ok: boolean; credits: number; pro: boolean };
  onStart: () => void; onClose: () => void; onUnlocked: () => void;
  /** Секция полного IELTS: какая по счёту и что дальше. */
  note?: string | null;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { scope, ai } = props;
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 20, paddingBottom: 24, gap: 18 }} showsVerticalScrollIndicator={false}>
        <RoundButton glyph="close" label="Закрыть" onPress={props.onClose} />
        {props.note ? (
          <View style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="grid" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.note}</Txt>
          </View>
        ) : null}
        <Animated.View entering={FadeInDown.duration(520)} style={{ gap: 14, marginTop: 6 }}>
          <Breathing><GlyphBadge glyph="pen" tone="orange" size={68} /></Breathing>
          <View style={{ gap: 4 }}>
            <Txt v="eyebrow">IELTS · лёгкий режим</Txt>
            <Txt v="h1">Writing</Txt>
            {isPartial(scope) ? <Txt v="h3" serif style={{ color: t.acc, fontSize: 24, lineHeight: 28 }}>{scopeLabel(scope)}</Txt> : null}
          </View>
        </Animated.View>
        <View style={{ gap: 2 }}>
          {lines(scope).map((l, i) => (
            <Animated.View key={l.text} entering={FadeInDown.delay(120 + i * 60).duration(420)} style={styles.spec}>
              <View style={[styles.specIcon, { backgroundColor: t.fill }]}><Glyph name={l.glyph} size={18} color={t.accent} /></View>
              <Txt style={{ flex: 1 }}>{l.text}</Txt>
            </Animated.View>
          ))}
        </View>
        {ai.ok ? (
          <Animated.View entering={FadeIn.delay(420)} style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="spark" size={18} color={t.accent} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>
              {ai.pro
                ? "После сдачи ИИ оценит работу по 4 критериям IELTS с цитатами из твоего текста. Итог — примерный band диапазоном."
                : `Оценка ИИ открыта за UniCoins (${ai.credits}) — она потратится при сдаче. Итог — примерный band по 4 критериям.`}
            </Txt>
          </Animated.View>
        ) : (
          <AiOffer
            title="Тренировка без оценки ИИ"
            text="Бесплатно: таймер, подсчёт слов и разбор по правилам — структура, связки, повторы. Band по 4 критериям от ИИ — в Pro или за UniCoins."
            action="Открыть оценку ИИ"
            onUnlocked={props.onUnlocked}
          />
        )}
        {props.other ? (
          <View style={[styles.note, { backgroundColor: t.warnBg }]}>
            <Glyph name="pause" size={18} color={t.warn} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>Незаконченный Writing будет заменён новым — его тексты пропадут.</Txt>
          </View>
        ) : null}
        <Txt v="small" color="faint">Оценка Writing — примерная, диапазоном, а не официальный балл. ИИ не пишет текст за тебя — только показывает, что усилить.</Txt>
        {props.error ? (
          <Animated.View entering={FadeInDown.duration(260)} style={[styles.note, { backgroundColor: t.badBg }]}>
            <Glyph name="xCircle" size={18} color={t.bad} />
            <Txt v="small" style={{ flex: 1, color: t.ink }}>{props.error}</Txt>
          </Animated.View>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 8 }}>
        <Button
          title={props.busy ? "Готовим задания…" : ai.ok ? "Начать Writing" : "Начать тренировку"}
          loading={props.busy}
          onPress={props.onStart}
          icon={<Glyph name="play" size={18} color={t.onCta} fill={t.onCta} />}
        />
        {!ai.ok ? <Txt v="tiny" color="faint" style={{ textAlign: "center", marginTop: 8 }}>{`Оценку ИИ можно открыть и после сдачи — за ${writingPrice()} UniCoins.`}</Txt> : null}
      </View>
    </View>
  );
}

function Breathing({ children }: { children: ReactNode }) {
  const s = useSharedValue(0);
  useEffect(() => { s.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true); }, [s]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * s.value }, { rotate: `${-3 + 6 * s.value}deg` }] }));
  return <Animated.View style={[{ alignSelf: "flex-start" }, a]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  spec: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8 },
  specIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 14 },
});
