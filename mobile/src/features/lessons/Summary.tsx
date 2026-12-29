import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LinearTransition, ZoomIn } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";

// Конспект урока для чтения с телефона: крупный шрифт 17 px, свободные строки, пункты по номерам.
// Звёздочка отмечает важный пункт (попадает в заметки), внизу — «Конспект прочитан» (условие зачёта, как на сайте).

/** Строка конспекта: «Заголовок: текст» — начало до двоеточия жирным; строки с «•»/«-» — списком. */
function Rich({ text }: { text: string }) {
  const { t } = useTheme();
  const lines = text.split("\n");
  return (
    <View style={{ gap: 6, flex: 1 }}>
      {lines.map((ln, i) => {
        const bullet = /^\s*[-•–]\s+/.test(ln);
        const body = bullet ? ln.replace(/^\s*[-•–]\s+/, "") : ln;
        const m = !bullet && i === 0 ? body.match(/^([^:.!?]{2,48}):\s+(.+)$/) : null;
        return (
          <View key={i} style={{ flexDirection: "row", gap: 8 }}>
            {bullet ? <View style={[styles.bullet, { backgroundColor: t.acc }]} /> : null}
            <Txt style={styles.read}>
              {m ? <Txt style={[styles.read, { fontFamily: FONT.heavy }]}>{`${m[1]}: `}</Txt> : null}
              {m ? m[2] : body}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

export function Summary({ points, marks, onStar, watched, onWatched }: {
  points: string[];
  marks: number[];
  onStar: (i: number) => void;
  watched: boolean;
  onWatched: (v: boolean) => void;
}) {
  const { t } = useTheme();
  return (
    <Card style={{ gap: 6, paddingHorizontal: 16 }}>
      <View style={styles.head}>
        <View style={[styles.headIcon, { backgroundColor: t.infoBg }]}><Glyph name="book" size={19} color={t.accent} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">Конспект</Txt>
          <Txt v="tiny" color="faint">Звёздочка — важный пункт, он попадёт в заметки</Txt>
        </View>
      </View>
      {points.map((s, i) => {
        const on = marks.includes(i);
        return (
          <Animated.View key={i} entering={FadeInDown.delay(80 + i * 60).duration(420)} layout={LinearTransition} style={[styles.point, on && { backgroundColor: t.warnBg }]}>
            <View style={[styles.num, { backgroundColor: on ? t.acc : t.infoBg }]}>
              <Txt v="small" style={{ color: on ? "#fff" : t.accent }}>{String(i + 1)}</Txt>
            </View>
            <Rich text={s} />
            <Press
              onPress={() => onStar(i)}
              haptic="select"
              scale={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={on ? `Снять отметку с пункта ${i + 1}` : `Отметить пункт ${i + 1} как важный`}
              style={styles.star}
            >
              {on ? (
                <Animated.View entering={ZoomIn.springify().damping(10)}><Glyph name="star" size={21} color={t.acc} fill={t.acc} /></Animated.View>
              ) : (
                <Glyph name="star" size={21} color={t.faint} />
              )}
            </Press>
          </Animated.View>
        );
      })}
      <Press onPress={() => onWatched(!watched)} haptic="medium" scale={0.98} accessibilityRole="checkbox" accessibilityState={{ checked: watched }} style={[styles.read2, { backgroundColor: watched ? t.goodBg : t.fill, borderColor: watched ? t.good : t.line2 }]}>
        <View style={[styles.box, { borderColor: watched ? t.good : t.line2, backgroundColor: watched ? t.good : "transparent" }]}>
          {watched ? <Animated.View entering={ZoomIn.springify()}><Glyph name="check" size={16} color="#fff" width={2.8} /></Animated.View> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="title" style={{ color: watched ? t.good : t.ink }}>Конспект прочитан</Txt>
          <Txt v="tiny" color="faint">Урок засчитывается при прочитанном конспекте и тесте от 60%</Txt>
        </View>
      </Press>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  headIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  point: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 16, paddingVertical: 10, paddingLeft: 8, paddingRight: 2, marginHorizontal: -4 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 1 },
  read: { flex: 1, fontSize: 17, lineHeight: 27, fontFamily: FONT.regular },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 11 },
  star: { width: 40, height: 40, alignItems: "center", justifyContent: "center", marginTop: -5 },
  read2: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1.5, padding: 14, marginTop: 10 },
  box: { width: 28, height: 28, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
