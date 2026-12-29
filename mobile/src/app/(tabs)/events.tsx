import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition, useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TYPE_LABEL, eventFormat, eventGroups, hasDate, whenText, type EventItem } from "@/lib/content/events";
import { profileMajors } from "@/lib/profileConst";
import { EventCard, openEvent } from "~/features/events/EventCard";
import { XIcon } from "~/features/events/icons";
import { OnlineForYou } from "~/features/events/OnlineForYou";
import { loadRegs, useEventRegs } from "~/features/events/regs";
import { eventPhase, isExample, plural } from "~/features/events/when";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { tr, trf, useLang } from "~/i18n";

// Лента ивентов: как на сайте — по датам («Скоро», «Позже», «Дата уточняется», «Уже прошли»), фильтры
// «для тебя» по направлениям анкеты, онлайн, мои записи и тип. Карточка открывает экран ивента с записью.

type Scope = "all" | "you" | "online" | "mine";
/** Фильтр по типу: стандартный ключ или свой тип (`own:Конференция`). */
const typeKey = (e: EventItem) => (e.type === "other" && e.typeLabel ? `own:${e.typeLabel}` : e.type);

export default function Events() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { me, content } = useData();
  const regs = useEventRegs();
  const lang = useLang();
  const [scope, setScope] = useState<Scope>("all");
  const [type, setType] = useState("all");
  const [showPast, setShowPast] = useState(false);
  const [pulling, setPulling] = useState(false);
  useFocusEffect(useCallback(() => { void loadRegs(); }, []));

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({ onScroll: (ev) => { scrollY.value = ev.contentOffset.y; } });

  const profile = me?.data.profile;
  const majors = useMemo<string[]>(() => (profile ? profileMajors(profile) : []), [profile]);
  const events = useMemo(() => content?.events ?? [], [content]);
  const forYou = useCallback((e: EventItem) => majors.some((m) => e.tags.includes(m)), [majors]);
  const { isMine } = regs;

  // Типы — только те, что есть в ленте: пустых фильтров не показываем.
  const types = useMemo(() => {
    const present = new Set(events.map(typeKey));
    const own = [...new Set(events.filter((e) => e.type === "other" && e.typeLabel).map((e) => e.typeLabel as string))].sort();
    return [...Object.entries(TYPE_LABEL).filter(([k]) => k !== "other" && present.has(k)), ...own.map((l) => [`own:${l}`, l] as [string, string])];
  }, [events]);

  const list = useMemo(
    () =>
      events.filter(
        (e) =>
          (type === "all" || typeKey(e) === type) &&
          (scope === "all" || (scope === "you" ? forYou(e) || e.tags.includes("any") : scope === "online" ? eventFormat(e) !== "offline" : isMine(e))),
      ),
    [events, type, scope, forYou, isMine],
  );
  const groups = useMemo(() => eventGroups(list), [list]);
  const mineCount = useMemo(() => events.filter(isMine).length, [events, isMine]);
  // Ближайший ивент, куда ученик записан (или заявка принята), — наверху ленты.
  const next = useMemo(
    () => events.filter((e) => hasDate(e) && isMine(e) && eventPhase(e).phase !== "past").sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] ?? null,
    [events, isMine],
  );

  const onRefresh = async () => {
    setPulling(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    await Promise.all([refresh(), loadRegs()]);
    setPulling(false);
  };
  const reset = () => { setScope("all"); setType("all"); };

  const scopes: [Scope, string][] = [["all", "Все"], ["you", "Для тебя"], ["online", "Онлайн"], ...(mineCount > 0 || scope === "mine" ? [["mine", `Мои записи · ${mineCount}`] as [Scope, string]] : [])];

  // Порядковый номер карточки на экране — для каскада появления.
  const order = new Map([...groups.soon, ...groups.later, ...groups.tba, ...(showPast ? groups.past : [])].map((e, i) => [e.id, i]));
  const section = (key: string, title: string, sub: string, items: EventItem[]) =>
    items.length > 0 && [
      <Animated.View key={`h-${key}`} entering={FadeIn.duration(350)} layout={LinearTransition.springify().damping(18)} style={styles.sectionHead}>
        <Txt v="h2">{title}</Txt>
        <Txt v="small" color="faint">{sub}</Txt>
      </Animated.View>,
      ...items.map((e) => <EventCard key={e.id} e={e} regs={regs} forYou={forYou(e)} scrollY={scrollY} viewH={height} index={order.get(e.id) ?? 0} />),
    ];

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 14, paddingBottom: ins.bottom + 120, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <Animated.View entering={FadeInDown.duration(480)} style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            <Txt v="eyebrow">Ивенты</Txt>
            <Txt v="h1">Олимпиады, хакатоны, <Txt v="h1" serif style={{ color: t.accent }}>летние школы</Txt></Txt>
            <Txt v="small" color="muted">Запись в один клик и билет с QR. Участие, подтверждённое организатором, само попадает в портфолио.</Txt>
          </View>
          <View style={{ marginTop: 6, marginRight: -6 }}>
            <Floating source={require("../../../assets/renders/plane.webp")} w={88} h={57} amp={8} />
          </View>
        </Animated.View>

        {next && (
          <Animated.View entering={FadeInDown.delay(80).duration(480)}>
            <Press onPress={() => openEvent(next.id)} scale={0.98} accessibilityRole="button">
              <Card enamel="navy" style={styles.next}>
                <View style={[styles.nextIcon, { borderColor: "rgba(246,196,95,0.4)" }]}><XIcon name="ticket" size={22} color={t.gold} /></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt v="tiny" style={{ color: t.gold }}>{trf("ТВОЙ БЛИЖАЙШИЙ ИВЕНТ · #", tr(eventPhase(next).label).toUpperCase())}</Txt>
                  <Txt v="title" color="white" numberOfLines={2} noTranslate>{next.title}</Txt>
                  <Txt v="tiny" style={{ color: "rgba(255,255,255,0.7)" }}>{whenText(next, lang)}</Txt>
                </View>
                <Icon name="chevron" size={20} color="rgba(255,255,255,0.7)" />
              </Card>
            </Press>
          </Animated.View>
        )}

        <Animated.View entering={FadeInDown.delay(120).duration(480)}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={styles.chips}>
            {scopes.map(([k, l]) => <FilterChip key={k} label={l} on={scope === k} onPress={() => setScope(k)} />)}
            {types.length > 1 && <View style={[styles.divider, { backgroundColor: t.line2 }]} />}
            {types.length > 1 && types.map(([k, l]) => <FilterChip key={k} label={l} on={type === k} onPress={() => setType(type === k ? "all" : k)} />)}
          </ScrollView>
        </Animated.View>

        {!content ? (
          [0, 1].map((i) => (
            <Card key={i} style={{ padding: 0, overflow: "hidden" }}>
              <Skeleton h={0} r={0} style={{ height: undefined, aspectRatio: 16 / 9 }} />
              <View style={{ padding: 16, gap: 10 }}><Skeleton w="30%" h={12} /><Skeleton w="85%" h={20} /><Skeleton w="55%" h={14} /></View>
            </Card>
          ))
        ) : !list.length ? (
          <Animated.View entering={FadeInDown.duration(420)}>
            <Card style={{ gap: 12, alignItems: "flex-start" }}>
              <View style={[styles.emptyIcon, { backgroundColor: t.infoBg }]}><Icon name="calendar" size={22} color={t.accent} /></View>
              <Txt v="h3">{scope === "mine" && type === "all" ? "Ты пока никуда не записан(а)" : scope === "you" && !majors.length ? "Заполни направления в анкете" : "Под эти фильтры ивентов нет"}</Txt>
              <Txt v="small" color="muted">{scope === "mine" && type === "all" ? "Выбери ивент в ленте и нажми «Записаться» — билет появится здесь." : "Попробуй другой фильтр — новые ивенты добавляют организаторы и команда UniHelper."}</Txt>
              <Button title={scope === "mine" ? "Смотреть все ивенты" : "Сбросить фильтры"} kind="ghost" onPress={reset} />
            </Card>
          </Animated.View>
        ) : (
          <>
            {section("soon", "Скоро", `в ближайшие 2 недели · ${groups.soon.length}`, groups.soon)}
            {section("later", "Позже", `${groups.later.length} ${plural(groups.later.length, "ивент", "ивента", "ивентов")} в календаре`, groups.later)}
            {section("tba", "Дата уточняется", "организатор ещё не назвал дату", groups.tba)}
            {groups.past.length > 0 && (
              <Press onPress={() => setShowPast(!showPast)} haptic="select" scale={0.98} style={[styles.pastToggle, { borderColor: t.line2, backgroundColor: t.fill }]}>
                <Icon name="refresh" size={16} color={t.muted} />
                <Txt v="small" color="muted">{showPast ? "Скрыть прошедшие" : `Уже прошли · ${groups.past.length}`}</Txt>
              </Press>
            )}
            {showPast && section("past", "Уже прошли", "сначала недавние", groups.past)}
          </>
        )}

        {profile && content && scope !== "mine" && <OnlineForYou profile={profile} />}

        {events.some(isExample) && (
          <Txt v="tiny" color="faint">Ивенты с пометкой «пример» — демонстрационные. Остальные добавляют организаторы и команда UniHelper.</Txt>
        )}
      </Animated.ScrollView>
    </View>
  );
}

function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press
      onPress={onPress}
      haptic="select"
      scale={0.95}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.fill, borderColor: t.line2 }]}
    >
      <Txt v="small" style={{ color: on ? t.bg : t.muted }}>{label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  next: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  nextIcon: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(246,196,95,0.12)" },
  chips: { paddingHorizontal: 18, gap: 8, alignItems: "center" },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  divider: { width: 1, height: 22, marginHorizontal: 4 },
  sectionHead: { gap: 2, marginTop: 8 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  pastToggle: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 46, borderRadius: 16, borderWidth: 1, marginTop: 4 },
});
