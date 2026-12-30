import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Vibration, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import {
  BREAK_RANGE, clock, elapsedMs, FOCUS_RANGE, fmtMinutes, isSubject, isWaiting, liveMinutes, phaseLength, POMODORO, remainingMs,
  studyStats, SUBJECT_LABEL, SUBJECTS, tashDay, type StudySession, type Subject, type TimerEvent, type TimerMode,
} from "@/lib/studyTimer";
import { refresh, useData } from "~/lib/data";
import { askReminderPermission, reminderPermission } from "~/lib/reminders";
import { tr, trf, useLang } from "~/i18n";
import { fmtDate, weekdayShort } from "~/i18n/dates";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { BackButton } from "~/ui/BackButton";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { removeSession, sessionsOf, timer, useStudyTimer } from "./store";

// Таймер учёбы — как /timer сайта: секундомер или помидоро (25/5, 50/10 или свои длины), предмет занятия,
// статистика по дням Ташкента (сегодня, неделя, серия, 7 дней, предметы за неделю) и последние занятия.
// Таймер идёт и при закрытом приложении (моменты времени, не тики); конец фазы — уведомлением. Монет за время нет.

const TZ = "Asia/Tashkent";
const PREFS = "uh-study-prefs";
const PRESETS = [{ focus: 25, rest: 5 }, { focus: 50, rest: 10 }];
const MIN = 60_000;
type Prefs = { mode: TimerMode; subject: Subject; focusMin: number; breakMin: number };
const DEFAULT: Prefs = { mode: "pomodoro", subject: "sat-math", focusMin: POMODORO.focusMin, breakMin: POMODORO.breakMin };
const clampTo = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, n));

/** Конец фазы, пока экран открыт: вибрация и отклик. */
function signal() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  Vibration.vibrate([0, 180, 80, 180]);
}

export function TimerScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  useLang(); // подписи и дни недели — на языке приложения
  const { me } = useData();
  const [note, setNote] = useState("");
  const [pulling, setPulling] = useState(false);
  const onEvent = useCallback((e: TimerEvent) => {
    signal();
    setNote(e === "focus_done" ? "Помидор готов — занятие записано. Перерыв!" : e === "break_done" ? "Перерыв закончился. Начнём следующий помидор?" : "Секундомер шёл 6 часов — остановили и записали 6 ч.");
  }, []);
  const { state: cur, ready, now } = useStudyTimer(onEvent);

  // Последние настройки (режим, предмет, длины) — на телефоне: следующий запуск в одно нажатие.
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT);
  useEffect(() => {
    AsyncStorage.getItem(PREFS).then((raw) => {
      if (!raw) return;
      const p = JSON.parse(raw) as Partial<Prefs>;
      setPrefs({
        mode: p.mode === "stopwatch" ? "stopwatch" : "pomodoro",
        subject: isSubject(p.subject) ? p.subject : DEFAULT.subject,
        focusMin: clampTo(Number(p.focusMin) || DEFAULT.focusMin, FOCUS_RANGE),
        breakMin: clampTo(Number(p.breakMin) || DEFAULT.breakMin, BREAK_RANGE),
      });
    }).catch(() => {});
  }, []);
  const setPref = (p: Partial<Prefs>) => setPrefs((x) => {
    const next = { ...x, ...p };
    AsyncStorage.setItem(PREFS, JSON.stringify(next)).catch(() => {});
    return next;
  });

  const sessions = useMemo(() => sessionsOf(me?.data), [me]);
  const live = cur ? { subject: cur.subject, min: liveMinutes(cur, now) } : null;
  const stats = studyStats(sessions, now, live);

  const waiting = isWaiting(cur);
  const shown = !cur ? (prefs.mode === "pomodoro" ? prefs.focusMin * MIN : 0) : cur.mode === "pomodoro" ? (waiting ? cur.focusMin * MIN : remainingMs(cur, now)) : elapsedMs(cur, now);
  const share = cur && cur.mode === "pomodoro" && !waiting ? Math.min(1, elapsedMs(cur, now) / phaseLength(cur)) : 0;
  const phase = !cur
    ? prefs.mode === "pomodoro" ? "Помидоро" : "Секундомер"
    : cur.mode === "stopwatch" ? "Секундомер" : waiting ? "Перерыв закончился" : cur.phase === "break" ? "Перерыв" : trf("Фокус · помидор #", cur.rounds + 1);
  const subj = cur?.subject ?? prefs.subject;
  const paused = Boolean(cur && !waiting && cur.runningSince == null);

  const start = async () => {
    setNote("");
    timer.start(prefs.mode, prefs.subject, { focusMin: prefs.focusMin, breakMin: prefs.breakMin });
    // Сигнал конца помидора, когда приложение закрыто, — уведомлением: спрашиваем разрешение при первом запуске.
    if (prefs.mode === "pomodoro" && (await reminderPermission()) === "undetermined" && (await askReminderPermission())) timer.resyncAlerts();
  };
  const stop = () => {
    if (cur) setPref({ mode: cur.mode, subject: cur.subject, focusMin: cur.focusMin, breakMin: cur.breakMin });
    setNote("");
    timer.stop();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  const pickSubject = (s: Subject) => (cur ? timer.setSubject(s) : setPref({ subject: s }));

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <BackButton fallback={"/more" as Href} />
        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">Учёба</Txt>
          <Txt v="h1">Таймер <Txt v="h1" serif style={{ color: t.acc }}>учёбы</Txt></Txt>
          <Txt v="small" color="muted">Засекай, сколько занимаешься: секундомер или помидоро — 25 минут фокуса и 5 минут отдыха. Видно, сколько учишься каждый день и по каким предметам.</Txt>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).duration(480)}>
          <Card style={{ gap: 18 }}>
            {!cur && ready && (
              <Segmented<TimerMode> items={[{ key: "pomodoro", label: "Помидоро" }, { key: "stopwatch", label: "Секундомер" }]} value={prefs.mode} onChange={(mode) => setPref({ mode })} />
            )}

            <View style={{ alignItems: "center", gap: 10 }}>
              {ready ? (
                <TimerRing share={share} brk={cur?.phase === "break"}>
                  <Txt v="eyebrow" color="faint">{phase}</Txt>
                  <Txt noTranslate accessibilityRole="timer" style={[styles.clock, { color: t.ink }]}>{clock(shown)}</Txt>
                  <Txt v="small" color="muted">{SUBJECT_LABEL[subj]}</Txt>
                  {paused && <Txt v="tiny" color="accent">пауза</Txt>}
                </TimerRing>
              ) : (
                <Skeleton w={236} h={236} r={118} />
              )}
              {note ? (
                <Animated.View entering={FadeIn.duration(300)} style={[styles.note, { backgroundColor: t.infoBg }]}>
                  <Icon name="check" size={16} color={t.accent} />
                  <Txt v="small" style={{ flex: 1, color: t.ink }} accessibilityLiveRegion="polite">{note}</Txt>
                </Animated.View>
              ) : null}
            </View>

            <View style={{ gap: 10 }}>
              <Txt v="eyebrow" color="faint">Что учишь</Txt>
              <View style={styles.wrap} accessibilityRole="radiogroup">
                {SUBJECTS.map((s) => <Pill key={s} on={subj === s} onPress={() => pickSubject(s)}>{SUBJECT_LABEL[s]}</Pill>)}
              </View>
            </View>

            {!cur && prefs.mode === "pomodoro" && (
              <Animated.View entering={FadeIn.duration(250)} layout={LinearTransition} style={{ gap: 12 }}>
                <View style={styles.wrap}>
                  {PRESETS.map((p) => (
                    <Pill key={p.focus} on={prefs.focusMin === p.focus && prefs.breakMin === p.rest} onPress={() => setPref({ focusMin: p.focus, breakMin: p.rest })}>
                      {`${p.focus} / ${p.rest} мин`}
                    </Pill>
                  ))}
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Stepper label="Фокус, мин" value={prefs.focusMin} step={5} range={FOCUS_RANGE} onChange={(focusMin) => setPref({ focusMin })} />
                  <Stepper label="Перерыв, мин" value={prefs.breakMin} step={1} range={BREAK_RANGE} onChange={(breakMin) => setPref({ breakMin })} />
                </View>
              </Animated.View>
            )}

            <View style={{ gap: 10 }}>
              {!cur && <Button title="Начать" onPress={() => void start()} disabled={!ready} icon={<Icon name="timer" size={19} color={t.onCta} />} />}
              {cur && waiting && <Button title="Следующий помидор" onPress={() => { setNote(""); timer.next(); }} />}
              {cur && !waiting && cur.runningSince != null && <Button title="Пауза" onPress={() => timer.pause()} />}
              {cur && paused && <Button title="Продолжить" onPress={() => timer.resume()} />}
              <View style={{ flexDirection: "row", gap: 10 }}>
                {cur && cur.mode === "pomodoro" && cur.phase === "break" && !waiting && (
                  <Button kind="ghost" title="Пропустить перерыв" style={{ flex: 1 }} onPress={() => { setNote(""); timer.next(); }} />
                )}
                {cur && (
                  <Button kind="ghost" style={{ flex: 1 }} onPress={stop}
                    title={cur.mode === "pomodoro" && (cur.phase === "break" || waiting) ? "Закончить" : "Стоп и сохранить"} />
                )}
              </View>
            </View>
            <Txt v="tiny" color="faint">Таймер идёт, даже если закрыть приложение, — конец помидора придёт уведомлением. Время записывается от одной минуты, перерывы не считаются. Монет за время нет — это статистика для тебя.</Txt>
          </Card>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(140).duration(480)}>
          <Stats stats={stats} today={tashDay(now)} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(480)}>
          <Recent sessions={sessions} />
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const ACircle = Animated.createAnimatedComponent(Circle);
const RING = 236;
const STROKE = 12;

/** Кольцо помидора: заполняется за фазу (каждую секунду — плавно), перерыв — зелёным. */
function TimerRing({ share, brk, children }: { share: number; brk: boolean; children: ReactNode }) {
  const { t } = useTheme();
  const r = (RING - STROKE) / 2, c = 2 * Math.PI * r;
  const p = useSharedValue(share);
  useEffect(() => {
    p.value = share > p.value ? withTiming(share, { duration: 950, easing: Easing.linear }) : withTiming(share, { duration: 250 });
  }, [share, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
      <Svg width={RING} height={RING} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={t.line2} strokeWidth={STROKE} fill="none" />
        <ACircle cx={RING / 2} cy={RING / 2} r={r} stroke={brk ? t.good : t.accent} strokeWidth={STROKE} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
      </Svg>
      <View style={{ alignItems: "center", gap: 4, paddingHorizontal: 24 }}>{children}</View>
    </View>
  );
}

function Pill({ on, onPress, children }: { on: boolean; onPress: () => void; children: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ checked: on }}
      style={[styles.pill, on ? { backgroundColor: t.infoBg, borderColor: t.accent } : { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
      {on && <Icon name="check" size={14} color={t.accent} width={2.6} />}
      <Txt v="small" style={{ color: on ? t.accent : t.muted }}>{children}</Txt>
    </Press>
  );
}

function Stepper({ label, value, step, range, onChange }: { label: string; value: number; step: number; range: readonly [number, number]; onChange: (n: number) => void }) {
  const { t } = useTheme();
  const set = (n: number) => onChange(clampTo(n, range));
  const btn = (sign: -1 | 1) => {
    const off = sign < 0 ? value <= range[0] : value >= range[1];
    return (
      <Press onPress={() => set(value + sign * step)} disabled={off} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel={`${label}: ${sign < 0 ? "меньше" : "больше"}`}
        style={[styles.stepBtn, { backgroundColor: t.fill, opacity: off ? 0.4 : 1 }]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={t.ink} strokeWidth={2.4} strokeLinecap="round">
          <Path d={sign < 0 ? "M5 12h14" : "M12 5v14M5 12h14"} />
        </Svg>
      </Press>
    );
  };
  return (
    <View style={[styles.stepper, { borderColor: t.line2 }]}>
      <Txt v="tiny" color="faint">{label}</Txt>
      <View style={styles.stepRow}>
        {btn(-1)}
        <Txt v="h3" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
        {btn(1)}
      </View>
    </View>
  );
}

function Stats({ stats, today }: { stats: ReturnType<typeof studyStats>; today: string }) {
  const { t } = useTheme();
  const max = Math.max(30, ...stats.days.map((d) => d.min));
  const wd = (day: string) => weekdayShort(new Date(`${day}T12:00:00Z`).getUTCDay());
  return (
    <Card style={{ gap: 16 }}>
      <Txt v="h3">Статистика</Txt>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Stat label="Сегодня" value={fmtMinutes(stats.today)} />
        <Stat label="Неделя" value={fmtMinutes(stats.week)} />
        <Stat label="Серия" value={String(stats.streak)} note={stats.streak === 1 ? "день подряд" : "дней подряд"} flame />
      </View>
      <View style={{ gap: 8 }}>
        <Txt v="eyebrow" color="faint">Последние 7 дней</Txt>
        <View style={styles.bars} accessible accessibilityLabel={stats.days.map((d) => `${wd(d.day)} ${d.min} ${tr("мин")}`).join(", ")}>
          {stats.days.map((d) => (
            <View key={d.day} style={styles.barCol}>
              <Txt v="tiny" color="faint" noTranslate style={{ fontVariant: ["tabular-nums"] }}>{d.min ? String(d.min) : ""}</Txt>
              <View style={[styles.bar, { height: `${Math.max(d.min ? 6 : 2, (d.min / max) * 62)}%`, backgroundColor: d.day === today ? t.accent : t.infoBg }]} />
              <Txt v="tiny" color={d.day === today ? "ink" : "faint"} noTranslate>{wd(d.day)}</Txt>
            </View>
          ))}
        </View>
      </View>
      {stats.bySubject.length > 0 && (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow" color="faint">Предметы за неделю</Txt>
          {stats.bySubject.map((x) => (
            <View key={x.subject} style={{ gap: 5 }}>
              <View style={styles.between}>
                <Txt v="small">{SUBJECT_LABEL[x.subject]}</Txt>
                <Txt v="small" color="muted">{fmtMinutes(x.min)}</Txt>
              </View>
              <View style={[styles.track, { backgroundColor: t.line }]}>
                <View style={[styles.track, { width: `${Math.round((x.min / Math.max(1, stats.week)) * 100)}%`, backgroundColor: t.accent }]} />
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function Stat({ label, value, note, flame }: { label: string; value: string; note?: string; flame?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: t.fill }]}>
      <Txt v="tiny" color="faint" numberOfLines={1}>{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Txt v="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: FONT.heavy, fontSize: 17 }}>{value}</Txt>
        {flame && <Icon name="flame" size={16} color={t.acc} />}
      </View>
      {note ? <Txt v="tiny" color="faint" numberOfLines={1}>{note}</Txt> : null}
    </View>
  );
}

function Recent({ sessions }: { sessions: StudySession[] }) {
  const { t } = useTheme();
  const recent = [...sessions].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 8);
  const ask = (x: StudySession) =>
    Alert.alert(tr("Удалить занятие?"), tr("Оно пропадёт из статистики на всех устройствах."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Удалить"),
        style: "destructive",
        onPress: async () => {
          const ok = await removeSession(x.id);
          if (!ok) Alert.alert(tr("Не получилось"), tr("Проверь интернет и попробуй ещё раз."));
        },
      },
    ]);
  return (
    <Card style={{ gap: 6 }}>
      <Txt v="h3">Последние занятия</Txt>
      {recent.length === 0 ? (
        <View style={[styles.empty, { borderColor: t.line2 }]}>
          <View style={[styles.emptyIcon, { backgroundColor: t.infoBg }]}><Icon name="clock" size={24} color={t.accent} /></View>
          <Txt v="title" style={{ textAlign: "center" }}>Занятий пока нет</Txt>
          <Txt v="small" color="muted" style={{ textAlign: "center" }}>Запусти таймер — здесь появится, когда и сколько ты учился(-ась).</Txt>
        </View>
      ) : (
        recent.map((x, i) => (
          <Animated.View key={x.id} layout={LinearTransition} style={[styles.row, i < recent.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
            <View style={[styles.rowIcon, { backgroundColor: t.infoBg }]}><Icon name="clock" size={18} color={t.accent} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="title" numberOfLines={1}>{SUBJECT_LABEL[x.subject]}</Txt>
              <Txt v="tiny" color="faint" numberOfLines={1} noTranslate>
                {`${fmtDate(x.start, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ })} · ${x.mode === "pomodoro" ? tr("помидоро") : tr("секундомер")}`}
              </Txt>
            </View>
            <Txt v="small" style={{ fontFamily: FONT.heavy }}>{fmtMinutes(x.min)}</Txt>
            <Press onPress={() => ask(x)} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel="Удалить занятие" style={styles.trash}>
              <Icon name="close" size={16} color={t.faint} />
            </Press>
          </Animated.View>
        ))
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  clock: { fontFamily: FONT.heavy, fontSize: 50, lineHeight: 56, letterSpacing: -1.5, fontVariant: ["tabular-nums"] },
  note: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, alignSelf: "stretch" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  stepper: { flex: 1, borderWidth: 1, borderRadius: 18, padding: 10, gap: 6 },
  stepRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  stepBtn: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  stat: { flex: 1, minWidth: 0, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 10, gap: 2 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 8, height: 130 },
  barCol: { flex: 1, height: "100%", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  bar: { width: "100%", maxWidth: 34, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  between: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  track: { height: 6, borderRadius: 3 },
  empty: { borderWidth: 1, borderStyle: "dashed", borderRadius: 20, padding: 18, alignItems: "center", gap: 8, marginTop: 6 },
  emptyIcon: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingVertical: 6 },
  rowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  trash: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
