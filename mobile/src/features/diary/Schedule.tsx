import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import Animated, { FadeIn, FadeInLeft, FadeInRight } from "react-native-reanimated";
import { dayLessons, shiftIso, type Diary, type DiaryLesson } from "@/lib/diary";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { dayLong, dayNum, minutesOf, mondayOf, relDay, wdShort, weekdayOf } from "./dates";
import { Glyph } from "./glyphs";

// Расписание на любой день: полоса дней (6 недель вокруг сегодняшней), листание свайпом по урокам,
// день вне снимка — обычное расписание этого дня недели (dayLessons у сайта, с пометкой).

const CELL = 54, GAP = 8;
const WEEKS_BACK = 2, DAYS = 42;

export function Schedule({ diary, today }: { diary: Diary; today: string }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const start = useMemo(() => shiftIso(mondayOf(today), -7 * WEEKS_BACK), [today]);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => shiftIso(start, i)), [start]);
  const counts = useMemo(() => new Map(days.map((d) => [d, dayLessons(diary, d).lessons.length])), [days, diary]);
  const [date, setDate] = useState(today);
  const [dir, setDir] = useState(0);
  const strip = useRef<ScrollViewInstance>(null);
  const idx = Math.max(0, days.indexOf(date));

  const pick = (d: string) => {
    if (d === date || !days.includes(d)) return;
    Haptics.selectionAsync().catch(() => {});
    setDir(d > date ? 1 : -1);
    setDate(d);
  };
  const step = (n: number) => pick(shiftIso(date, n));

  const placed = useRef(false);
  const offset = Math.max(0, idx * (CELL + GAP) - (width - 36 - CELL) / 2 + 2);
  useEffect(() => {
    if (placed.current) strip.current?.scrollTo({ x: offset, animated: true });
  }, [offset]);

  // Свайп влево-вправо по урокам меняет день (вертикальная прокрутка экрана не мешает).
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 22 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 60) step(g.dx < 0 ? 1 : -1); },
  });

  const { lessons, projected } = dayLessons(diary, date);
  const rel = relDay(date, today);
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const isToday = date === today;
  const current = isToday ? lessons.findIndex((l) => { const a = minutesOf(l.start), b = minutesOf(l.end); return a != null && b != null && nowMin >= a && nowMin < b; }) : -1;
  const next = isToday && current < 0 ? lessons.findIndex((l) => { const a = minutesOf(l.start); return a != null && a > nowMin; }) : -1;

  return (
    <Card style={{ gap: 14, paddingHorizontal: 0 }}>
      <View style={[styles.head, { paddingHorizontal: 18 }]}>
        <View style={{ flex: 1 }}>
          <Txt v="h3">Расписание</Txt>
        </View>
        <Press onPress={() => step(-1)} haptic={false} accessibilityLabel="Предыдущий день" style={[styles.round, { borderColor: t.line2, backgroundColor: t.fill }]}>
          <Glyph name="chevL" size={18} color={t.ink} />
        </Press>
        <Press onPress={() => pick(today)} haptic={false} disabled={isToday} style={[styles.todayBtn, { borderColor: t.line2, backgroundColor: t.fill, opacity: isToday ? 0.45 : 1 }]}>
          <Txt v="small">Сегодня</Txt>
        </Press>
        <Press onPress={() => step(1)} haptic={false} accessibilityLabel="Следующий день" style={[styles.round, { borderColor: t.line2, backgroundColor: t.fill }]}>
          <Glyph name="chevR" size={18} color={t.ink} />
        </Press>
      </View>

      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 18, gap: GAP }}
        onContentSizeChange={() => { if (!placed.current) { placed.current = true; strip.current?.scrollTo({ x: offset, animated: false }); } }}
      >
        {days.map((d) => {
          const on = d === date;
          const n = counts.get(d) ?? 0;
          const sunday = weekdayOf(d) === 0;
          const body = (
            <>
              <Txt v="tiny" style={{ color: on ? t.onCta : sunday ? t.faint : t.muted, textTransform: "uppercase" }}>{wdShort(d)}</Txt>
              <Txt v="h3" style={{ color: on ? t.onCta : sunday ? t.faint : t.ink }}>{String(dayNum(d))}</Txt>
              <View style={styles.dots}>
                {Array.from({ length: Math.min(n, 6) }, (_, i) => <View key={i} style={[styles.dotS, { backgroundColor: on ? t.onCta : t.accent, opacity: on ? 0.85 : 0.7 }]} />)}
              </View>
            </>
          );
          return (
            <Press key={d} onPress={() => pick(d)} haptic={false} scale={0.93} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={dayLong(d)}>
              {on ? (
                <LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.cell}>{body}</LinearGradient>
              ) : (
                <View style={[styles.cell, { backgroundColor: t.fill, borderWidth: 1.5, borderColor: d === today ? t.accent : "transparent" }]}>{body}</View>
              )}
            </Press>
          );
        })}
      </ScrollView>

      <View style={{ paddingHorizontal: 18, gap: 12 }} {...pan.panHandlers}>
        <Animated.View key={`h${date}`} entering={FadeIn.duration(220)} style={{ flexDirection: "row", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
          {rel ? <Txt v="title" style={{ color: t.acc }}>{rel}</Txt> : null}
          <Txt v="title">{dayLong(date)}</Txt>
        </Animated.View>
        {projected ? (
          <View style={[styles.note, { backgroundColor: t.infoBg }]}>
            <Glyph name="calendar" size={16} color={t.accent} />
            <Txt v="small" color="muted" style={{ flex: 1 }}>Обычное расписание этого дня недели. Темы и домашка появятся, когда дневник обновится ближе к дате.</Txt>
          </View>
        ) : null}
        <Animated.View key={date} entering={(dir > 0 ? FadeInRight : dir < 0 ? FadeInLeft : FadeIn).duration(280)} style={{ gap: 10 }}>
          {!lessons.length ? (
            <View style={styles.empty}>
              <View style={[styles.emptyIcon, { backgroundColor: t.fill }]}>
                <Glyph name={weekdayOf(date) === 0 ? "sun" : "calendar"} size={26} color={t.faint} />
              </View>
              <Txt v="title" color="muted">{weekdayOf(date) === 0 ? "Выходной" : "Уроков нет"}</Txt>
            </View>
          ) : (
            lessons.map((l, i) => <LessonRow key={`${i}${l.subject}`} l={l} last={i === lessons.length - 1} state={i === current ? "now" : i === next ? "next" : null} />)
          )}
        </Animated.View>
        <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Листай влево и вправо, чтобы сменить день</Txt>
      </View>
    </Card>
  );
}

function LessonRow({ l, last, state }: { l: DiaryLesson; last: boolean; state: "now" | "next" | null }) {
  const { t } = useTheme();
  const hw = l.homework || l.homeworkUrl;
  const rail = state === "now" ? t.acc : t.accent;
  return (
    <View style={styles.row}>
      <View style={styles.timeCol}>
        <Txt v="small" style={{ color: state === "now" ? t.acc : t.ink }}>{l.start ?? (l.n != null ? `${l.n}` : "—")}</Txt>
        {l.end ? <Txt v="tiny" color="faint">{l.end}</Txt> : null}
      </View>
      <View style={styles.railCol}>
        <View style={[styles.node, { borderColor: rail, backgroundColor: state === "now" ? rail : t.surface }]} />
        {!last ? <View style={[styles.rail, { backgroundColor: t.line2 }]} /> : null}
      </View>
      <View style={[styles.lesson, { backgroundColor: l.absent ? t.badBg : state === "now" ? t.warnBg : t.fill, borderColor: state === "now" ? t.acc : "transparent" }]}>
        {state ? (
          <Txt v="tiny" style={{ color: state === "now" ? t.acc : t.accent, textTransform: "uppercase", letterSpacing: 0.8 }}>{state === "now" ? "идёт сейчас" : "следующий"}</Txt>
        ) : null}
        <View style={styles.subjRow}>
          <Txt v="title" style={{ flexShrink: 1 }}>{l.subject}</Txt>
          {l.marks.map((m, j) => (
            <View key={j} style={[styles.mark, { backgroundColor: t.infoBg }]}><Txt v="small" style={{ color: t.accent }}>{String(m)}</Txt></View>
          ))}
        </View>
        {l.kind || l.absent ? (
          <View style={styles.subjRow}>
            {l.kind ? <View style={[styles.tag, { backgroundColor: t.surface }]}><Txt v="tiny" color="muted">{l.kind}</Txt></View> : null}
            {l.absent ? <View style={[styles.tag, { backgroundColor: t.badBg }]}><Txt v="tiny" style={{ color: t.bad }}>пропуск</Txt></View> : null}
          </View>
        ) : null}
        {l.room || l.topic ? (
          <Txt v="small" color="muted">{[l.room ? `каб. ${l.room}` : "", l.topic ?? ""].filter(Boolean).join(" · ")}</Txt>
        ) : null}
        {hw ? (
          <View style={[styles.hw, { borderColor: t.line2 }]}>
            <Glyph name="pen" size={15} color={t.acc} />
            <View style={{ flex: 1, gap: 4 }}>
              {l.homework ? <Txt v="small">{l.homework}</Txt> : null}
              {l.homeworkUrl ? <FileLink url={l.homeworkUrl} /> : null}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function FileLink({ url }: { url: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={() => WebBrowser.openBrowserAsync(url).catch(() => {})} haptic="select" style={styles.file} accessibilityRole="link">
      <Glyph name="file" size={15} color={t.accent} />
      <Txt v="small" color="accent">Файл задания</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  todayBtn: { height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  cell: { width: CELL, height: 76, borderRadius: 18, alignItems: "center", justifyContent: "center", gap: 1 },
  dots: { flexDirection: "row", gap: 2.5, height: 5, marginTop: 2 },
  dotS: { width: 4.5, height: 4.5, borderRadius: 3 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 14, padding: 12 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 22 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: 8 },
  timeCol: { width: 46, alignItems: "flex-end", paddingTop: 12 },
  railCol: { width: 16, alignItems: "center" },
  node: { width: 12, height: 12, borderRadius: 6, borderWidth: 2.5, marginTop: 16 },
  rail: { position: "absolute", top: 30, bottom: -14, width: 2 },
  lesson: { flex: 1, borderRadius: 18, padding: 13, gap: 6, borderWidth: 1.5 },
  subjRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  mark: { minWidth: 28, height: 26, borderRadius: 8, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  hw: { flexDirection: "row", gap: 8, borderTopWidth: 1, paddingTop: 8, marginTop: 2 },
  file: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 32 },
});
