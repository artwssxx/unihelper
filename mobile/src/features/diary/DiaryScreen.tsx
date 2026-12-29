import * as Haptics from "expo-haptics";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { diaryInsights, gpaLabel, homeworkAhead, SOURCE_NAME, todayIso, type Diary } from "@/lib/diary";
import { fmtNum } from "@/lib/format";
import { gradesSummary, to100 } from "@/lib/grades";
import { profileMajors } from "@/lib/profileConst";
import { profileGpa100 } from "@/lib/scoring/strength";
import { refresh } from "~/lib/data";
import { openSchoolConnect } from "~/features/school/ConnectSheet";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Connect } from "./Connect";
import { agoText } from "./dates";
import { Glyph } from "./glyphs";
import { GpaHero, type Tile } from "./GpaHero";
import { useDiaryAuto, useDiaryData, type AutoState } from "./model";
import { Schedule } from "./Schedule";
import { Absences, Homework, Insights, Subjects } from "./Sections";

// Дневник: GPA с оценкой, расписание на любой день, домашка, разбор «как это влияет на поступление»,
// оценки по предметам и пропуски — из снимка eMaktab/EMIS в аккаунте. Подключение и повторный вход — на сайте.

const connectOnSite = () => openSchoolConnect(undefined, { after: "save" });

export function DiaryScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { ready, diary, profile, programs } = useDiaryData();
  const auto = useDiaryAuto(diary);
  const [pulling, setPulling] = useState(false);
  const today = todayIso();

  // Вернулись с сайта (подключали дневник или входили снова) — подтягиваем аккаунт; сайт мог сохранить чуть позже.
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void refresh();
    const id = setTimeout(() => void refresh(), 4000);
    return () => clearTimeout(id);
  }, []));

  const onRefresh = async () => {
    setPulling(true);
    await refresh();
    if (diary?.auto) await auto.refreshNow();
    setPulling(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); void onRefresh(); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.topRow}>
          <Press onPress={() => (router.canGoBack() ? router.back() : router.replace("/" as Href))} haptic="select" style={styles.back} accessibilityLabel="Назад">
            <Icon name="back" size={20} color={t.accent} /><Txt v="small" color="accent">Назад</Txt>
          </Press>
          {diary ? <SyncButton state={auto.state} enabled={Boolean(diary.auto)} onPress={() => void auto.refreshNow()} /> : null}
        </View>

        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">{diary ? `Дневник · ${SOURCE_NAME[diary.source]}` : "Дневник"}</Txt>
          <Txt v="h1">Оценки, расписание и <Txt v="h1" serif style={{ color: t.accent }}>домашка</Txt></Txt>
          <Txt v="small" color="muted">Всё из eMaktab или EMIS в одном месте — и сразу видно, как оценки влияют на поступление и что подтянуть.</Txt>
        </Animated.View>

        {!ready ? (
          <>
            <Card enamel="navy" style={{ gap: 12 }}><Skeleton w="30%" h={12} /><Skeleton w="45%" h={48} /><Skeleton h={60} /></Card>
            <Card style={{ gap: 10 }}><Skeleton w="40%" h={18} /><Skeleton h={70} /><Skeleton h={60} /></Card>
          </>
        ) : !profile ? (
          <Animated.View entering={FadeInDown.delay(80).duration(480)}>
            <Card enamel="navy" style={{ gap: 12 }}>
              <Txt v="h3" color="white">Сначала анкета</Txt>
              <Txt style={{ color: "rgba(255,255,255,0.8)" }}>Дневник показывает оценки и их влияние на поступление по твоему профилю — заполни анкету, это пара минут.</Txt>
              <Button title="Заполнить анкету" onPress={() => router.push("/quiz" as Href)} />
            </Card>
          </Animated.View>
        ) : !diary ? (
          <Connect onConnect={connectOnSite} />
        ) : (
          <DiaryBody diary={diary} profile={profile} programs={programs} today={today} auto={auto} />
        )}
      </ScrollView>
    </View>
  );
}

type Auto = ReturnType<typeof useDiaryAuto>;
type Data = ReturnType<typeof useDiaryData>;

function DiaryBody({ diary, profile, programs, today, auto }: { diary: Diary; profile: NonNullable<Data["profile"]>; programs: Data["programs"]; today: string; auto: Auto }) {
  const s = gradesSummary(profile.grades, profileMajors(profile));
  const g100 = profileGpa100(profile);
  const lab = g100 != null ? gpaLabel(g100) : null;
  const insights = useMemo(() => diaryInsights(profile, programs, diary), [profile, programs, diary]);
  const scale = s?.scale ?? 5;
  const graded = diary.subjects.filter((x) => x.grade != null).sort((a, b) => (b.grade as number) - (a.grade as number));
  const best = graded[0];
  const worst = graded.length > 1 ? graded[graded.length - 1] : null;
  const hwWeek = homeworkAhead(diary, today);
  const tiles: Tile[] = [
    { label: "Сильнейший предмет", value: best ? fmtNum(best.grade) : "—", sub: best?.subject, tone: best ? "good" : undefined },
    { label: "Подтянуть", value: worst ? fmtNum(worst.grade) : "—", sub: worst?.subject, tone: worst && to100(worst.grade as number, scale) < 80 ? "warn" : undefined },
    { label: "Пропуски", value: diary.absences ? String(diary.absences.total) : "—", sub: diary.absences ? "за семестр" : "нет данных", tone: diary.absences && diary.absences.total >= 10 ? "warn" : undefined },
    { label: "Домашка на неделю", value: String(hwWeek), sub: "заданий на 7 дней" },
  ];
  const d = (i: number) => FadeInDown.delay(60 + i * 70).duration(480);
  return (
    <>
      <Animated.View entering={d(0)}>
        <GpaHero gpa={s?.average ?? null} scale={scale} g100={g100} tone={lab?.tone ?? null} label={lab?.label ?? null} hint={lab?.hint ?? null} source={SOURCE_NAME[diary.source]} tiles={tiles} />
      </Animated.View>
      <Animated.View entering={d(1)}><SyncCard diary={diary} auto={auto} /></Animated.View>
      <Animated.View entering={d(2)}><Schedule diary={diary} today={today} /></Animated.View>
      <Animated.View entering={d(3)}><Homework diary={diary} today={today} /></Animated.View>
      <Animated.View entering={d(4)}><Insights items={insights} /></Animated.View>
      <Animated.View entering={d(5)}><Subjects subjects={diary.subjects} scale={scale} source={diary.source} /></Animated.View>
      {diary.absences ? <Animated.View entering={d(6)}><Absences absences={diary.absences} /></Animated.View> : null}
      <Animated.View entering={d(7)}><Settings diary={diary} auto={auto} /></Animated.View>
    </>
  );
}

/** Кнопка «Обновить» в шапке: крутится, пока идёт обновление; без автообновления — ведёт на сайт войти снова. */
function SyncButton({ state, enabled, onPress }: { state: AutoState; enabled: boolean; onPress: () => void }) {
  const { t } = useTheme();
  const r = useSharedValue(0);
  const busy = state === "refreshing";
  useEffect(() => {
    if (busy) r.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false);
    else { cancelAnimation(r); r.value = withTiming(0, { duration: 200 }); }
  }, [busy, r]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Press onPress={enabled ? onPress : connectOnSite} disabled={busy} haptic="select" accessibilityLabel="Обновить дневник" style={[styles.sync, { backgroundColor: t.fill, borderColor: t.line2 }]}>
      <Animated.View style={spin}><Glyph name="refresh" size={17} color={t.ink} /></Animated.View>
      <Txt v="small">{busy ? "Обновляем…" : "Обновить"}</Txt>
    </Press>
  );
}

function SyncCard({ diary, auto }: { diary: Diary; auto: Auto }) {
  const { t } = useTheme();
  const src = SOURCE_NAME[diary.source];
  const st = auto.state;
  const status =
    st === "refreshing" ? "Обновляем дневник…"
      : st === "expired" ? `Сессия ${src} закончилась — войди снова, чтобы дневник обновлялся сам.`
        : st === "error" ? auto.message || "Не получилось обновить — попробуй позже."
          : st === "done" ? "Дневник обновлён."
            : diary.auto ? "Обновляется автоматически, когда открываешь приложение."
              : "Автообновление выключено — чтобы обновить, войди в дневник на сайте.";
  const tone = st === "expired" || st === "error" ? t.warn : diary.auto ? t.good : t.faint;
  const needLogin = st === "expired" || !diary.auto;
  return (
    <Card style={{ gap: 12, paddingVertical: 14 }}>
      <View style={styles.syncRow}>
        <View style={[styles.statusDot, { backgroundColor: tone }]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="small">{[`Из ${src}`, diary.period, `обновлено ${agoText(diary.fetchedAt)}`].filter(Boolean).join(" · ")}</Txt>
          <Animated.View key={`${st}${diary.auto}`} entering={FadeIn.duration(220)}>
            <Txt v="tiny" style={{ color: st === "expired" || st === "error" ? t.warn : t.faint }}>{status}</Txt>
          </Animated.View>
        </View>
      </View>
      {needLogin ? (
        <Button kind="ghost" title={st === "expired" ? "Войти снова" : "Обновить данные"} onPress={() => openSchoolConnect(diary.source, { after: "save" })} icon={<Glyph name="refresh" size={17} color={t.ink} />} />
      ) : null}
    </Card>
  );
}

function Settings({ diary, auto }: { diary: Diary; auto: Auto }) {
  const { t } = useTheme();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState<"auto" | "off" | null>(null);
  const [failed, setFailed] = useState(false);
  const run = async (kind: "auto" | "off") => {
    setBusy(kind);
    setFailed(false);
    const ok = kind === "auto" ? await auto.disableAuto() : await auto.disconnect();
    setBusy(null);
    setAsk(false);
    if (!ok) setFailed(true);
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  };
  return (
    <Card style={{ gap: 10 }}>
      <Txt v="eyebrow">Настройки дневника</Txt>
      {diary.auto ? (
        <Press onPress={() => void run("auto")} disabled={busy != null} haptic="select" style={styles.setRow}>
          <Glyph name="bolt" size={18} color={t.muted} />
          <View style={{ flex: 1 }}>
            <Txt v="title">{busy === "auto" ? "Выключаем…" : "Выключить автообновление"}</Txt>
            <Txt v="tiny" color="faint">Сервер удалит сохранённую сессию. Пароль UniHelper не хранит.</Txt>
          </View>
        </Press>
      ) : null}
      {!ask ? (
        <Press onPress={() => setAsk(true)} disabled={busy != null} haptic="select" style={styles.setRow}>
          <Glyph name="unlink" size={18} color={t.bad} />
          <View style={{ flex: 1 }}>
            <Txt v="title" style={{ color: t.bad }}>Отключить дневник</Txt>
            <Txt v="tiny" color="faint">Расписание и домашка исчезнут, оценки в профиле останутся.</Txt>
          </View>
        </Press>
      ) : (
        <Animated.View entering={FadeIn.duration(200)} style={[styles.confirm, { backgroundColor: t.badBg }]}>
          <Txt v="title">Отключить дневник?</Txt>
          <Txt v="small" color="muted">Расписание и домашка исчезнут, оценки в профиле останутся. Подключить снова можно в любой момент.</Txt>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Press onPress={() => setAsk(false)} haptic="select" style={[styles.cBtn, { backgroundColor: t.surface, borderColor: t.line2 }]}><Txt v="small">Отмена</Txt></Press>
            <Press onPress={() => void run("off")} haptic="medium" disabled={busy != null} style={[styles.cBtn, { backgroundColor: t.bad, borderColor: t.bad }]}>
              <Txt v="small" color="white">{busy === "off" ? "Отключаем…" : "Отключить"}</Txt>
            </Press>
          </View>
        </Animated.View>
      )}
      {failed ? <Txt v="tiny" style={{ color: t.bad }}>Не сохранилось — проверь интернет и попробуй ещё раз.</Txt> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingRight: 12 },
  sync: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  syncRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  statusDot: { width: 9, height: 9, borderRadius: 5, marginTop: 5 },
  setRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 },
  confirm: { borderRadius: 16, padding: 14, gap: 10 },
  cBtn: { flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
