import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { Glyph, type GlyphName } from "~/features/activities/glyphs";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";

// Пока ИИ читает заявку (до 40 секунд): что сейчас читает — по очереди, и сколько прошло. Это подсказка для глаз,
// а не настоящий ход работы ИИ: последний шаг ждёт ответа сколько нужно.

const STEPS: [GlyphName, string][] = [
  ["book", "Учёба и тесты"],
  ["target", "Активности и награды"],
  ["pen", "Эссе"],
  ["grad", "Список вузов"],
  ["eye", "Пишем сводку глазами читателя"],
];

export function Reading({ startedAt }: { startedAt: number }) {
  const { t } = useTheme();
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0); // вернулись на экран — сразу верное время
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  const sec = Math.max(0, Math.floor((now - startedAt) / 1000));
  const step = Math.min(STEPS.length - 1, Math.floor(sec / 4));
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.head}>
        <Txt v="h3" style={{ flex: 1 }}>Читаем заявку</Txt>
        <Txt v="small" color="faint">{`${sec} с`}</Txt>
      </View>
      <View style={{ gap: 4 }}>
        {STEPS.map(([g, label], i) => {
          const done = i < step;
          const now = i === step;
          return (
            <View key={label} style={[styles.row, { opacity: i > step ? 0.4 : 1 }]}>
              <View style={[styles.dot, { backgroundColor: done ? t.goodBg : now ? t.infoBg : t.fill }]}>
                {done ? (
                  <Animated.View entering={ZoomIn.springify().damping(12)}><Glyph name="check" size={15} color={t.good} width={2.6} /></Animated.View>
                ) : now ? (
                  <ActivityIndicator size="small" color={t.accent} style={{ transform: [{ scale: 0.75 }] }} />
                ) : (
                  <Glyph name={g} size={15} color={t.faint} />
                )}
              </View>
              <Txt v="small" style={{ color: now ? t.ink : done ? t.muted : t.faint }}>{label}</Txt>
            </View>
          );
        })}
      </View>
      <Animated.View entering={FadeIn.delay(400)}>
        <Txt v="tiny" color="faint">Обычно 20–40 секунд. Можно не ждать на этом экране — разбор сохранится в аккаунте.</Txt>
      </Animated.View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
