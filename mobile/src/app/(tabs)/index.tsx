import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo } from "react";
import { RefreshControl, StyleSheet, View, useWindowDimensions, type ViewStyle } from "react-native";
import Animated, {
  Easing, Extrapolation, FadeInDown, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withDelay, withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rankEvents, typeName, upcoming, whenText, type EventItem } from "@/lib/content/events";
import { buildRoadmap, effectiveStatus } from "@/lib/roadmap";
import { scoreProfile } from "@/lib/scoring/strength";
import { LEVEL_TITLE } from "~/lib/levels";
import { refreshCoins, useCoins } from "~/lib/coins";
import { SITE } from "~/lib/config";
import { refresh, useData, type MockHistory } from "~/lib/data";
import { S, go, type Section } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { CountUp } from "~/ui/CountUp";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { ProgramCard } from "~/features/unis/ProgramCard";
import { alertListLimit, toggleList, useUnis } from "~/features/unis/model";
import { rowsOf } from "@/lib/uniList";
import { Ring } from "~/ui/Ring";
import { Clouds, Floating, Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { UpdateCard } from "~/ui/UpdateCard";
import { EXTERNAL_PAY } from "~/lib/platform";
import { NotificationBell } from "~/features/notifications/Bell";
import { DailyCard } from "~/features/daily/DailyCard";
import { TodayStudy } from "~/features/timer/TodayStudy";
import { ReminderPrompt } from "~/ui/ReminderPrompt";
import { getLang, trf, useLang } from "~/i18n";
import { fmtDate, monthLabel } from "~/i18n/dates";

const AXIS: Record<string, string> = { academics: "Учёба", tests: "Тесты", activities: "Активности", leadership: "Лидерство", essays: "Эссе" };
const MOCK_NAME: Record<string, string> = { "sat:math": "SAT Math", "sat:rw": "SAT Reading and Writing", "ielts:reading": "IELTS Reading", "ielts:writing": "IELTS Writing" };
const fmtN = (n: number) => String(n).replace(".", ",");
function mockScore(m: MockHistory) {
  if (m.raw) return `верно ${m.raw.correct} из ${m.raw.total}${m.level ? ` · уровень ${m.level} из 9` : ""}`;
  if (m.scoreLow != null && m.scoreHigh != null) return m.exam === "ielts" ? `Band ${fmtN(m.scoreLow)}–${fmtN(m.scoreHigh)} · примерная оценка` : `${m.scoreLow}–${m.scoreHigh} · примерная оценка`;
  if (m.band != null) return `Band ${fmtN(m.band)} · примерная оценка`;
  return "результат — в истории моков";
}
const QUICK: Section[] = [S.mocks, S.yuni, S.plan, S.flash, S.lessons, S.essays];
const R = {
  fox: require("../../../assets/renders/fox.webp"),
  coin: require("../../../assets/renders/coin.webp"),
  key: require("../../../assets/renders/key.webp"),
  plane: require("../../../assets/renders/plane.webp"),
  letter: require("../../../assets/renders/letter.webp"),
  balloon: require("../../../assets/renders/balloon-orange.webp"),
};

const tz = "Asia/Tashkent";
function greeting(d = new Date()) {
  const h = Number(new Intl.DateTimeFormat("ru-RU", { hour: "numeric", hour12: false, timeZone: tz }).format(d));
  return h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
}
const today = () => fmtDate(new Date(), { weekday: "long", day: "numeric", month: "long", timeZone: tz });
const initials = (s: string) => s.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "U";
const coverUrl = (c?: string) => (!c ? undefined : /^https?:/.test(c) ? c : `${SITE}${c.startsWith("/") ? "" : "/"}${c}`);

/** Главная: небо с лисом (параллакс), сила профиля кольцом, поверх — лист с карточками «Сегодня», быстрым доступом и программами. */
export default function Home() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { me, content, loading } = useData();
  const coins = useCoins();
  useLang(); // перерисовать даты и подписи при смене языка
  const profile = me?.data.profile;
  const strength = useMemo(() => (profile ? scoreProfile(profile) : null), [profile]);
  const fullName = me?.data.contact?.fullName || me?.user.name || "";
  const name = fullName.split(" ")[0];
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { y.value = e.contentOffset.y; });
  const HERO = ins.top + 440;

  const step = useMemo(() => {
    if (!profile || !content) return null;
    const done = me?.data.roadmap ?? {};
    const all = buildRoadmap(profile, me?.data.myPrograms ?? [], new Date(), content.programs).map((it) => ({ it, st: effectiveStatus(it, done[it.id]) }));
    const left = all.filter((x) => x.st !== "done");
    return left.length ? { ...left[0], done: all.length - left.length, total: all.length } : null;
  }, [profile, content, me]);
  const event = useMemo<EventItem | null>(() => {
    if (!content) return null;
    return (upcoming(rankEvents(content.events, profile?.major as string | undefined, profile?.city)) as EventItem[])[0] ?? null;
  }, [content, profile]);
  // «Мои программы» — как во вкладке «Вузы»: каталог, свои и добавленные из общей базы (общие правила lib/uniList).
  const unis = useUnis();
  const mine = useMemo(() => (unis.lists ? rowsOf(unis.lists, "mine").slice(0, 3) : []), [unis.lists]);
  const toggleMine = async (id: string) => {
    if (!unis.lists) return;
    const r = await toggleList(unis.lists, id, unis.limits);
    if (r === "limit") alertListLimit(unis.limits);
  };
  const lastMock = useMemo(() => [...(me?.data.mocks ?? [])].filter((m) => m.status === "completed").sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0] ?? null, [me]);

  // Параллакс: небо и лис уходят медленнее листа, лис уменьшается, шапка проявляется.
  const heroA = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(y.value, [-200, 0, HERO], [60, 0, -HERO * 0.45], Extrapolation.CLAMP) }] }));
  const foxA = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(y.value, [-200, 0, 300], [40, 0, -60], Extrapolation.CLAMP) },
      { scale: interpolate(y.value, [-200, 0, 300], [1.12, 1, 0.82], Extrapolation.CLAMP) },
    ],
    opacity: interpolate(y.value, [0, 260], [1, 0], Extrapolation.CLAMP),
  }));
  const barA = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [HERO - 220, HERO - 140], [0, 1], Extrapolation.CLAMP) }));
  const barName = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [HERO - 180, HERO - 120], [0, 1], Extrapolation.CLAMP) }));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Animated.View style={[StyleSheet.absoluteFill, { height: HERO + 120 }, heroA]} pointerEvents="none">
        <Sky height={HERO + 120} />
        <Animated.View style={[{ position: "absolute", right: -26, top: ins.top + 46 }, foxA]}>
          <Floating source={R.fox} w={Math.min(180, width * 0.44)} h={Math.min(180, width * 0.44)} amp={8} />
        </Animated.View>
        <View style={{ position: "absolute", left: 0, right: 0, top: HERO - 120 }}>
          <Clouds height={130} />
        </View>
        <View style={{ position: "absolute", left: 0, right: 0, top: HERO - 70 }}>
          <Clouds front height={120} />
        </View>
      </Animated.View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: ins.bottom + 120 }}
        refreshControl={
          <RefreshControl refreshing={loading && !!me} onRefresh={() => { refresh(); refreshCoins(); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} progressViewOffset={ins.top + 56} />
        }
      >
        <View style={{ height: HERO, paddingTop: ins.top + 70, paddingHorizontal: 20 }}>
          <Animated.View entering={FadeInDown.duration(500)}>
            <Txt v="eyebrow">{today()}</Txt>
            <Txt v="h1" style={{ marginTop: 6, maxWidth: width * 0.6 }}>{greeting()}{name ? "," : ""}</Txt>
            {name ? <Txt v="h1" serif noTranslate style={{ color: t.acc, fontSize: 44, lineHeight: 48 }}>{name}</Txt> : null}
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(120).duration(550)} style={styles.heroRow}>
            {!me ? (
              <Skeleton w={128} h={128} r={64} />
            ) : profile ? (
              <Press onPress={() => router.push("/plan")} haptic="select" scale={0.97}>
                <Ring value={strength?.score ?? null} size={128} stroke={11} tone="theme" />
              </Press>
            ) : null}
            {profile ? (
              <View style={{ flex: 1, gap: 4 }}>
                <Txt v="tiny" color="faint">СИЛА ПРОФИЛЯ</Txt>
                <Txt v="h3">{strength ? LEVEL_TITLE[strength.overall] ?? "" : ""}</Txt>
                <Txt v="tiny" color="faint">Это не шанс поступления — это то, насколько сильна твоя заявка сейчас.</Txt>
              </View>
            ) : me ? (
              <Press onPress={() => router.push("/quiz")} haptic="medium" style={[styles.quizCta, { backgroundColor: t.surface, borderColor: t.line2 }]}>
                <Txt v="title">Заполни анкету — 3 минуты</Txt>
                <Txt v="small" color="muted">По ней считаются сила профиля, подбор вузов и план.</Txt>
                <Txt v="small" color="accent" style={{ marginTop: 4 }}>Начать</Txt>
              </Press>
            ) : null}
          </Animated.View>
        </View>

        <View style={[styles.sheet, { backgroundColor: t.bg }]}>
          <UpdateCard />
          <ReminderPrompt />
          <Block title="Сегодня для тебя" delay={60}>
            <Carousel width={width}>
              {[
                <TodayCard key="coins" colors={t.cardOrange} img={R.coin} onPress={() => router.push("/coins")}
                  eyebrow="UniCoins" title={coins?.checkedInToday ? `Серия ${coins.streak} дн.` : "Забери бонус дня"}
                  text={coins ? `Задания дня: ${coins.quests.filter((q) => q.done).length} из ${coins.quests.length}` : "Монеты за моки, уроки и шаги плана"} />,
                step ? (
                  <TodayCard key="step" colors={t.navy} img={R.letter} onPress={() => router.push("/plan")}
                    eyebrow={`План · ${step.done} из ${step.total}`} title={step.it.title}
                    text={`срок — ${monthLabel(step.it.due)}${step.it.estimated ? " · ориентировочно" : ""}`} />
                ) : null,
                event ? <EventCard key="ev" e={event} /> : null,
                <TodayCard key="mock" colors={t.cardBlue} img={R.plane} onPress={() => router.push("/mocks")}
                  eyebrow="Пробный экзамен" title={lastMock ? "Побей свой результат" : "Пройди первый мок"}
                  text="SAT и IELTS, оценка диапазоном" />,
                me?.plan !== "pro" ? (
                  <TodayCard key="pro" colors={["#f6c45f", "#d98a22"]} dark img={R.key} onPress={() => router.push("/pro")}
                    eyebrow="UniHelper Pro" title="Все функции без ограничений" text={EXTERNAL_PAY ? "30 000 сум в месяц" : "Хард-режим, без лимитов, больше проверок ИИ"} />
                ) : null,
              ].filter(Boolean) as React.ReactElement[]}
            </Carousel>
          </Block>

          <Animated.View entering={FadeInDown.delay(100).duration(500)}>
            <DailyCard />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(110).duration(500)}>
            <TodayStudy />
          </Animated.View>

          <Block title="Быстрый доступ" delay={120}>
            <View style={styles.quick}>
              {QUICK.map((s, i) => (
                <Animated.View key={s.key} entering={FadeInDown.delay(160 + i * 40).springify().damping(16)} style={styles.quickCell}>
                  <Press onPress={() => go(s)} haptic="select" style={[styles.quickBtn, { backgroundColor: t.surface, borderColor: t.line }]}>
                    <LinearGradient colors={i % 3 === 0 ? t.cardBlue : i % 3 === 1 ? t.cardOrange : t.navy} style={styles.quickIco}>
                      <Icon name={s.icon} size={22} color="#fff" />
                    </LinearGradient>
                    <Txt v="small" numberOfLines={1}>{s.title}</Txt>
                  </Press>
                </Animated.View>
              ))}
            </View>
          </Block>

          {strength && (
            <Block title="Из чего складывается сила" delay={180}>
              <Card style={{ gap: 12 }}>
                {strength.axes.map((a, i) => <Axis key={a.axis} label={AXIS[a.axis] ?? a.axis} points={a.points} delay={250 + i * 90} />)}
                {strength.tips[0] ? (
                  <View style={[styles.tip, { backgroundColor: t.warnBg }]}>
                    <Icon name="spark" size={16} color={t.acc} />
                    <Txt v="small" style={{ flex: 1 }}>{strength.tips[0]}</Txt>
                  </View>
                ) : null}
              </Card>
            </Block>
          )}

          {profile && (
            <Block title="Мои программы" delay={220} action={{ label: "Все", onPress: () => router.push("/programs") }}>
              {mine.length ? mine.map((m) => (
                <ProgramCard key={m.program.id} row={m} inList onToggle={() => void toggleMine(m.program.id)} onOpen={() => router.push({ pathname: "/program/[id]", params: { id: m.program.id } })} />
              )) : (
                <Press onPress={() => router.push("/programs")} scale={0.98}>
                  <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <Image source={R.letter} style={{ width: 64, height: 56 }} contentFit="contain" />
                    <View style={{ flex: 1 }}>
                      <Txt v="title">Собери свой список</Txt>
                      <Txt v="small" color="muted">Открой «Вузы» и добавь программы — здесь появятся метки поступления и финансирования.</Txt>
                    </View>
                  </Card>
                </Press>
              )}
            </Block>
          )}

          {lastMock && (
            <Block title="Последний мок" delay={260}>
              <Press onPress={() => router.push("/mocks")} scale={0.98}>
                <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <View style={[styles.mockBadge, { backgroundColor: t.infoBg }]}><Icon name="timer" size={22} color={t.accent} /></View>
                  <View style={{ flex: 1 }}>
                    <Txt v="title">{MOCK_NAME[`${lastMock.exam}:${lastMock.section}`] ?? "Мок"}{lastMock.part ? ` · ${lastMock.part}` : ""}</Txt>
                    <Txt v="small" color="muted">{mockScore(lastMock)}</Txt>
                  </View>
                  <Icon name="chevron" size={18} color={t.faint} />
                </Card>
              </Press>
            </Block>
          )}
        </View>
      </Animated.ScrollView>

      {/* Шапка поверх: аватар и монеты всегда под рукой; при прокрутке проявляется фон и имя. */}
      <View style={[styles.top, { paddingTop: ins.top + 8 }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, borderBottomWidth: 1, borderBottomColor: t.line }, barA]} />
        <Press onPress={() => router.push("/more")} haptic="select" style={[styles.ava, { borderColor: t.line2 }]} accessibilityLabel="Профиль и все разделы">
          <LinearGradient colors={["#ffb38a", "#ee7f4f"]} style={styles.avaIn}><Txt v="small" style={{ color: "#14214d" }}>{initials(fullName || me?.user.email || "U")}</Txt></LinearGradient>
        </Press>
        <Animated.View style={[{ flex: 1, paddingHorizontal: 10 }, barName]}>
          <Txt v="title" numberOfLines={1} noTranslate>{name ? trf("Привет, #", name) : "UniHelper"}</Txt>
        </Animated.View>
        <NotificationBell />
        <View style={{ width: 8 }} />
        <CoinPill />
      </View>
    </View>
  );
}

function CoinPill() {
  const { t } = useTheme();
  const coins = useCoins();
  return (
    <Press onPress={() => router.push("/coins")} haptic="select" style={[styles.coin, { backgroundColor: t.surface, borderColor: t.line2 }]} accessibilityLabel="UniCoins">
      <Image source={R.coin} style={{ width: 26, height: 26 }} contentFit="contain" />
      {coins ? <CountUp value={coins.balance} style={{ color: t.ink }} /> : <Txt v="title" color="faint">…</Txt>}
    </Press>
  );
}

function Block({ title, delay, action, children }: { title: string; delay: number; action?: { label: string; onPress: () => void }; children: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(500)} style={{ gap: 12 }}>
      <View style={styles.secHead}>
        <Txt v="h3">{title}</Txt>
        {action && <Press onPress={action.onPress} haptic="select" style={{ paddingVertical: 6, paddingLeft: 12 }}><Txt v="small" color="accent">{action.label}</Txt></Press>}
      </View>
      {children}
    </Animated.View>
  );
}

/** Горизонтальная карусель: карточки с привязкой, соседние чуть меньше и прозрачнее. */
function Carousel({ children, width }: { children: React.ReactElement[]; width: number }) {
  const cardW = Math.round(width * 0.78);
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { x.value = e.contentOffset.x; });
  return (
    <Animated.ScrollView
      horizontal
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsHorizontalScrollIndicator={false}
      snapToInterval={cardW + 12}
      decelerationRate="fast"
      style={{ marginHorizontal: -18 }}
      contentContainerStyle={{ paddingHorizontal: 18, gap: 12 }}
    >
      {children.map((c, i) => <Slide key={c.key ?? i} i={i} x={x} w={cardW}>{c}</Slide>)}
    </Animated.ScrollView>
  );
}

function Slide({ i, x, w, children }: { i: number; x: SharedValue<number>; w: number; children: React.ReactNode }) {
  const a = useAnimatedStyle(() => {
    const pos = i * (w + 12);
    return {
      transform: [{ scale: interpolate(x.value, [pos - w, pos, pos + w], [0.93, 1, 0.93], Extrapolation.CLAMP) }],
      opacity: interpolate(x.value, [pos - w, pos, pos + w], [0.7, 1, 0.7], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[{ width: w }, a]}>{children}</Animated.View>;
}

function TodayCard({ colors, img, eyebrow, title, text, onPress, dark }: { colors: [string, string]; img: number; eyebrow: string; title: string; text: string; onPress: () => void; dark?: boolean }) {
  const ink = dark ? "#2a1a00" : "#ffffff";
  const sub = dark ? "rgba(42,26,0,0.75)" : "rgba(255,255,255,0.8)";
  return (
    <Press onPress={onPress} haptic="medium" scale={0.97} style={styles.todayWrap}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.today}>
        <View style={styles.rim} />
        <Image source={img} style={styles.todayImg} contentFit="contain" />
        <Txt v="tiny" style={{ color: sub, letterSpacing: 1.2, textTransform: "uppercase" }}>{eyebrow}</Txt>
        <View style={{ flex: 1 }} />
        <Txt v="h3" style={{ color: ink }} numberOfLines={2}>{title}</Txt>
        <Txt v="small" style={{ color: sub, marginTop: 4 }} numberOfLines={2}>{text}</Txt>
      </LinearGradient>
    </Press>
  );
}

function EventCard({ e }: { e: EventItem }) {
  const { t } = useTheme();
  const cover = coverUrl(e.cover);
  return (
    <Press onPress={() => router.push({ pathname: "/event/[id]", params: { id: e.id } })} haptic="medium" scale={0.97} style={styles.todayWrap}>
      <View style={[styles.today, { backgroundColor: t.navy[1], padding: 0 }]}>
        {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : <LinearGradient colors={t.navy} style={StyleSheet.absoluteFill} />}
        <LinearGradient colors={["rgba(6,10,32,0.05)", "rgba(6,10,32,0.85)"]} style={[StyleSheet.absoluteFill, { padding: 18 }]}>
          <View style={[styles.evTag, { backgroundColor: "rgba(255,255,255,0.18)" }]}><Txt v="tiny" color="white">Ивент · {typeName(e)}</Txt></View>
          <View style={{ flex: 1 }} />
          <Txt v="h3" color="white" numberOfLines={2} noTranslate>{e.title}</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.82)", marginTop: 4 }} numberOfLines={1}>{whenText(e, getLang())}</Txt>
        </LinearGradient>
      </View>
    </Press>
  );
}

function Axis({ label, points, delay }: { label: string; points: number | null; delay: number }) {
  const { t } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(delay, withTiming(points ?? 0, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [points, delay, w]);
  const a = useAnimatedStyle((): ViewStyle => ({ width: `${w.value}%` }));
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt v="small">{label}</Txt>
        <Txt v="small" color="faint">{points == null ? "не оценено" : `${Math.round(points)} из 100`}</Txt>
      </View>
      <View style={[styles.track, { backgroundColor: t.fill }]}>
        <Animated.View style={[styles.fill, a]}><LinearGradient colors={t.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /></Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 30 },
  quizCta: { flex: 1, borderRadius: 22, borderWidth: 1, padding: 16, gap: 4 },
  sheet: { borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingHorizontal: 18, paddingTop: 24, gap: 26, marginTop: -26, minHeight: 600 },
  secHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  todayWrap: { borderRadius: 26, shadowColor: "#0a1238", shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  today: { height: 178, borderRadius: 26, padding: 18, overflow: "hidden" },
  todayImg: { position: "absolute", right: -10, top: -8, width: 120, height: 110 },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.22)" },
  evTag: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  quick: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quickCell: { width: "31%", flexGrow: 1 },
  quickBtn: { alignItems: "center", gap: 8, borderRadius: 20, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 6 },
  quickIco: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  tip: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderRadius: 14, padding: 12 },
  track: { height: 8, borderRadius: 5, marginTop: 6, overflow: "hidden" },
  fill: { height: 8, borderRadius: 5, overflow: "hidden" },
  mockBadge: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  top: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 10 },
  ava: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, padding: 2 },
  avaIn: { flex: 1, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  coin: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingLeft: 6, paddingRight: 14, height: 44 },
});
