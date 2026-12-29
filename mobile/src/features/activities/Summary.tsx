import { LinearGradient } from "expo-linear-gradient";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { LETTERS, MAX_ITEMS, type ActivityItem, type Letter } from "@/lib/activities";
import { toneFor } from "@/lib/format";
import { tr } from "~/i18n";
import { NIGHT, FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { CountUp } from "~/ui/CountUp";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { needsGrade } from "./model";

// Сводка списка на эмали (тёмно-синяя в обеих темах — цвета ночи): сколько записей из лимита Common App,
// оценка раздела «Активности» из разбора заявки (считает код, lib/appReview.ts) и буквы A–E по списку.

const W = "rgba(255,255,255,0.72)";
/** Тон полоски по общему порогу сайта (toneFor): зелёный, синий, оранжевый — цвета ночи, фон всегда тёмный. */
export const enamelTone = (share: number | null) => {
  const tone = toneFor(share);
  return tone === "green" ? NIGHT.good : tone === "orange" ? NIGHT.warn : NIGHT.accent;
};

/** Десять делений: сколько из 10 (шкала разбора заявки). */
export function Meter10({ score, height = 8 }: { score: number | null; height?: number }) {
  const c = enamelTone(score == null ? null : score / 10);
  return (
    <View style={styles.meter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 10 }, (_, i) => (
        <View key={i} style={[styles.seg, { height, borderRadius: height / 2, backgroundColor: score != null && i < score ? c : "rgba(255,255,255,0.13)" }]} />
      ))}
    </View>
  );
}

const LETTER_C: Record<Letter, string> = { A: NIGHT.good, B: NIGHT.good, C: NIGHT.accent, D: NIGHT.warn, E: NIGHT.bad };

type Props = { items: ActivityItem[]; section: number | null; batch: { done: number; total: number } | null; locked: boolean; onGradeAll: () => void; onOpenReview: () => void };

export function Summary({ items, section, batch, locked, onGradeAll, onOpenReview }: Props) {
  const acts = items.filter((i) => i.kind === "activity").length;
  const honors = items.filter((i) => i.kind === "honor").length;
  const counts = Object.fromEntries(LETTERS.map((l) => [l, items.filter((i) => i.grade?.overall === l).length])) as Record<Letter, number>;
  const graded = items.filter((i) => i.grade).length;
  const todo = items.filter(needsGrade).length;
  return (
    <Card enamel="navy" style={{ gap: 0 }}>
      <View style={{ gap: 16 }}>
        <Txt v="eyebrow" style={{ color: "#a9bcff" }}>Твой список</Txt>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <CountUp value={acts} v="h2" style={{ color: "#fff" }} />
            <Txt v="tiny" style={{ color: W }}>{`из ${MAX_ITEMS.activity} активностей`}</Txt>
          </View>
          <View style={styles.vline} />
          <View style={styles.stat}>
            <CountUp value={honors} v="h2" style={{ color: "#fff" }} />
            <Txt v="tiny" style={{ color: W }}>{`из ${MAX_ITEMS.honor} наград`}</Txt>
          </View>
          <View style={styles.vline} />
          <View style={styles.stat}>
            <CountUp value={graded} v="h2" style={{ color: "#fff" }} />
            <Txt v="tiny" style={{ color: W }}>оценено</Txt>
          </View>
        </View>

        {graded > 0 && (
          <View style={styles.letters} accessible accessibilityLabel={LETTERS.filter((l) => counts[l]).map((l) => `${l}: ${counts[l]}`).join(", ")}>
            {LETTERS.map((l) => (
              <View key={l} style={[styles.letter, { backgroundColor: counts[l] ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.04)" }]}>
                <Txt noTranslate style={{ fontFamily: FONT.heavy, fontSize: 17, color: counts[l] ? LETTER_C[l] : "rgba(255,255,255,0.28)" }}>{l}</Txt>
                <Txt v="tiny" noTranslate style={{ color: counts[l] ? "#fff" : "rgba(255,255,255,0.3)" }}>{String(counts[l])}</Txt>
              </View>
            ))}
          </View>
        )}

        <Press onPress={onOpenReview} haptic="select" scale={0.98} accessibilityRole="button" accessibilityHint={tr("Открыть разбор заявки")} style={[styles.section]}>
          <View style={styles.sectionHead}>
            <Txt v="small" style={{ color: "#fff", flex: 1 }}>Раздел «Активности» в разборе заявки</Txt>
            <Txt v="title" style={{ color: "#fff" }}>{section == null ? "нет данных" : `${section} из 10`}</Txt>
            <Glyph name="chevron" size={16} color={W} />
          </View>
          <Meter10 score={section} />
          <Txt v="tiny" style={{ color: W }}>Считает код по анкете и оценкам списка. Это не шанс поступления.</Txt>
        </Press>

        {todo > 0 && (
          <Press onPress={onGradeAll} disabled={locked} haptic="medium" scale={0.97} accessibilityRole="button" style={{ opacity: locked && !batch ? 0.5 : 1 }}>
            <LinearGradient colors={["rgba(255,255,255,0.18)", "rgba(255,255,255,0.08)"]} style={styles.all}>
              {batch ? <ActivityIndicator color="#fff" size="small" /> : <Glyph name="spark" size={18} color="#fff" width={2.2} />}
              <Txt v="title" style={{ color: "#fff" }}>{batch ? `Оцениваем ${Math.min(batch.done + 1, batch.total)} из ${batch.total}…` : todo === 1 ? "Оценить запись без оценки" : `Оценить всё без оценки: ${todo}`}</Txt>
            </LinearGradient>
          </Press>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", alignItems: "stretch" },
  stat: { flex: 1, gap: 0 },
  vline: { width: 1, backgroundColor: "rgba(255,255,255,0.14)", marginHorizontal: 12 },
  letters: { flexDirection: "row", gap: 6 },
  letter: { flex: 1, alignItems: "center", borderRadius: 12, paddingVertical: 6 },
  section: { gap: 8, borderRadius: 18, padding: 14, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  meter: { flexDirection: "row", gap: 3 },
  seg: { flex: 1 },
  all: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" },
});
