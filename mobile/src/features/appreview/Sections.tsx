import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { SECTION_RU, type Section, type SectionScore } from "@/lib/appReview";
import { Glyph } from "~/features/activities/glyphs";
import { go } from "~/features/activities/kit";
import { Meter10 } from "~/features/activities/Summary";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { fmtNote, SECTION_GLYPH, SECTION_ROUTE } from "./model";

// Пять разделов списком: название, полоска из 10 делений, «7 из 10» и подпись — оценки считает код (lib/appReview.ts).
// Эмаль тёмно-синяя в обеих темах. Нажатие ведёт в раздел приложения, где это улучшить.

const W = "rgba(255,255,255,0.72)";

type Props = {
  shown: SectionScore[];
  /** Что код считает сейчас — если отличается от разбора, показываем «сейчас N». */
  live?: SectionScore[];
  /** Прошлый разбор этой сессии — после нового показываем изменение. */
  prev?: SectionScore[] | null;
};

const scoreOf = (xs: SectionScore[] | null | undefined, s: Section) => xs?.find((x) => x.section === s)?.score ?? null;

export function Sections({ shown, live, prev }: Props) {
  return (
    <Card enamel="navy" style={{ gap: 0 }}>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow" style={{ color: "#a9bcff" }}>Разделы</Txt>
        <Txt v="h3" color="white">Где заявка сильная, а где проседает</Txt>
      </View>
      <View style={{ gap: 6, marginTop: 14 }}>
        {shown.map((s) => {
          const now = scoreOf(live, s.section);
          const before = scoreOf(prev, s.section);
          const drift = Boolean(live && now !== s.score);
          const delta = !drift && prev && before != null && s.score != null ? s.score - before : null;
          return (
            <Press key={s.section} onPress={() => go(SECTION_ROUTE[s.section])} haptic="select" scale={0.98} accessibilityRole="button" accessibilityLabel={`${SECTION_RU[s.section].name}: ${s.score == null ? "нет данных" : `${s.score} из 10`}`} style={styles.row}>
              <View style={styles.head}>
                <View style={styles.ico}><Glyph name={SECTION_GLYPH[s.section]} size={16} color="#dfe7ff" /></View>
                <Txt v="title" style={{ color: "#fff", flex: 1 }} numberOfLines={1}>{SECTION_RU[s.section].name}</Txt>
                <Txt v="title" style={{ color: s.score == null ? "rgba(255,255,255,0.55)" : "#fff" }}>{s.score == null ? "нет данных" : `${s.score} из 10`}</Txt>
                <Glyph name="chevron" size={15} color={W} />
              </View>
              <Meter10 score={s.score} height={7} />
              {(!!s.note || drift || (delta != null && delta !== 0)) && (
                <View style={styles.foot}>
                  <Txt v="tiny" style={{ color: W, flex: 1 }}>{s.note ? fmtNote(s.note) : ""}</Txt>
                  {delta != null && delta !== 0 && (
                    <Animated.View entering={FadeIn.delay(400)} style={[styles.delta, { backgroundColor: delta > 0 ? "rgba(111,211,148,0.18)" : "rgba(246,196,95,0.18)" }]}>
                      <Txt v="tiny" style={{ color: delta > 0 ? "#6fd394" : "#f6c45f" }}>{delta > 0 ? `+${delta} к прошлому` : `−${Math.abs(delta)} к прошлому`}</Txt>
                    </Animated.View>
                  )}
                  {drift && (
                    <View style={[styles.delta, { backgroundColor: "rgba(255,255,255,0.12)" }]}>
                      <Txt v="tiny" style={{ color: "#fff" }}>{now == null ? "сейчас —" : `сейчас ${now}`}</Txt>
                    </View>
                  )}
                </View>
              )}
            </Press>
          );
        })}
      </View>
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)", marginTop: 12 }}>Шкала этого приложения: её считает код по твоим данным. Это не официальная оценка и не шанс поступления.</Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { gap: 7, paddingVertical: 9 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  ico: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
  foot: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  delta: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
