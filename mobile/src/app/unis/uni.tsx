import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { evaluateProgram } from "@/lib/scoring/fit";
import type { Major, Profile } from "@/lib/types";
import { withOfficialFacts } from "@/lib/uniFacts";
import { programFromProfile } from "@/lib/uniProfile";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { CatalogPrograms } from "~/features/unis/CatalogPrograms";
import { findHit, useUniProfile, type Hit } from "~/features/unis/api";
import { CatalogFacts, OfficialFacts, UniMeta } from "~/features/unis/Facts";
import { FitPills } from "~/features/unis/FitPills";
import { Glyph } from "~/features/unis/glyphs";
import { LinkLine, Mono, Note, SmallBtn, TopBar } from "~/features/unis/kit";
import { useUnis } from "~/features/unis/model";
import { UniAbout } from "~/features/unis/UniAbout";
import { afterWorld, openManual } from "~/features/unis/World";
import { useAddFromWorld } from "~/features/unis/world";

// Вуз из справочника «Все вузы мира»: оценка по профилю сразу (без добавления), официальные данные отдельно от карточки ИИ,
// факты источников, программы национальных баз, полная карточка «О вузе» и «Добавить в подборку и оценить» в одно нажатие.

export default function UniScreen() {
  const params = useLocalSearchParams<{ name?: string; country?: string; web?: string }>();
  const name = String(params.name ?? ""), country = String(params.country ?? "").toUpperCase();
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const u = useUnis();
  const [hit, setHit] = useState<Hit | null>(null);
  const [done, setDone] = useState<{ note: string | null; tab: "mine" | "custom" | null } | null>(null);
  const major: Major = u.profile?.major ?? "cs";
  const adder = useAddFromWorld({ lists: u.lists, catalog: u.catalog, limits: u.limits, major });

  useEffect(() => {
    let off = false;
    if (!name || !country) return;
    findHit(name, country).then((h) => { if (!off) setHit(h ?? { name, country, web: params.web ?? null, programId: null, facts: null }); });
    return () => { off = true; };
  }, [name, country, params.web]);

  const ref = useMemo(() => ({ name, country, web: hit?.web ?? params.web ?? null }), [name, country, hit?.web, params.web]);
  const h: Hit = hit ?? { name, country, web: ref.web, programId: null, facts: null };

  async function add() {
    const d = afterWorld(await adder.add(h));
    if (d && d.tab) setDone(d);
  }

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 130, paddingHorizontal: 18, gap: 16 }} showsVerticalScrollIndicator={false}>
        <TopBar />
        <Animated.View entering={FadeInDown.duration(420)} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <Mono name={name} country={country} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="h2" noTranslate>
              {name}
              {h.facts?.acronym && !name.includes(h.facts.acronym) ? <Txt v="h3" color="faint" noTranslate>{`  ${h.facts.acronym}`}</Txt> : null}
            </Txt>
            <UniMeta country={country} facts={h.facts} />
          </View>
        </Animated.View>
        {ref.web ? <LinkLine title="Официальный сайт" url={ref.web} /> : null}

        {done ? (
          <Animated.View entering={FadeIn.duration(250)}>
            <Card enamel="navy" style={{ gap: 10 }}>
              <Txt v="title" color="white">Готово</Txt>
              {done.note ? <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }}>{done.note}</Txt> : null}
              <Button title={done.tab === "mine" ? "Открыть «Мой список»" : "Открыть свои вузы"} onPress={() => router.navigate({ pathname: "/programs", params: { tab: done.tab ?? "custom", note: done.note ?? "", at: String(Date.now()) } } as unknown as Href)} />
            </Card>
          </Animated.View>
        ) : null}

        {u.profile && !h.programId ? <QuickFit hit={h} profile={u.profile} major={major} /> : null}
        <OfficialFacts country={country} facts={h.facts} />
        <CatalogFacts instId={h.facts?.instId ?? null} country={country} />
        {h.facts?.instId && h.facts.programs ? <CatalogPrograms instId={h.facts.instId} total={h.facts.programs} /> : null}
        <View style={{ gap: 10 }}>
          <Txt v="h2">О вузе</Txt>
          <UniAbout uni={ref} />
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: ins.bottom + 12, backgroundColor: t.tabBar, borderTopColor: t.line }]}>
        {h.programId ? (
          <Button title="Есть в каталоге — открыть оценку" icon={<Icon name="check" size={18} color={t.onCta} />} onPress={() => router.push({ pathname: "/program/[id]", params: { id: h.programId! } } as unknown as Href)} />
        ) : (
          <>
            {adder.failed ? (
              <Note tone="warn" icon="info">
                <Txt v="small" style={{ color: t.warn }}>Не удалось собрать данные автоматически.</Txt>
                <SmallBtn title="Заполнить вручную" icon={<Glyph name="edit" size={16} color={t.ink} />} onPress={() => openManual(h)} style={{ flexGrow: 0, alignSelf: "flex-start" }} />
              </Note>
            ) : null}
            <Button
              title={adder.adding ? (adder.retry ? "ИИ занят, пробуем ещё…" : "Добавляем…") : done ? "Уже в подборке — обновить" : "Добавить в подборку и оценить"}
              loading={Boolean(adder.adding)}
              icon={adder.adding ? undefined : <Icon name="plus" size={18} color={t.onCta} />}
              onPress={() => void add()}
            />
          </>
        )}
      </View>
    </View>
  );
}

/**
 * Оценка вуза по профилю ученика — сразу, без добавления в подборку и без лимита своих вузов.
 * Метки ставит код подбора (evaluateProgram) по карточке вуза; у вузов США — по официальной статистике.
 */
function QuickFit({ hit, profile, major }: { hit: Hit; profile: Profile; major: Major }) {
  const ref = useMemo(() => ({ name: hit.name, country: hit.country, web: hit.web }), [hit.name, hit.country, hit.web]);
  const { data, loading } = useUniProfile(ref);
  const fit = useMemo(() => (data ? evaluateProgram(profile, withOfficialFacts(programFromProfile(ref, data.profile, major), hit.facts)) : null), [data, profile, major, ref, hit.facts]);
  if (loading) {
    return (
      <Card style={{ gap: 10 }}>
        <Txt v="h3">Оценка по твоему профилю</Txt>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <ActivityIndicator size="small" />
          <Skeleton w="60%" h={22} r={11} />
        </View>
      </Card>
    );
  }
  if (!fit) return null;
  return (
    <Card style={{ gap: 10 }}>
      <Txt v="h3">Оценка по твоему профилю</Txt>
      <FitPills fit={fit} />
      <Txt v="tiny" color="faint">
        {hit.facts?.us
          ? "Считает UniHelper по официальной статистике США и карточке вуза, собранной ИИ, — сверь цифры на сайте. Причины и что усилить — после «Добавить в подборку»."
          : "Считает UniHelper по карточке вуза, собранной ИИ, — сверь цифры на сайте. Причины и что усилить — после «Добавить в подборку»."}
      </Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
