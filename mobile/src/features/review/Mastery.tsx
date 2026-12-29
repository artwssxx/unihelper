import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { toneFor } from "@/lib/format";
import { examLabel, type mastery } from "@/lib/reviewCards";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { Bar } from "~/features/flashcards/kit";

/** Освоение тем: удержится ли тема в памяти через неделю, из 100 — по карточкам ошибок (как на сайте). */
export function Mastery({ items }: { items: ReturnType<typeof mastery> }) {
  const { t } = useTheme();
  const color = (share: number) => {
    const tone = toneFor(share);
    return tone === "green" ? t.good : tone === "orange" ? t.acc : t.blue;
  };
  return (
    <Animated.View entering={FadeInDown.delay(140).springify().damping(18)}>
      <Card style={{ gap: 16 }}>
        <View style={{ gap: 4 }}>
          <Txt v="h3">Освоение тем</Txt>
          <Txt v="small" color="muted">Удержится ли тема в памяти через неделю, из 100 — по карточкам ошибок. Растёт, когда отвечаешь верно с перерывами в несколько дней.</Txt>
        </View>
        {items.map((x) => (
          <View key={`${x.exam}${x.domain}`} style={{ gap: 6 }}>
            <View style={styles.row}>
              <Txt v="title" style={{ flex: 1 }} numberOfLines={2}>{x.domain}</Txt>
              <Txt v="title" style={{ color: x.reviewed ? (toneFor(x.score / 100) === "orange" ? t.acc : t.ink) : t.faint }}>
                {x.reviewed ? `${x.score} из 100` : "ещё не повторял"}
              </Txt>
            </View>
            <Bar share={x.reviewed ? x.score / 100 : 0} color={color(x.score / 100)} h={7} />
            <Txt v="tiny" color="faint">{x.due ? `${examLabel(x.exam)} · карточек: ${x.cards}, к повторению: ${x.due}` : `${examLabel(x.exam)} · карточек: ${x.cards}`}</Txt>
          </View>
        ))}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
});
