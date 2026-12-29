import { router, type Href } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, Extrapolation, FadeInDown, LinearTransition, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import { FORMAT_LABEL, eventFormat, typeName, whenText, type EventItem } from "@/lib/content/events";
import { STATUS_LABEL } from "@/lib/eventForms";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { EventCover } from "./Cover";
import { XIcon } from "./icons";
import type { Regs } from "./regs";
import { dateBadge, eventPhase, isExample } from "./when";
import { getLang, tr, trf } from "~/i18n";

export const openEvent = (id: string) => router.push({ pathname: "/event/[id]", params: { id } } as unknown as Href);

type Tone = "good" | "info" | "warn" | "plain" | "accent";
export type Badge = { text: string; tone: Tone };

/** Плашки состояния ивента — одни и те же в ленте и на экране ивента. */
export function eventBadges(e: EventItem, regs: Regs, forYou: boolean): Badge[] {
  const out: Badge[] = [];
  const reg = regs.regs[e.id], app = regs.apps[e.id];
  if (regs.attended.has(e.id)) out.push({ text: "участие подтверждено", tone: "good" });
  else if (reg && reg.status !== "cancelled") out.push({ text: reg.status === "waitlist" ? "в листе ожидания" : "ты записан(а)", tone: "good" });
  if (app && app.status !== "cancelled") out.push({ text: trf("заявка: #", tr(STATUS_LABEL[app.status]).toLowerCase()), tone: app.status === "accepted" ? "good" : app.status === "rejected" ? "plain" : "info" });
  if (forYou) out.push({ text: "по твоему направлению", tone: "accent" });
  if (e.isPromoted) out.push({ text: "реклама", tone: "warn" });
  const pay = e.registrationMode === "application" ? e.application?.payment : null;
  if (pay?.enabled) out.push({ text: pay.amount != null ? `участие: ${Math.round(pay.amount).toLocaleString("ru-RU")} ${pay.currency}` : "платное участие", tone: "plain" });
  if (isExample(e)) out.push({ text: "пример", tone: "plain" });
  return out;
}

export function BadgeChip({ b }: { b: Badge }) {
  const { t } = useTheme();
  const c = {
    good: { fg: t.good, bg: t.goodBg },
    info: { fg: t.accent, bg: t.infoBg },
    warn: { fg: t.warn, bg: t.warnBg },
    plain: { fg: t.muted, bg: t.fill },
    accent: { fg: t.dark ? t.gold : t.eyebrow, bg: t.dark ? "rgba(246,196,95,0.12)" : t.warnBg },
  }[b.tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      {b.tone === "good" && <Icon name="check" size={12} color={c.fg} width={2.6} />}
      <Txt v="tiny" style={{ color: c.fg }}>{b.text}</Txt>
    </View>
  );
}

/** Дата на обложке: число крупно, месяц и день недели мелко. */
export function DateTile({ e, dim }: { e: EventItem; dim?: boolean }) {
  const { t } = useTheme();
  const b = dateBadge(e);
  return (
    <View style={[styles.tile, { backgroundColor: t.surface, opacity: dim ? 0.8 : 1 }]}>
      {b ? (
        <>
          <Txt v="h3" style={{ fontSize: b.day.length > 3 ? 15 : 21, lineHeight: 24 }}>{b.day}</Txt>
          {b.mon ? <Txt v="tiny" color="eyebrow" style={{ marginTop: -2 }}>{b.mon}</Txt> : null}
        </>
      ) : (
        <Icon name="calendar" size={20} color={t.accent} />
      )}
    </View>
  );
}

/** Подпись «когда»: оранжевая «через N дней» (ближайшие 2 недели), зелёная «идёт сейчас» с пульсом. */
export function PhasePill({ e }: { e: EventItem }) {
  const { t } = useTheme();
  const ph = eventPhase(e);
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (ph.phase === "live") pulse.value = withRepeat(withTiming(0.25, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [ph.phase, pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));
  if (ph.phase === "tba" || (ph.phase === "upcoming" && (ph.days ?? 99) > 14)) return null;
  const c = ph.phase === "live" ? { bg: t.goodBg, fg: t.good } : ph.phase === "past" ? { bg: t.fill, fg: t.faint } : { bg: t.acc, fg: "#ffffff" };
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      {ph.phase === "live" && <Animated.View style={[styles.dot, { backgroundColor: t.good }, dot]} />}
      <Txt v="tiny" style={{ color: c.fg }}>{ph.label}</Txt>
    </View>
  );
}

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <View style={styles.row}>{icon}<View style={{ flex: 1 }}>{children}</View></View>;
}

/**
 * Карточка ленты: большая обложка с параллаксом при прокрутке, дата, формат, место и плашки.
 * Должна лежать прямо в содержимом прокрутки: по её положению считается параллакс (scrollY — смещение прокрутки).
 */
export function EventCard({ e, regs, forYou, scrollY, viewH, index = 0 }: { e: EventItem; regs: Regs; forYou: boolean; scrollY: SharedValue<number>; viewH: number; index?: number }) {
  const { t } = useTheme();
  const top = useSharedValue(-1), h = useSharedValue(1);
  const progress = useDerivedValue(() => (top.value < 0 ? 0 : interpolate(scrollY.value + viewH - top.value, [0, viewH + h.value], [1, -1], Extrapolation.CLAMP)));
  const reveal = useDerivedValue(() => (top.value < 0 ? 1 : interpolate(scrollY.value + viewH - top.value, [0, viewH * 0.38], [0, 1], Extrapolation.CLAMP)));
  const fmt = eventFormat(e);
  const past = eventPhase(e).phase === "past";
  const badges = eventBadges(e, regs, forYou);
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 6) * 70).duration(480)}
      layout={LinearTransition.springify().damping(18)}
      onLayout={(ev) => { top.value = ev.nativeEvent.layout.y; h.value = ev.nativeEvent.layout.height; }}
    >
      <Press onPress={() => openEvent(e.id)} scale={0.975} accessibilityRole="button" accessibilityLabel={e.title}>
        <Card style={{ padding: 0, overflow: "hidden", opacity: past ? 0.82 : 1 }}>
          <View>
            <EventCover e={e} progress={progress} reveal={reveal} />
            <View style={styles.coverTop} pointerEvents="none">
              <DateTile e={e} dim={past} />
              <View style={styles.fmt}>
                {fmt === "offline" ? <Icon name="pin" size={13} color="#ffffff" width={2.2} /> : <XIcon name="wifi" size={13} color="#ffffff" width={2.2} />}
                <Txt v="tiny" style={{ color: "#ffffff" }}>{FORMAT_LABEL[fmt]}</Txt>
              </View>
            </View>
          </View>
          <View style={styles.body}>
            <View style={styles.headRow}>
              <Txt v="eyebrow" numberOfLines={1} style={{ fontSize: 11, flexShrink: 1 }}>{typeName(e)}</Txt>
              <PhasePill e={e} />
            </View>
            <Txt v="h3" numberOfLines={2} noTranslate>{e.title}</Txt>
            <View style={{ gap: 6, marginTop: 4 }}>
              <Row icon={<Icon name="calendar" size={16} color={t.faint} />}><Txt v="small" color="muted">{whenText(e, getLang())}</Txt></Row>
              <Row icon={fmt === "online" ? <XIcon name="users" size={16} color={t.faint} /> : <Icon name="pin" size={16} color={t.faint} />}>
                <Txt v="small" color="muted" numberOfLines={1} noTranslate>{fmt === "online" ? e.organizer : `${e.location} · ${e.organizer}`}</Txt>
              </Row>
            </View>
            {badges.length > 0 && <View style={styles.badges}>{badges.map((b) => <BadgeChip key={b.text} b={b} />)}</View>}
          </View>
        </Card>
      </Press>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  coverTop: { position: "absolute", left: 12, right: 12, top: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 22 },
  tile: { minWidth: 52, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 14, alignItems: "center", shadowColor: "#050a24", shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  fmt: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(8,14,40,0.58)" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  body: { padding: 16, paddingTop: 14, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
});
