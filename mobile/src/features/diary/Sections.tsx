import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { upcomingHomework, type Diary, type DiarySubject, type Insight } from "@/lib/diary";
import { fmtNum } from "@/lib/format";
import { to100, type GradeScale } from "@/lib/grades";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { dayMonthShort, relDay, wdShort } from "./dates";
import { Glyph, type DiaryGlyph } from "./glyphs";
import { FileLink } from "./Schedule";

// Блоки дневника под расписанием: домашка, «как это влияет на поступление» (diaryInsights — считает код),
// оценки по предметам с разбивкой и пропуски. Названия предметов, темы и домашка — как в дневнике, без перевода.

function Head({ icon, title, right }: { icon: DiaryGlyph; title: string; right?: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={styles.head}>
      <View style={[styles.headIcon, { backgroundColor: t.infoBg }]}><Glyph name={icon} size={18} color={t.accent} /></View>
      <Txt v="h3" style={{ flex: 1 }}>{title}</Txt>
      {right}
    </View>
  );
}

// ── Домашка ──

export function Homework({ diary, today }: { diary: Diary; today: string }) {
  const { t } = useTheme();
  const [all, setAll] = useState(false);
  const full = upcomingHomework(diary, today, 40);
  const list = all ? full : full.slice(0, 6);
  const dates = [...new Set(list.map((h) => h.date))];
  return (
    <Card style={{ gap: 14 }}>
      <Head icon="pen" title="Домашние задания" right={full.length ? <View style={[styles.count, { backgroundColor: t.warnBg }]}><Txt v="small" style={{ color: t.acc }}>{String(full.length)}</Txt></View> : null} />
      {!list.length ? (
        <Txt v="small" color="muted">{diary.source === "emis" ? "Пока ничего не задано (в EMIS домашка приходит файлом к теме урока)." : "Пока ничего не задано."}</Txt>
      ) : (
        <Animated.View layout={LinearTransition.springify().damping(18)} style={{ gap: 14 }}>
          {dates.map((d) => {
            const rel = relDay(d, today);
            const late = d < today;
            return (
              <Animated.View key={d} entering={FadeIn.duration(250)} style={{ gap: 8 }}>
                <View style={styles.dateRow}>
                  <Txt v="eyebrow" style={{ color: late ? t.bad : rel === "Сегодня" ? t.acc : t.eyebrow }}>{rel ?? `${wdShort(d)}, ${dayMonthShort(d)}`}</Txt>
                  {rel && rel !== "Вчера" ? <Txt v="tiny" color="faint">{dayMonthShort(d)}</Txt> : null}
                  {late ? <Txt v="tiny" color="faint">проверь, что сделано</Txt> : null}
                </View>
                {list.filter((h) => h.date === d).map((h, i) => (
                  <View key={i} style={[styles.hwItem, { backgroundColor: t.fill, borderLeftColor: late ? t.bad : t.acc }]}>
                    <Txt v="title">{h.subject}</Txt>
                    {h.text ? <Txt>{h.text}</Txt> : null}
                    {h.url ? <FileLink url={h.url} /> : null}
                  </View>
                ))}
              </Animated.View>
            );
          })}
        </Animated.View>
      )}
      {full.length > list.length ? (
        <Press onPress={() => setAll(true)} haptic="select" style={[styles.more, { borderColor: t.line2, backgroundColor: t.fill }]}>
          <Txt v="small">{`Показать все (${full.length})`}</Txt>
        </Press>
      ) : null}
    </Card>
  );
}

// ── Как это влияет на поступление ──

export function Insights({ items }: { items: Insight[] }) {
  const { t } = useTheme();
  if (!items.length) return null;
  const tone = { good: t.good, warn: t.warn, bad: t.bad, info: t.accent } as const;
  const bg = { good: t.goodBg, warn: t.warnBg, bad: t.badBg, info: t.infoBg } as const;
  return (
    <Card style={{ gap: 12 }}>
      <Head icon="target" title="Как это влияет на поступление" />
      {items.map((i) => (
        <View key={`${i.subject ?? ""}${i.title}`} style={[styles.insight, { backgroundColor: bg[i.tone], borderLeftColor: tone[i.tone] }]}>
          {i.subject ? <Txt v="tiny" style={{ color: tone[i.tone], textTransform: "uppercase", letterSpacing: 0.8 }}>{i.subject}</Txt> : null}
          <Txt v="title">{i.title}</Txt>
          <Txt v="small" color="muted">{i.text.join(" ")}</Txt>
        </View>
      ))}
      <Txt v="tiny" color="faint">Считает код по твоему профилю и подбору: сила профиля из 100 и метки вузов. Это не шанс поступления.</Txt>
    </Card>
  );
}

// ── Оценки по предметам ──

export function Subjects({ subjects, scale, source }: { subjects: DiarySubject[]; scale: GradeScale; source: Diary["source"] }) {
  const { t } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...subjects].sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0));
  const color = (g: number | null) => (g == null ? t.faint : to100(g, scale) >= 90 ? t.good : to100(g, scale) >= 70 ? t.ink : t.bad);
  return (
    <Card style={{ gap: 6 }}>
      <Head icon="chart" title="Оценки по предметам" />
      {!sorted.length ? <Txt v="small" color="muted">Оценок за период пока нет.</Txt> : null}
      {sorted.map((x, k) => {
        const on = open === x.subject;
        const pct = x.grade == null ? 0 : to100(x.grade, scale);
        return (
          <Animated.View key={x.subject} layout={LinearTransition.springify().damping(20)} style={[styles.subj, k > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
            <Press onPress={() => setOpen(on ? null : x.subject)} haptic="select" scale={0.98} accessibilityRole="button" accessibilityState={{ expanded: on }} style={styles.subjHead}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.wrapRow}>
                  <Txt v="title" style={{ flexShrink: 1 }}>{x.subject}</Txt>
                  {x.special ? <View style={[styles.tag, { backgroundColor: t.infoBg }]}><Txt v="tiny" color="accent">спецпредмет</Txt></View> : null}
                </View>
                <View style={[styles.bar, { backgroundColor: t.fill }]}>
                  <View style={{ width: `${pct}%`, height: "100%", borderRadius: 3, backgroundColor: color(x.grade) }} />
                </View>
                {x.parts.length ? <Txt v="tiny" color="faint" numberOfLines={on ? undefined : 1}>{x.parts.map((p) => `${p.name}: ${fmtNum(p.avg)}`).join(" · ")}</Txt> : null}
              </View>
              <Txt v="h2" style={{ color: color(x.grade), minWidth: 48, textAlign: "right" }}>{fmtNum(x.grade)}</Txt>
              <View style={{ transform: [{ rotate: on ? "180deg" : "0deg" }] }}><Glyph name="chevD" size={18} color={t.faint} /></View>
            </Press>
            {on ? (
              <Animated.View entering={FadeIn.duration(220)} style={{ gap: 12, paddingBottom: 12 }}>
                {x.parts.map((p) => (
                  <View key={p.name} style={{ gap: 6 }}>
                    <Txt v="tiny" color="muted" style={{ textTransform: "uppercase", letterSpacing: 0.6 }}>{`${p.name} · среднее ${fmtNum(p.avg)}`}</Txt>
                    <View style={styles.wrapRow}>
                      {p.marks.map((m, i) => (
                        <View key={i} style={[styles.markChip, { borderColor: t.line2 }]}>
                          <Txt v="title" style={{ color: color(m.value) }}>{String(m.value)}</Txt>
                          <Txt v="tiny" color="faint">{dayMonthShort(m.date)}</Txt>
                        </View>
                      ))}
                      {!p.marks.length ? <Txt v="tiny" color="faint">отметок нет</Txt> : null}
                    </View>
                  </View>
                ))}
                {source === "emis" && x.semesterRating != null ? (
                  <Txt v="tiny" color="faint">{`Рейтинг семестра в EMIS: ${x.semesterRating}. Пока нет итогового контроля, он неполный — оценка выше считается по текущему и промежуточному контролю.`}</Txt>
                ) : null}
                {!x.parts.length ? <Txt v="tiny" color="faint">Подробных отметок нет — только итог за период.</Txt> : null}
              </Animated.View>
            ) : null}
          </Animated.View>
        );
      })}
      <Press onPress={() => router.push("/profile")} haptic="select" style={{ paddingTop: 6 }}>
        <Txt v="tiny" color="faint">
          Оценки сохранены и в профиле: от них считаются GPA, сила профиля и подбор. <Txt v="tiny" color="accent">Изменить вручную — в профиле</Txt>
        </Txt>
      </Press>
    </Card>
  );
}

// ── Пропуски ──

export function Absences({ absences }: { absences: NonNullable<Diary["absences"]> }) {
  const { t } = useTheme();
  const by = new Map<string, number>();
  for (const a of absences.items) by.set(a.subject, (by.get(a.subject) ?? 0) + 1);
  const tone = absences.total >= 10 ? { fg: t.bad, bg: t.badBg } : absences.total ? { fg: t.warn, bg: t.warnBg } : { fg: t.good, bg: t.goodBg };
  return (
    <Card style={{ gap: 12 }}>
      <Head
        icon="door"
        title="Пропуски"
        right={
          <View style={[styles.pill, { backgroundColor: tone.bg }]}>
            {!absences.total ? <Glyph name="check" size={14} color={tone.fg} /> : null}
            <Txt v="small" style={{ color: tone.fg }}>{absences.total ? `${absences.total} за семестр` : "без пропусков"}</Txt>
          </View>
        }
      />
      {absences.total > 0 ? (
        <>
          <View style={styles.wrapRow}>
            {[...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <View key={k} style={[styles.absChip, { backgroundColor: t.fill }]}>
                <Txt v="small">{k}</Txt>
                <Txt v="small" style={{ color: tone.fg }}>{String(v)}</Txt>
              </View>
            ))}
          </View>
          {absences.items.length ? (
            <Txt v="tiny" color="faint">{`Последние: ${absences.items.slice(0, 6).map((a) => `${dayMonthShort(a.date)} — ${a.subject}`).join("; ")}`}</Txt>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  count: { minWidth: 30, height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  dateRow: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" },
  hwItem: { borderRadius: 14, borderLeftWidth: 3, padding: 12, gap: 4 },
  more: { minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  insight: { borderRadius: 14, borderLeftWidth: 4, paddingHorizontal: 14, paddingVertical: 12, gap: 3 },
  subj: { paddingTop: 2 },
  subjHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  bar: { height: 5, borderRadius: 3, overflow: "hidden", maxWidth: 220 },
  markChip: { minWidth: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5, alignItems: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  absChip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
});
