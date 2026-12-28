import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { matchAll } from "~/lib/fit";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { ProgramRow } from "~/ui/ProgramRow";
import { Screen } from "~/ui/Screen";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { FONT } from "~/theme/tokens";

export default function Programs() {
  const { t } = useTheme();
  const { me, content, loading } = useData();
  const [tab, setTab] = useState<"match" | "mine">("match");
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "fit" | "ambitious" | "funded">("all");
  const profile = me?.data.profile;
  const all = useMemo(() => (profile && content ? matchAll(profile, content.programs) : []), [profile, content]);
  const list = useMemo(() => {
    const ids = new Set(me?.data.myPrograms ?? []);
    const byTab = tab === "mine" ? all.filter((m) => ids.has(m.program.id)) : all;
    const base = byTab.filter((m) =>
      only === "fit" ? m.fit.admission.label === "high" || m.fit.admission.label === "realistic"
      : only === "ambitious" ? m.fit.admission.label === "ambitious"
      : only === "funded" ? m.fit.funding.label === "high" || m.fit.funding.label === "self_funded"
      : true);
    const s = q.trim().toLowerCase();
    return s ? base.filter((m) => `${m.program.university} ${m.program.name} ${m.program.city}`.toLowerCase().includes(s)) : base;
  }, [all, tab, q, me, only]);
  const count = (k: typeof only) => all.filter((m) => k === "fit" ? m.fit.admission.label === "high" || m.fit.admission.label === "realistic" : k === "ambitious" ? m.fit.admission.label === "ambitious" : k === "funded" ? m.fit.funding.label === "high" || m.fit.funding.label === "self_funded" : true).length;

  return (
    <Screen onRefresh={refresh} refreshing={loading && !!me}>
      <Animated.View entering={FadeInDown.duration(450)} style={{ gap: 4 }}>
        <Txt v="eyebrow">Вузы</Txt>
        <Txt v="h1">Программы и <Txt v="h1" serif style={{ color: t.acc }}>гранты</Txt></Txt>
        <Txt v="small" color="muted" style={{ marginTop: 4 }}>Две отдельные оценки — поступление и финансирование. Без процентов шансов.</Txt>
      </Animated.View>
      <Segmented items={[{ key: "match", label: `Подбор · ${all.length}` }, { key: "mine", label: `Мой список · ${me?.data.myPrograms?.length ?? 0}` }]} value={tab} onChange={setTab} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 }}>
        <Icon name="search" size={18} color={t.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder="Вуз, программа или город" placeholderTextColor={t.faint} style={{ flex: 1, minHeight: 48, color: t.ink, fontFamily: FONT.regular, fontSize: 15 }} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
        {([["all", "Все"], ["fit", "Реалистично"], ["ambitious", "Амбициозно"], ["funded", "Высокое финансирование"]] as const).map(([k, label]) => (
          <Press key={k} onPress={() => setOnly(k)} haptic="select" style={[styles.chip, { backgroundColor: only === k ? t.ink : t.surface, borderColor: only === k ? t.ink : t.line }]}>
            <Txt v="small" style={{ color: only === k ? t.bg : t.ink }}>{label}</Txt>
            <Txt v="tiny" style={{ color: only === k ? t.bg : t.faint, opacity: 0.8 }}>{count(k)}</Txt>
          </Press>
        ))}
      </ScrollView>
      <Txt v="tiny" color="faint">Звёздочка — добавить в «Мой список». Метки ставит код по правилам, это не шанс поступления.</Txt>
      {!content ? (
        [0, 1, 2].map((i) => <Card key={i} style={{ gap: 8 }}><Skeleton w="70%" h={18} /><Skeleton w="45%" h={13} /><Skeleton w="85%" h={22} r={11} /></Card>)
      ) : !profile ? (
        <Card><Txt color="muted">Подбор появится после анкеты.</Txt></Card>
      ) : list.length === 0 ? (
        <Card><Txt color="muted">{tab === "mine" ? "В «Моём списке» пока ничего нет." : "Ничего не нашлось."}</Txt></Card>
      ) : (
        list.slice(0, 60).map((m, i) => (
          <Animated.View key={m.program.id} entering={FadeInDown.delay(Math.min(i, 8) * 55).duration(420)} layout={LinearTransition.springify().damping(18)}>
            <ProgramRow program={m.program} fit={m.fit} />
          </Animated.View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, minHeight: 40 },
});
