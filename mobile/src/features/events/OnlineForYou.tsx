import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";
import { rankOnlineEvents, SOURCE_LABEL, type OnlineEvent } from "@/lib/onlineEvents";
import type { Profile } from "@/lib/types";
import { SITE } from "~/lib/config";
import { api, saveData, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { XIcon } from "./icons";
import { tr } from "~/i18n";
import { monthShort } from "~/i18n/dates";

// Онлайн-ивенты со всего мира (Devpost, Codeforces, CodeChef) под направления ученика — как блок сайта
// components/events/OnlineForYou.tsx. Даты и условия — от организаторов. «В мой план» — свой шаг дорожной карты.

const KIND_NAME: Partial<Record<OnlineEvent["kind"], string>> = { hackathon: "Хакатон", contest: "Соревнование", webinar: "Вебинар" };
let cache: { at: number; items: OnlineEvent[] } | null = null;
type Step = { id: string; title: string; month: string; track: string };

export function OnlineForYou({ profile }: { profile: Profile }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const { me } = useData();
  const [items, setItems] = useState<OnlineEvent[] | null>(() => (cache && Date.now() - cache.at < 15 * 60_000 ? cache.items : null));
  const [now] = useState(() => Date.now());
  const [failed, setFailed] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (items || failed) return;
    api("/api/events/online")
      .then((r) => (r.ok ? (r.json() as Promise<{ items?: OnlineEvent[] }>) : Promise.reject(new Error("online"))))
      .then((j) => { cache = { at: Date.now(), items: j.items ?? [] }; setItems(cache.items); })
      .catch(() => setFailed(true));
  }, [items, failed]);
  const list = useMemo(() => (items ? rankOnlineEvents(items.filter((e) => e.source !== "unihelper"), profile).slice(0, 12) : []), [items, profile]);
  const planned = useMemo(() => new Set([...((me?.data as { customSteps?: Step[] } | undefined)?.customSteps ?? []).map((s) => s.id), ...added]), [me, added]);
  if (failed || (items && !list.length)) return null;
  const cardW = Math.min(300, width * 0.78);

  async function addToPlan(e: OnlineEvent) {
    const id = `ev-${e.id}`;
    if (planned.has(id)) return;
    setAdded(new Set([...added, id]));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const ok = await saveData((d) => {
      const cur = (d.customSteps as Step[] | undefined) ?? [];
      return cur.some((s) => s.id === id) ? d : { ...d, customSteps: [...cur, { id, title: `Участвовать: ${e.title}`, month: `${e.startsAt.slice(0, 7)}-01`, track: "activities" }] };
    });
    if (!ok) setAdded((s) => { const n = new Set(s); n.delete(id); return n; });
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Txt v="h3">Онлайн по твоим направлениям</Txt>
        <Txt v="small" color="muted">Хакатоны, соревнования и вебинары, в которых можно участвовать из Узбекистана.</Txt>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 12} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingHorizontal: 18 }} style={{ marginHorizontal: -18 }}>
        {!items
          ? [0, 1].map((i) => <Card key={i} style={{ width: cardW, gap: 10 }}><Skeleton w="40%" h={12} /><Skeleton w="90%" h={18} /><Skeleton w="60%" h={12} /><Skeleton h={40} r={14} /></Card>)
          : list.map((e, i) => {
            const d = new Date(e.startsAt);
            const started = d.getTime() < now;
            const day = new Date(d.getTime() + 5 * 3600_000);
            const inPlan = planned.has(`ev-${e.id}`);
            const external = !e.url.startsWith("/");
            return (
              <Animated.View key={e.id} entering={FadeInRight.delay(Math.min(i, 5) * 70).duration(420)}>
                <Card style={{ width: cardW, gap: 8, flex: 1 }}>
                  <View style={styles.top}>
                    <View style={[styles.date, { backgroundColor: t.dark ? "rgba(238,127,79,0.16)" : t.warnBg }]}>
                      <Txt v="title" style={{ color: t.acc }}>{day.getUTCDate()}</Txt>
                      <Txt v="tiny" style={{ color: t.acc, marginTop: -3 }}>{monthShort(day.getUTCMonth())}</Txt>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt v="tiny" color="eyebrow">{tr(KIND_NAME[e.kind] ?? "Онлайн").toUpperCase()} · {SOURCE_LABEL[e.source]}</Txt>
                      {started && <Txt v="tiny" style={{ color: t.good }}>идёт сейчас</Txt>}
                    </View>
                  </View>
                  <Txt v="title" numberOfLines={2} noTranslate>{e.title}</Txt>
                  <Txt v="tiny" color="faint" numberOfLines={1}>{e.organizer}{e.note ? ` · ${e.note}` : ""}</Txt>
                  {e.reasons.length > 0 && <Txt v="tiny" color="accent" numberOfLines={2}>{e.reasons.slice(0, 2).join(" · ")}</Txt>}
                  <View style={{ flex: 1 }} />
                  <View style={styles.actions}>
                    <Press onPress={() => WebBrowser.openBrowserAsync(external ? e.url : `${SITE}${e.url}`).catch(() => {})} style={[styles.btn, { backgroundColor: t.fill, borderColor: t.line2 }]}>
                      <Txt v="small">Открыть</Txt>
                      <Icon name="external" size={14} color={t.ink} />
                    </Press>
                    <Press onPress={() => addToPlan(e)} disabled={inPlan} haptic={false} style={[styles.btn, { backgroundColor: inPlan ? t.goodBg : t.infoBg, borderColor: "transparent" }]}>
                      {inPlan ? <Icon name="check" size={15} color={t.good} width={2.4} /> : <XIcon name="plus" size={15} color={t.accent} />}
                      <Txt v="small" style={{ color: inPlan ? t.good : t.accent }}>{inPlan ? "В плане" : "В мой план"}</Txt>
                    </Press>
                  </View>
                </Card>
              </Animated.View>
            );
          })}
      </ScrollView>
      {items && <Txt v="tiny" color="faint">Источники: Devpost, Codeforces и CodeChef. Даты и условия — от организаторов; возраст и правила участия проверь на сайте ивента.</Txt>}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  date: { width: 46, height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
  btn: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8 },
});
