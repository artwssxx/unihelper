import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInRight, LinearTransition } from "react-native-reanimated";
import { CAREER_ITEMS, CAREER_SCALE, careerProgress, nextQuestion } from "@/lib/career";
import { trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { answer } from "./store";

// Тест интересов (как CareerTest сайта): одно утверждение на экране, пять ответов, сразу дальше.
// Ответы сохраняются после каждого нажатия — можно закрыть приложение и продолжить с того же места.

const FOX = require("../../../assets/renders/fox.webp");

export function CareerIntro({ done, total, onStart }: { done: number; total: number; onStart: () => void }) {
  return (
    <Animated.View entering={FadeInDown.delay(80).duration(480)}>
      <Card enamel="navy" style={{ gap: 14 }}>
        <Image source={FOX} style={styles.fox} contentFit="contain" />
        <View style={{ gap: 6, paddingRight: 84 }}>
          <Txt v="h3" color="white">Тест интересов</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.82)" }}>
            {`${total} коротких утверждений о занятиях — около 5 минут. Отвечай, как есть, а не как «правильно»: здесь нет хороших и плохих ответов.`}
          </Txt>
        </View>
        <View style={{ gap: 9 }}>
          {[
            "Интересы — по модели Холланда (RIASEC), утверждения — наши, про жизнь школьника.",
            "Сильные стороны берём из того, что уже есть: оценки, олимпиады, активности, моки.",
            "Ответы сохраняются — можно закрыть и вернуться позже.",
          ].map((x) => (
            <View key={x} style={styles.bullet}>
              <Icon name="check" size={17} color="#6fd394" width={2.4} />
              <Txt v="small" style={{ flex: 1, color: "rgba(255,255,255,0.88)" }}>{x}</Txt>
            </View>
          ))}
        </View>
        <Button title={done > 0 ? "Продолжить тест" : "Начать тест"} onPress={onStart} />
        {done > 0 && <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)", textAlign: "center" }}>{trf("Отвечено: # из #", done, total)}</Txt>}
      </Card>
    </Animated.View>
  );
}

export function CareerTest({ answers, onFinish, finishing }: { answers: Record<string, number>; onFinish: () => void; finishing: boolean }) {
  const { t } = useTheme();
  const { done, total } = careerProgress(answers);
  const [idx, setIdx] = useState(() => Math.min(nextQuestion(answers), total - 1));
  const [dir, setDir] = useState<1 | -1>(1);
  const pendingMove = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (pendingMove.current) clearTimeout(pendingMove.current); }, []);
  const item = CAREER_ITEMS[idx];
  const all = done === total;
  const picked = answers[item.id];

  const goTo = (i: number) => {
    setDir(i >= idx ? 1 : -1);
    setIdx(i);
  };
  const choose = (v: number) => {
    answer(item.id, v);
    const next = { ...answers, [item.id]: v };
    const n = CAREER_ITEMS.findIndex((x, i) => i > idx && next[x.id] == null);
    const first = nextQuestion(next);
    const to = n >= 0 ? n : first < total ? first : idx;
    if (to === idx) return;
    // Короткая пауза — видно, какой ответ выбран, и только потом следующее утверждение.
    if (pendingMove.current) clearTimeout(pendingMove.current);
    pendingMove.current = setTimeout(() => goTo(to), 220);
  };

  return (
    <Card style={{ gap: 16 }}>
      <View style={styles.between}>
        <Txt v="title">{trf("Вопрос # из #", idx + 1, total)}</Txt>
        <Txt v="small" color="faint">{trf("Отвечено: #", done)}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.line }]}>
        <Animated.View layout={LinearTransition.duration(260)} style={[styles.track, { backgroundColor: t.accent, width: `${(done / total) * 100}%` }]} />
      </View>

      <Animated.View key={item.id} entering={(dir > 0 ? FadeInRight : FadeIn).duration(260)} style={{ gap: 6, minHeight: 118 }}>
        <Txt v="small" color="faint">Насколько тебе нравится:</Txt>
        <Txt v="h2" style={{ fontSize: 23, lineHeight: 29 }}>{item.text}</Txt>
      </Animated.View>

      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {CAREER_SCALE.map((s) => {
          const on = picked === s.v;
          return (
            <Press key={s.v} onPress={() => choose(s.v)} haptic="select" scale={0.98} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={[styles.option, on ? { backgroundColor: t.infoBg, borderColor: t.accent } : { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
              <View style={[styles.dot, { borderColor: on ? t.accent : t.line2, backgroundColor: on ? t.accent : "transparent" }]}>
                {on && <Icon name="check" size={13} color={t.dark ? t.bg : "#fff"} width={3} />}
              </View>
              <Txt v="title" style={{ flex: 1, color: on ? t.accent : t.ink, fontFamily: on ? FONT.heavy : FONT.bold }}>{s.label}</Txt>
            </Press>
          );
        })}
      </View>

      <View style={styles.between}>
        <Press onPress={() => goTo(idx - 1)} disabled={idx === 0} haptic="select" accessibilityRole="button" style={[styles.nav, { borderColor: t.line2, opacity: idx === 0 ? 0.4 : 1 }]}>
          <Icon name="back" size={16} color={t.ink} />
          <Txt v="small">Предыдущее</Txt>
        </Press>
        {!all && (
          <Press onPress={() => goTo(idx + 1)} disabled={picked == null || idx >= total - 1} haptic="select" accessibilityRole="button"
            style={[styles.nav, { borderColor: t.line2, opacity: picked == null || idx >= total - 1 ? 0.4 : 1 }]}>
            <Txt v="small">Дальше</Txt>
            <Icon name="chevron" size={16} color={t.ink} />
          </Press>
        )}
      </View>
      {all && (
        <Animated.View entering={FadeInDown.duration(320)}>
          <Button title="Показать результат" onPress={onFinish} loading={finishing} />
        </Animated.View>
      )}
      <Txt v="tiny" color="faint">Ответы сохраняются сразу — можно закрыть приложение и продолжить потом.</Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  fox: { position: "absolute", right: 4, top: 2, width: 92, height: 92 },
  bullet: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  track: { height: 7, borderRadius: 4, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  nav: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 42, paddingHorizontal: 14, borderRadius: 13, borderWidth: 1 },
});
