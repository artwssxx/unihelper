import { StyleSheet, View } from "react-native";
import { studyDay, type FlashDay } from "@/lib/flashcards";
import { weekdayShort } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { alpha } from "./kit";

const DAY = 86_400_000;
const TASH = 5 * 3_600_000;

/** Занятия: сегодня, серия и календарь за 12 недель (насыщенность — сколько карточек повторено в день), как на сайте. */
export function Activity({ days, now, streak }: { days: Record<string, FlashDay>; now: Date; streak: number }) {
  const { t } = useTheme();
  const todayIdx = (new Date(now.getTime() + TASH).getUTCDay() + 6) % 7; // пн = 0
  const start = now.getTime() - (11 * 7 + todayIdx) * DAY;
  const weeks = Array.from({ length: 12 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const at = start + (w * 7 + d) * DAY;
      const key = studyDay(new Date(at));
      return { key, n: at > now.getTime() ? -1 : days[key]?.n ?? 0 };
    }),
  );
  const total = weeks.flat().reduce((a, c) => a + Math.max(0, c.n), 0);
  const today = days[studyDay(now)]?.n ?? 0;
  const tone = (n: number) => (n < 0 ? "transparent" : n === 0 ? t.line : n < 10 ? alpha(t.blue, 0.32) : n < 30 ? alpha(t.blue, 0.62) : t.blue);
  // Неделя полосой: пн…вс, отмечены дни с занятиями.
  const week = weeks[11];
  return (
    <Card style={{ gap: 16 }}>
      <View style={styles.stats}>
        <Stat label="Сегодня" value={today} note="карточек" />
        <Stat label="Серия" value={streak} note={streak === 1 ? "день подряд" : "дней подряд"} flame={streak > 0} />
        <Stat label="12 недель" value={total} note="карточек всего" />
      </View>
      <View style={styles.week}>
        {week.map((c, i) => {
          const done = c.n > 0;
          const isToday = i === todayIdx;
          return (
            <View key={c.key} style={styles.wd}>
              <Txt v="tiny" color={isToday ? "ink" : "faint"}>{weekdayShort((i + 1) % 7)}</Txt>
              <View style={[styles.dot, { backgroundColor: done ? t.acc : c.n < 0 ? "transparent" : t.fill, borderColor: isToday ? t.acc : done ? t.acc : t.line2 }]}>
                {done ? <Glyph name="check" size={14} color="#ffffff" width={2.6} /> : null}
              </View>
            </View>
          );
        })}
      </View>
      <View accessible accessibilityLabel={`Занятия за 12 недель: ${total} карточек`} style={styles.grid}>
        {weeks.map((w, i) => (
          <View key={i} style={styles.col}>
            {w.map((c) => <View key={c.key} style={[styles.cell, { backgroundColor: tone(c.n) }]} />)}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <Txt v="tiny" color="faint">Меньше</Txt>
        {[0, 5, 20, 40].map((n) => <View key={n} style={[styles.lg, { backgroundColor: tone(n) }]} />)}
        <Txt v="tiny" color="faint">Больше</Txt>
      </View>
    </Card>
  );
}

function Stat({ label, value, note, flame }: { label: string; value: number; note: string; flame?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.fill }]}>
      <Txt v="tiny" color="faint" style={{ textTransform: "uppercase", letterSpacing: 0.8 }}>{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Txt v="h2">{value}</Txt>
        {flame ? <Glyph name="flame" size={18} color={t.acc} fill={alpha(t.acc, 0.25)} /> : null}
      </View>
      <Txt v="tiny" color="faint" numberOfLines={2}>{note}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, gap: 1 },
  week: { flexDirection: "row", justifyContent: "space-between" },
  wd: { alignItems: "center", gap: 6, flex: 1 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", gap: 4 },
  col: { flex: 1, gap: 4 },
  cell: { aspectRatio: 1, borderRadius: 5 },
  legend: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 5 },
  lg: { width: 12, height: 12, borderRadius: 3 },
});
