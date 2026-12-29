import { router, type Href } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import type { EventItem } from "@/lib/content/events";
import { STATUS_LABEL, applicationsOpen, canEdit, type AppStatus } from "@/lib/eventForms";
import { EventCover } from "~/features/events/Cover";
import { openEvent } from "~/features/events/EventCard";
import { useEventRegs, type MyApplication } from "~/features/events/regs";
import { useData } from "~/lib/data";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { AIcon } from "./icons";
import { OrgText, StatusPill, fmtWhen } from "./kit";

// «Мои заявки»: сначала те, где нужно действие (организатор просит уточнить), потом ждущие решения, решённые, отозванные.

const GROUPS: { key: string; title: string; has: (s: AppStatus) => boolean }[] = [
  { key: "act", title: "Нужно твоё действие", has: (s) => s === "needs_info" },
  { key: "wait", title: "Ждут решения", has: (s) => s === "submitted" || s === "in_review" || s === "waitlist" },
  { key: "done", title: "Решение принято", has: (s) => s === "accepted" || s === "rejected" },
  { key: "off", title: "Отозванные", has: (s) => s === "cancelled" },
];

export const openApply = (id: string) => router.push(`/apply/${encodeURIComponent(id)}` as Href);

export function useMyApplications() {
  const regs = useEventRegs();
  const { content } = useData();
  const list = useMemo(() => Object.values(regs.apps).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)), [regs.apps]);
  const byId = useMemo(() => new Map((content?.events ?? []).map((e) => [e.id, e])), [content]);
  return { loaded: regs.loaded, list, eventOf: (id: string) => byId.get(id) ?? null, needAction: list.filter((a) => a.status === "needs_info").length };
}

export function MyApplicationsList() {
  const { t } = useTheme();
  const { loaded, list, eventOf } = useMyApplications();
  if (!loaded && !list.length)
    return (
      <View style={{ gap: 12 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.row, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Skeleton w={72} h={72} r={16} />
            <View style={{ flex: 1, gap: 8 }}><Skeleton w="80%" h={16} /><Skeleton w={110} h={22} r={11} /><Skeleton w="50%" h={12} /></View>
          </View>
        ))}
      </View>
    );
  if (!list.length)
    return (
      <Animated.View entering={FadeInDown.duration(380)} style={[styles.empty, { backgroundColor: t.surface, borderColor: t.line }]}>
        <View style={[styles.emptyIcon, { backgroundColor: t.infoBg }]}><AIcon name="doc" size={26} color={t.accent} /></View>
        <Txt v="h3" style={{ textAlign: "center" }}>Заявок пока нет</Txt>
        <Txt color="muted" style={{ textAlign: "center" }}>На некоторые ивенты попадают по заявке: форма организатора, иногда оплата с чеком. Подать её можно прямо здесь, в приложении.</Txt>
        <Button title="Смотреть ивенты" onPress={() => router.push("/events" as Href)} style={{ alignSelf: "stretch" }} />
      </Animated.View>
    );
  let n = 0;
  return (
    <View style={{ gap: 18 }}>
      {GROUPS.map((g) => {
        const items = list.filter((a) => g.has(a.status));
        if (!items.length) return null;
        return (
          <View key={g.key} style={{ gap: 10 }}>
            <Txt v="eyebrow">{g.title}{" · "}{items.length}</Txt>
            {items.map((a) => <Row key={a.id} app={a} e={eventOf(a.event_id)} i={n++} />)}
          </View>
        );
      })}
    </View>
  );
}

function Row({ app, e, i }: { app: MyApplication; e: EventItem | null; i: number }) {
  const { t } = useTheme();
  const act = app.status === "needs_info";
  const open = e?.application ? applicationsOpen(e.application, e.startsAt) : false;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 50).duration(360)} layout={LinearTransition}>
      <Press
        onPress={() => (e ? openEvent(e.id) : undefined)}
        disabled={!e}
        haptic="select"
        scale={0.98}
        accessibilityRole="button"
        accessibilityLabel={trf("#. Заявка: #", e?.title ?? tr("Ивент"), tr(STATUS_LABEL[app.status]).toLowerCase())}
        style={[styles.row, { backgroundColor: t.surface, borderColor: act ? t.warn : t.line }]}
      >
        {e ? <EventCover e={e} label={false} style={styles.thumb} /> : <View style={[styles.thumb, styles.thumbEmpty, { backgroundColor: t.fill }]}><AIcon name="calendar" size={22} color={t.faint} /></View>}
        <View style={{ flex: 1, gap: 6 }}>
          <OrgText v="title" numberOfLines={2} selectable={false}>{e?.title ?? tr("Ивент больше не в ленте")}</OrgText>
          <StatusPill status={app.status} />
          {app.reply ? (
            <OrgText v="small" numberOfLines={2} selectable={false} style={{ color: act ? t.warn : t.muted }}>{app.reply}</OrgText>
          ) : null}
          <Txt v="tiny" color="faint" noTranslate>{trf("обновлена #", fmtWhen(app.updated_at))}</Txt>
          {act && e && open && canEdit(app.status) ? (
            <Press onPress={() => openApply(e.id)} haptic="medium" style={[styles.act, { backgroundColor: t.warnBg }]} accessibilityRole="button">
              <AIcon name="pen" size={15} color={t.warn} />
              <Txt v="small" style={{ color: t.warn }}>Уточнить заявку</Txt>
            </Press>
          ) : null}
        </View>
        {e ? <AIcon name="chevron" size={18} color={t.faint} /> : null}
      </Press>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, borderWidth: 1, padding: 12 },
  thumb: { width: 72, height: 72, aspectRatio: undefined, borderRadius: 16 },
  thumbEmpty: { alignItems: "center", justifyContent: "center" },
  act: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 38, borderRadius: 12, paddingHorizontal: 12, marginTop: 2 },
  empty: { borderRadius: 24, borderWidth: 1, padding: 22, gap: 12, alignItems: "center" },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
