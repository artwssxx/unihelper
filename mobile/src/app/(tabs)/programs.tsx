import { useMemo, useState } from "react";
import { TextInput, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { matchAll } from "~/lib/fit";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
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
  const profile = me?.data.profile;
  const all = useMemo(() => (profile && content ? matchAll(profile, content.programs) : []), [profile, content]);
  const list = useMemo(() => {
    const ids = new Set(me?.data.myPrograms ?? []);
    const base = tab === "mine" ? all.filter((m) => ids.has(m.program.id)) : all;
    const s = q.trim().toLowerCase();
    return s ? base.filter((m) => `${m.program.university} ${m.program.name} ${m.program.city}`.toLowerCase().includes(s)) : base;
  }, [all, tab, q, me]);

  return (
    <Screen onRefresh={refresh} refreshing={loading && !!me}>
      <Animated.View entering={FadeInDown.duration(450)} style={{ gap: 4 }}>
        <Txt v="eyebrow">Подбор</Txt>
        <Txt v="h1">Программы и <Txt v="h1" serif style={{ color: t.accent }}>гранты</Txt></Txt>
        <Txt v="small" color="muted" style={{ marginTop: 4 }}>Две отдельные оценки — поступление и финансирование. Без процентов шансов.</Txt>
      </Animated.View>
      <Segmented items={[{ key: "match", label: `Подбор · ${all.length}` }, { key: "mine", label: `Мой список · ${me?.data.myPrograms?.length ?? 0}` }]} value={tab} onChange={setTab} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 }}>
        <Icon name="search" size={18} color={t.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder="Вуз, программа или город" placeholderTextColor={t.faint} style={{ flex: 1, minHeight: 48, color: t.ink, fontFamily: FONT.regular, fontSize: 15 }} />
      </View>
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
