import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { toggleMark } from "@/lib/lessonNotes";
import { refreshCoins, useCoins } from "~/lib/coins";
import { S, go } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { hasQuiz, passed, saveNote, setWatched, topicLook, toneColors, useLessons } from "./model";
import { Notes } from "./Notes";
import { ProLock } from "./ProLock";
import { Quiz } from "./quiz/Quiz";
import { Summary } from "./Summary";
import { CalcSheet } from "~/features/calc";

// Урок: конспект для чтения, заметки, карточки урока, мини-тест с проверкой на сервере. Уроки Pro для Free — под замком.
// SAT Math — калькулятор уровня Desmos (страница сайта внутри приложения).

const toLessons = () => (router.canGoBack() ? router.back() : router.replace("/lessons" as Href));

export function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, synced, loading, lessons, courses, progress, notes, proLessons } = useLessons();
  const coins = useCoins();
  const [toast, setToast] = useState<{ id: number; text: string; coin: boolean } | null>(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const openCalc = () => setCalcOpen(true);
  const before = useRef<number | null>(null);
  const awaiting = useRef(false);

  useEffect(() => { if (!coins) void refreshCoins(); }, [coins]);
  useEffect(() => {
    if (!toast) return;
    const tm = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(tm);
  }, [toast]);
  // Тест сдан — сервер начислил монеты за урок (один раз на урок); показываем, сколько пришло.
  useEffect(() => {
    if (!awaiting.current || !coins) return;
    awaiting.current = false;
    const got = before.current != null
      ? coins.balance - before.current
      : coins.history.filter((h) => h.reason === "lesson" && Date.now() - Date.parse(h.at) < 120_000).reduce((s, h) => s + h.delta, 0);
    if (got > 0) setToast({ id: Date.now(), text: `+${got} UniCoins за урок`, coin: true });
  }, [coins]);

  const lesson = lessons.find((l) => l.id === id);
  const course = courses.find((c) => c.id === lesson?.courseId);

  if (!ready || !lesson || !course) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, gap: 16 }}>
          <BackRow label="Уроки" />
          {!ready || (!synced && loading) ? (
            <>
              <Skeleton w="50%" h={12} />
              <Skeleton w="85%" h={30} />
              <Card style={{ gap: 12 }}><Skeleton w="35%" h={20} /><Skeleton h={18} /><Skeleton h={18} /><Skeleton w="70%" h={18} /></Card>
            </>
          ) : (
            <Card style={{ gap: 10, alignItems: "flex-start" }}>
              <Txt v="h3">Такого урока нет</Txt>
              <Txt color="muted">Возможно, его переименовали или убрали. Все уроки — в списке курсов.</Txt>
              <Button title="К урокам" onPress={() => router.replace("/lessons" as Href)} style={{ alignSelf: "stretch" }} />
            </Card>
          )}
        </ScrollView>
      </View>
    );
  }

  const inCourse = lessons.filter((l) => l.courseId === lesson.courseId);
  const idx = inCourse.findIndex((l) => l.id === lesson.id);
  const next = inCourse[idx + 1];
  const p = progress[lesson.id];
  const isPassed = passed(lesson, progress);
  const locked = lesson.isPro && !proLessons;
  const note = notes[lesson.id];
  const saved = Boolean(note?.saved);
  const look = topicLook(course.topic);

  const toggleSaved = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void saveNote(lesson.id, notes, { saved: !saved }).then((ok) => setToast({ id: Date.now(), text: ok ? (saved ? "Урок убран из сохранённых" : "Урок сохранён — он в «Моих заметках»") : "Не сохранилось — проверь интернет", coin: false }));
  };
  const onPassed = () => {
    before.current = coins?.balance ?? null;
    awaiting.current = true;
    void refreshCoins();
  };

  return (
    <View style={{ flex: 1 }}>
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}>
        <View style={styles.topRow}>
          <BackRow label="Уроки" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {course.topic === "SAT Math" ? (
              <Press onPress={openCalc} haptic="select" accessibilityLabel="Калькулятор" style={[styles.iconBtn, { backgroundColor: t.fill, borderColor: t.line2 }]}>
                <Glyph name="calc" size={19} color={t.ink} />
              </Press>
            ) : null}
            <Press onPress={toggleSaved} haptic={false} accessibilityRole="button" accessibilityState={{ selected: saved }} accessibilityLabel={saved ? "Убрать из сохранённых" : "Сохранить урок"} style={[styles.iconBtn, { backgroundColor: saved ? t.infoBg : t.fill, borderColor: saved ? t.accent : t.line2 }]}>
              <Glyph name="bookmark" size={19} color={saved ? t.accent : t.ink} fill={saved ? t.accent : "none"} />
            </Press>
          </View>
        </View>

        <Animated.View entering={FadeInDown.duration(460)} style={{ gap: 10 }}>
          <View style={styles.eyebrowRow}>
            <LinearGradient colors={toneColors(look.tone, t)} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.topicBadge}>
              <Glyph name={look.glyph} size={15} color="#fff" width={2.2} />
            </LinearGradient>
            <Txt v="eyebrow" style={{ flex: 1 }}>{`${course.topic} · урок ${idx + 1} из ${inCourse.length}`}</Txt>
          </View>
          <Txt v="h2">{lesson.title}</Txt>
          <View style={styles.chips}>
            <Chip icon="clock" text={`${lesson.minutes} мин`} />
            {lesson.isPro ? <Chip icon={locked ? "lock" : "star"} text="Pro" tone="warn" /> : <Chip text="бесплатно" tone="good" />}
            {isPassed ? <Chip icon="check" text="засчитан" tone="good" /> : p?.quizScore != null ? <Chip text={`тест ${Math.round(p.quizScore * 100)}%`} /> : null}
          </View>
          <View style={styles.segs}>
            {inCourse.map((l, i) => (
              <View key={l.id} style={[styles.seg, { backgroundColor: passed(l, progress) ? t.good : i === idx ? t.acc : t.line2 }]} />
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(60).duration(460)}>
          {lesson.videoId ? (
            <Press onPress={() => WebBrowser.openBrowserAsync(`https://www.youtube.com/watch?v=${encodeURIComponent(lesson.videoId as string)}`).catch(() => {})} haptic="medium" style={[styles.video, { backgroundColor: t.surface, borderColor: t.line }]}>
              <LinearGradient colors={t.navy} style={styles.play}><Glyph name="play" size={22} color="#fff" fill="#fff" /></LinearGradient>
              <View style={{ flex: 1 }}>
                <Txt v="title">Смотреть видео урока</Txt>
                <Txt v="small" color="muted">Откроется в YouTube</Txt>
              </View>
            </Press>
          ) : (
            <View style={[styles.info, { backgroundColor: t.fill }]}>
              <Glyph name="video" size={18} color={t.accent} />
              <Txt v="small" color="muted" style={{ flex: 1 }}>Видео к этому уроку пока нет — всё главное в конспекте и мини-тесте.</Txt>
            </View>
          )}
        </Animated.View>

        {locked ? (
          <ProLock summary={lesson.summary} />
        ) : (
          <>
            <Animated.View entering={FadeInDown.delay(110).duration(460)}>
              <Summary
                points={lesson.summary}
                marks={note?.marks ?? []}
                onStar={(i) => void saveNote(lesson.id, notes, { marks: toggleMark(note, i) })}
                watched={Boolean(p?.watched)}
                onWatched={(v) => {
                  if (v) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                  void setWatched(lesson.id, v).then((ok) => { if (!ok) setToast({ id: Date.now(), text: "Не сохранилось — проверь интернет", coin: false }); });
                }}
              />
            </Animated.View>

            {course.topic === "SAT Math" ? (
              <Press onPress={openCalc} haptic="select" style={[styles.tool, { backgroundColor: t.surface, borderColor: t.line }]}>
                <View style={[styles.toolIcon, { backgroundColor: t.infoBg }]}><Glyph name="calc" size={20} color={t.accent} /></View>
                <View style={{ flex: 1 }}>
                  <Txt v="title">Калькулятор</Txt>
                  <Txt v="small" color="muted">Как в настоящем SAT: графики, таблицы, решение уравнений</Txt>
                </View>
                <Glyph name="chevR" size={18} color={t.faint} />
              </Press>
            ) : null}

            <Notes lessonId={lesson.id} title={lesson.title} course={course.title} summary={lesson.summary} note={note} all={notes} />

            {lesson.cards?.length ? (
              <Press onPress={() => router.push({ pathname: "/flashcards/[deck]", params: { deck: `lesson-${lesson.id}` } })} haptic="select" style={[styles.tool, { backgroundColor: t.surface, borderColor: t.line }]}>
                <View style={[styles.toolIcon, { backgroundColor: t.warnBg }]}><Glyph name="cards" size={20} color={t.acc} /></View>
                <View style={{ flex: 1 }}>
                  <Txt v="title">{`Карточки урока: ${lesson.cards.length}`}</Txt>
                  <Txt v="small" color="muted">Термины урока — в карточках с повторением по расписанию.</Txt>
                </View>
                <Glyph name="chevR" size={18} color={t.faint} />
              </Press>
            ) : null}

            {hasQuiz(lesson) ? (
              <Quiz lesson={lesson} courseTitle={course.title} watched={Boolean(p?.watched)} onPassed={onPassed} onReview={() => go(S.review)} />
            ) : null}
          </>
        )}

        <View style={{ gap: 12, marginTop: 4 }}>
          <View style={[styles.status, { backgroundColor: isPassed ? t.goodBg : t.fill }]}>
            <Glyph name={isPassed ? "checkCircle" : "target"} size={18} color={isPassed ? t.good : t.faint} />
            <Txt v="small" style={{ flex: 1, color: isPassed ? t.good : t.muted }}>{isPassed ? "Урок засчитан" : "Урок засчитывается при прочитанном конспекте и тесте от 60%"}</Txt>
          </View>
          {next ? (
            <Button title={`Следующий урок: ${next.title}`} onPress={() => router.replace(`/lessons/${next.id}` as Href)} icon={<Glyph name="arrow" size={18} color={t.onCta} />} />
          ) : (
            <Button kind="ghost" title="Все уроки" onPress={toLessons} />
          )}
        </View>
      </ScrollView>

      {toast ? (
        <Animated.View key={toast.id} entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown.duration(220)} pointerEvents="none" style={[styles.toast, { bottom: ins.bottom + 20, backgroundColor: t.dark ? t.surface2 : t.navy[1], borderColor: t.line2 }]}>
          {toast.coin ? <Image source={require("../../../assets/renders/coin.webp")} style={{ width: 30, height: 33 }} contentFit="contain" /> : null}
          <Txt v="small" color="white" style={{ flexShrink: 1 }}>{toast.text}</Txt>
        </Animated.View>
      ) : null}
    </KeyboardAvoidingView>
    <CalcSheet open={calcOpen} onClose={() => setCalcOpen(false)} />
    </View>
  );
}

function BackRow({ label }: { label: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={toLessons} haptic="select" style={styles.back} accessibilityLabel="Назад">
      <Icon name="back" size={20} color={t.accent} />
      <Txt v="small" color="accent">{label}</Txt>
    </Press>
  );
}

function Chip({ text, icon, tone }: { text: string; icon?: "clock" | "lock" | "star" | "check"; tone?: "good" | "warn" }) {
  const { t } = useTheme();
  const fg = tone === "good" ? t.good : tone === "warn" ? t.acc : t.muted;
  const bg = tone === "good" ? t.goodBg : tone === "warn" ? t.warnBg : t.fill;
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {icon ? <Glyph name={icon} size={13} color={fg} width={2.2} /> : null}
      <Txt v="tiny" style={{ color: fg }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingRight: 12 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  topicBadge: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  segs: { flexDirection: "row", gap: 4, marginTop: 2 },
  seg: { flex: 1, height: 5, borderRadius: 3 },
  video: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, borderWidth: 1, padding: 14 },
  play: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  info: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  tool: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 22, borderWidth: 1, padding: 14 },
  toolIcon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  status: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  toast: { position: "absolute", left: 18, right: 18, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, borderWidth: 1, shadowColor: "#050a24", shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
});
