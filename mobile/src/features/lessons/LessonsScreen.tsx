import { trf } from "~/i18n";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { Fragment, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Course, Lesson } from "@/lib/content/lessons";
import { hasContent, type LessonNotes } from "@/lib/lessonNotes";
import { dueCards } from "@/lib/reviewCards";
import { refresh } from "~/lib/data";
import { S, go } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Floating, Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph, type LessonGlyph } from "./glyphs";
import { passed, recommended, topicLook, toneColors, useLessons, type Progress } from "./model";

// Уроки: короткие курсы по слабым темам. Урок засчитан, когда конспект прочитан и тест сдан от 60% (lessonPassed).
// Сверху — общий прогресс и «Продолжить», ниже — уроки по слабым темам последнего мока и курсы с уроками.

const TOPICS = ["all", "SAT Math", "SAT Reading & Writing", "IELTS", "Эссе и гранты"] as const;
const open = (l: Lesson) => router.push(`/lessons/${l.id}` as Href);

export function LessonsScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, lessons, courses, progress, notes, cards, mocks, proLessons } = useLessons();
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>("all");
  const [pulling, setPulling] = useState(false);
  const rec = useMemo(() => recommended(lessons, mocks), [lessons, mocks]);
  const locked = (l: Lesson) => l.isPro && !proLessons;
  const done = lessons.filter((l) => passed(l, progress)).length;
  // Продолжить: начатый и не засчитанный урок, иначе первый не засчитанный — из открытых.
  const nextUp = lessons.find((l) => !locked(l) && !passed(l, progress) && progress[l.id]) ?? lessons.find((l) => !locked(l) && !passed(l, progress));
  const shown = courses.filter((c) => topic === "all" || c.topic === topic);
  const notesCount = lessons.filter((l) => hasContent(notes[l.id])).length;
  const due = dueCards(cards).length;

  const onRefresh = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };

  const tools = (
    <Animated.View entering={FadeInDown.delay(200).duration(480)} style={styles.tools}>
      <Tool icon="refresh" tone="blue" title="Повторение ошибок" sub={due ? `${due} к повторению` : "Карточки из ошибок"} onPress={() => go(S.review)} />
      <Tool icon="cards" tone="orange" title="Флеш-карточки" sub="Слова и формулы" onPress={() => go(S.flash)} />
      <Tool icon="note" tone="blue" title={notesCount ? `Заметки: ${notesCount}` : "Мои заметки"} sub="Конспекты и звёздочки" onPress={() => router.push("/lessons/notes" as Href)} />
    </Animated.View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); void onRefresh(); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <Press onPress={() => (router.canGoBack() ? router.back() : router.replace("/" as Href))} haptic="select" style={styles.back} accessibilityLabel="Назад">
          <Icon name="back" size={20} color={t.accent} /><Txt v="small" color="accent">Назад</Txt>
        </Press>

        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">Уроки</Txt>
          <Txt v="h1">Короткие уроки по <Txt v="h1" serif style={{ color: t.accent }}>слабым темам</Txt></Txt>
          <Txt v="small" color="muted">5–15 минут на урок и мини-тест из того же банка, что и моки. Урок засчитан, когда конспект прочитан и тест сдан от 60%.</Txt>
        </Animated.View>

        {!ready ? (
          <>
            <Card enamel="navy" style={{ gap: 12 }}><Skeleton w="35%" h={12} /><Skeleton w="50%" h={44} /><Skeleton h={10} /><Skeleton h={54} r={16} /></Card>
            {[0, 1].map((i) => <Card key={i} style={{ gap: 10 }}><Skeleton w="55%" h={20} /><Skeleton h={14} /><Skeleton h={64} r={18} /><Skeleton h={64} r={18} /></Card>)}
          </>
        ) : (
          <>
            <Animated.View entering={FadeInDown.delay(60).duration(500)}>
              <Hero done={done} total={lessons.length} courses={courses} lessons={lessons} progress={progress} next={nextUp} />
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(110).duration(480)}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={styles.chips}>
                {TOPICS.map((x) => (
                  <Press key={x} onPress={() => setTopic(x)} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ selected: topic === x }} style={[styles.chip, topic === x ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
                    <Txt v="small" style={{ color: topic === x ? t.bg : t.muted }}>{x === "all" ? "Все темы" : x}</Txt>
                  </Press>
                ))}
              </ScrollView>
            </Animated.View>

            {rec.length > 0 ? (
              <Animated.View entering={FadeInDown.delay(150).duration(480)}>
                <Card enamel="blue" style={{ gap: 12 }}>
                  <View style={{ gap: 3 }}>
                    <Txt v="h3" color="white">Тебе нужны эти уроки</Txt>
                    <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>По темам с низкой точностью в последнем моке.</Txt>
                  </View>
                  {rec.map((l) => (
                    <Press key={l.id} onPress={() => open(l)} haptic="select" scale={0.98} style={styles.recRow}>
                      <View style={{ flex: 1 }}>
                        <Txt v="title" color="white">{l.title}</Txt>
                        <Txt v="tiny" style={{ color: "rgba(255,255,255,0.75)" }}>{locked(l) ? `${l.minutes} мин · Pro` : `${l.minutes} мин`}</Txt>
                      </View>
                      {locked(l) ? <Glyph name="lock" size={17} color="rgba(255,255,255,0.8)" /> : <Glyph name="chevR" size={18} color="rgba(255,255,255,0.8)" />}
                    </Press>
                  ))}
                </Card>
              </Animated.View>
            ) : null}

            {shown.map((c, ci) => (
              <Fragment key={c.id}>
                <Animated.View entering={FadeInDown.delay(170 + Math.min(ci, 4) * 70).duration(480)} layout={LinearTransition.springify().damping(18)}>
                  <CourseCard course={c} lessons={lessons.filter((l) => l.courseId === c.id)} progress={progress} notes={notes} locked={locked} />
                </Animated.View>
                {ci === 0 ? tools : null}
              </Fragment>
            ))}
            {!shown.length ? tools : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Hero({ done, total, courses, lessons, progress, next }: { done: number; total: number; courses: Course[]; lessons: Lesson[]; progress: Progress; next?: Lesson }) {
  const { t } = useTheme();
  return (
    <Card enamel="navy" style={{ gap: 14 }}>
      <View style={styles.heroArt} pointerEvents="none">
        <Floating source={require("../../../assets/renders/plane.webp")} w={110} h={74} amp={7} />
      </View>
      <Txt v="eyebrow" style={{ color: "#a9bcff" }}>Твой прогресс</Txt>
      <View style={{ marginTop: -6 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <Txt v="num" color="white">{String(done)}</Txt>
          <Txt v="h3" style={{ color: "rgba(255,255,255,0.72)", marginBottom: 7 }}>{`из ${total}`}</Txt>
        </View>
        <Txt v="small" style={{ color: "rgba(255,255,255,0.72)" }}>уроков засчитано</Txt>
      </View>
      <View style={{ gap: 9 }}>
        {courses.map((c) => {
          const ls = lessons.filter((l) => l.courseId === c.id);
          if (!ls.length) return null;
          const n = ls.filter((l) => passed(l, progress)).length;
          return (
            <View key={c.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Txt v="tiny" style={{ color: "rgba(255,255,255,0.75)" }} numberOfLines={1}>{c.title}</Txt>
                <Txt v="tiny" style={{ color: "rgba(255,255,255,0.75)" }}>{`${n} из ${ls.length}`}</Txt>
              </View>
              <View style={styles.heroSegs}>
                {ls.map((l) => <View key={l.id} style={[styles.heroSeg, { backgroundColor: passed(l, progress) ? "#6fd394" : progress[l.id] ? t.acc : "rgba(255,255,255,0.14)" }]} />)}
              </View>
            </View>
          );
        })}
      </View>
      {next ? (
        <Button title={progress[next.id] ? `Продолжить: ${next.title}` : `Начать: ${next.title}`} onPress={() => open(next)} icon={<Glyph name="play" size={16} color={t.onCta} fill={t.onCta} />} />
      ) : (
        <Txt v="small" style={{ color: "rgba(255,255,255,0.82)" }}>Все открытые уроки засчитаны. Повтори ошибки в карточках — так знания держатся дольше.</Txt>
      )}
    </Card>
  );
}

function CourseCard({ course, lessons, progress, notes, locked }: { course: Course; lessons: Lesson[]; progress: Progress; notes: LessonNotes; locked: (l: Lesson) => boolean }) {
  const { t } = useTheme();
  const look = topicLook(course.topic);
  const n = lessons.filter((l) => passed(l, progress)).length;
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.courseHead}>
        <LinearGradient colors={toneColors(look.tone, t)} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.courseBadge}>
          <View style={styles.rim} />
          <Glyph name={look.glyph} size={22} color="#fff" width={2.1} />
        </LinearGradient>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="h3">{course.title}</Txt>
          <Txt v="tiny" color="faint" noTranslate>{`${trf("Пройдено # из #", n, lessons.length)} · ${course.language === "ru" ? "русский" : "oʻzbekcha"}`}</Txt>
        </View>
      </View>
      <Txt v="small" color="muted">{course.description}</Txt>
      <View style={styles.segs}>
        {lessons.map((l) => <View key={l.id} style={[styles.seg, { backgroundColor: passed(l, progress) ? t.good : progress[l.id] ? t.acc : t.line2 }]} />)}
      </View>
      <View style={{ gap: 8 }}>
        {lessons.map((l, i) => <LessonRow key={l.id} l={l} n={i + 1} p={progress[l.id]} done={passed(l, progress)} closed={locked(l)} notes={notes} />)}
      </View>
    </Card>
  );
}

function LessonRow({ l, n, p, done, closed, notes }: { l: Lesson; n: number; p?: Progress[string]; done: boolean; closed: boolean; notes: LessonNotes }) {
  const { t } = useTheme();
  const note = notes[l.id];
  return (
    <Press onPress={() => open(l)} haptic="select" scale={0.98} accessibilityRole="button" style={[styles.row, { backgroundColor: t.fill, borderColor: done ? t.good : "transparent" }]}>
      <View style={[styles.state, { backgroundColor: done ? t.good : closed ? t.surface : t.infoBg }]}>
        {done ? <Glyph name="check" size={18} color="#fff" width={2.6} /> : closed ? <Glyph name="lock" size={17} color={t.faint} /> : <Txt v="title" color="accent">{String(n)}</Txt>}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="title">{l.title}</Txt>
        <View style={styles.meta}>
          <Txt v="tiny" color="faint">{`${l.minutes} мин`}</Txt>
          {closed ? <Meta text="Pro" color={t.acc} icon="lock" /> : !l.isPro ? <Txt v="tiny" color="faint">бесплатно</Txt> : null}
          {p?.quizScore != null ? <Meta text={`тест ${Math.round(p.quizScore * 100)}%`} color={p.quizScore >= 0.6 ? t.good : t.warn} /> : null}
          {note?.saved ? <Meta text="сохранён" color={t.accent} icon="bookmark" /> : null}
          {note?.text.trim() ? <Meta text="заметка" color={t.muted} icon="note" /> : null}
        </View>
      </View>
      <Glyph name="chevR" size={18} color={t.faint} />
    </Press>
  );
}

function Meta({ text, color, icon }: { text: string; color: string; icon?: LessonGlyph }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
      {icon ? <Glyph name={icon} size={12} color={color} width={2.2} /> : null}
      <Txt v="tiny" style={{ color }}>{text}</Txt>
    </View>
  );
}

function Tool({ icon, tone, title, sub, onPress }: { icon: LessonGlyph; tone: "blue" | "orange"; title: string; sub: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.96} style={[styles.tool, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
      <LinearGradient colors={toneColors(tone, t)} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.toolIcon}>
        <Glyph name={icon} size={18} color="#fff" width={2.1} />
      </LinearGradient>
      <Txt v="small" numberOfLines={2}>{title}</Txt>
      <Txt v="tiny" color="faint" numberOfLines={2}>{sub}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingRight: 12, alignSelf: "flex-start" },
  chips: { paddingHorizontal: 18, gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  heroArt: { position: "absolute", right: 6, top: 4, opacity: 0.95 },
  heroSegs: { flexDirection: "row", gap: 3 },
  heroSeg: { flex: 1, height: 6, borderRadius: 3 },
  recRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "rgba(255,255,255,0.12)" },
  courseHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  courseBadge: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.3)" },
  segs: { flexDirection: "row", gap: 4 },
  seg: { flex: 1, height: 5, borderRadius: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 66, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 10 },
  state: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 2 },
  tools: { flexDirection: "row", gap: 10 },
  tool: { flex: 1, borderRadius: 20, borderWidth: 1, padding: 12, gap: 6, minHeight: 118 },
  toolIcon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
});
