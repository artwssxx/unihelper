import * as WebBrowser from "expo-web-browser";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { FORMAT_LABEL, eventFormat, rankEvents, typeName, upcoming, whenText, type EventItem } from "@/lib/content/events";
import { SITE } from "~/lib/config";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Screen } from "~/ui/Screen";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";

const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
function dayBadge(iso: string) {
  if (!iso) return null;
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3);
  return { day: d.getUTCDate(), mon: MON[d.getUTCMonth()] };
}

export default function Events() {
  const { t } = useTheme();
  const { me, content, loading } = useData();
  const list = useMemo(() => {
    if (!content) return [];
    const major = me?.data.profile?.major as string | undefined;
    return upcoming(rankEvents(content.events, major, me?.data.profile?.city)) as EventItem[];
  }, [content, me]);
  return (
    <Screen onRefresh={refresh} refreshing={loading && !!me}>
      <Animated.View entering={FadeInDown.duration(450)} style={{ gap: 4 }}>
        <Txt v="eyebrow">Ивенты</Txt>
        <Txt v="h1">Олимпиады, хакатоны, <Txt v="h1" serif style={{ color: t.accent }}>школы</Txt></Txt>
      </Animated.View>
      {!content ? [0, 1, 2].map((i) => <Card key={i} style={{ gap: 8 }}><Skeleton w="30%" h={14} /><Skeleton w="80%" h={18} /><Skeleton w="50%" h={13} /></Card>)
        : list.length === 0 ? <Card><Txt color="muted">Ближайших ивентов пока нет — загляни позже.</Txt></Card>
        : list.map((e, i) => {
          const b = dayBadge(e.startsAt);
          return (
            <Animated.View key={e.id} entering={FadeInDown.delay(Math.min(i, 8) * 60).duration(420)}>
              <Press onPress={() => WebBrowser.openBrowserAsync(`${SITE}/e/${e.id}`)} scale={0.98}>
                <Card style={styles.row}>
                  <View style={[styles.date, { backgroundColor: t.dark ? "rgba(143,168,255,0.14)" : t.infoBg }]}>
                    {b ? <><Txt v="h3" color="accent">{b.day}</Txt><Txt v="tiny" color="accent">{b.mon}</Txt></> : <Icon name="calendar" color={t.accent} />}
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt v="tiny" color="eyebrow">{typeName(e).toUpperCase()} · {FORMAT_LABEL[eventFormat(e)]}</Txt>
                    <Txt v="title" numberOfLines={2}>{e.title}</Txt>
                    <Txt v="small" color="faint" numberOfLines={1}>{whenText(e)}{e.location ? ` · ${e.location}` : ""}</Txt>
                  </View>
                  <Icon name="chevron" size={20} color={t.faint} />
                </Card>
              </Press>
            </Animated.View>
          );
        })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  date: { width: 56, height: 62, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
