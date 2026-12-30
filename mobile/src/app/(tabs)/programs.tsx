import { router, useLocalSearchParams, type Href } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { countryName } from "@/lib/countries";
import { MAJORS } from "@/lib/profileConst";
import type { Major } from "@/lib/types";
import { FIT_LABEL_NAMES } from "@/lib/scoring/fit";
import {
  LABEL_DEFAULT, NO_FILTERS, applyFilters, byLabel, countriesOf, labelCounts, moreFilters, rowsOf, sortRows, tabCount,
  type Filters, type LabelFilter, type ListTab, type Row, type SortKey, type Where,
} from "@/lib/uniList";
import { useLang, tr } from "~/i18n";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { FilterSheet } from "~/features/unis/FilterSheet";
import { Glyph } from "~/features/unis/glyphs";
import { ChipBtn, ChipRow, Empty, Note, SearchBox, SmallBtn } from "~/features/unis/kit";
import { alertListLimit, alertNotSaved, toggleList, useMatchChanges, useUnis } from "~/features/unis/model";
import { refreshPool } from "~/features/unis/pool";
import { ProgramCard } from "~/features/unis/ProgramCard";
import { UniTabs, type UniTab } from "~/features/unis/Tabs";
import { WorldList, type WorldDone } from "~/features/unis/World";

// «Вузы»: Подбор / Мой список / Свои вузы / Все вузы мира — по тем же правилам, что страница программ сайта:
// один вуз — одна карточка (каталог + свои вузы + общая база без дублей), две отдельные метки по правилам кода,
// фильтры (метки, где учиться, страны, направление, стоимость, финансирование, язык обучения), порядок, сравнение.

const TABS: UniTab[] = ["match", "mine", "custom", "world"];

export default function Programs() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  useLang();
  const params = useLocalSearchParams<{ tab?: string; note?: string; at?: string; major?: string }>();
  const [tab, setTab] = useState<UniTab>("match");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [labels, setLabels] = useState<Record<ListTab, LabelFilter>>(LABEL_DEFAULT);
  const [backupOnly, setBackupOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("fit");
  const [moreOpen, setMoreOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const listRef = useRef<FlatList<Row>>(null);
  const u = useUnis(filters.major);
  const { changes, hide } = useMatchChanges(u.full, u.pool.loading, u.store.matchSnap);

  // Переход с других экранов: /programs?tab=custom&note=…&at=… (после «Добавить и оценить», сохранения своего вуза),
  // /programs?major=<направление> — подбор по направлению (из профориентации).
  const pkey = `${params.tab ?? ""}|${params.note ?? ""}|${params.at ?? ""}|${params.major ?? ""}`;
  const [seen, setSeen] = useState("|||");
  if (pkey !== seen) {
    setSeen(pkey);
    if (params.tab && (TABS as string[]).includes(params.tab)) setTab(params.tab as UniTab);
    if (params.note) setNote(params.note);
    if (params.major && (MAJORS as readonly string[]).includes(params.major)) {
      setTab("match");
      setFilters({ ...NO_FILTERS, major: params.major as Major });
    }
  }

  const lists = u.lists;
  const listTab: ListTab = tab === "world" ? "match" : tab;
  const label = labels[listTab];
  const tabRows = lists ? rowsOf(lists, listTab) : [];
  const base = applyFilters(tabRows, filters);
  const counts = labelCounts(base);
  const filtered = sortRows(base.filter((i) => byLabel(label, i) && (!backupOnly || i.fit.isBackup)), sort);
  const presentCountries = countriesOf(tabRows, countryName);
  const hasBackup = Boolean(lists?.all.some((i) => i.fit.isBackup));
  const anyFilter = Boolean(filters.q) || moreFilters(filters) > 0 || label !== LABEL_DEFAULT[listTab] || backupOnly || filters.where !== "all" || sort !== "fit";
  const moreCount = moreFilters(filters) + (sort !== "fit" ? 1 : 0);
  const mineCount = lists ? tabCount(lists, "mine") : u.store.myPrograms?.length ?? 0;

  const setLabel = (v: LabelFilter) => setLabels((x) => ({ ...x, [listTab]: v }));
  const reset = () => { setFilters(NO_FILTERS); setLabels(LABEL_DEFAULT); setBackupOnly(false); setSort("fit"); };
  const go = (k: UniTab) => { setTab(k); listRef.current?.scrollToOffset({ offset: 0, animated: false }); };
  const onWorldDone = (d: WorldDone) => {
    setNote(d.note);
    if (d.tab) go(d.tab);
  };
  const toggle = async (id: string) => {
    if (!lists) return;
    const r = await toggleList(lists, id, u.limits);
    if (r === "limit") alertListLimit(u.limits);
    else if (r === "error") alertNotSaved();
  };
  const onRefresh = async () => {
    setPulling(true);
    refreshPool(u.profile?.targetCountries ?? []);
    await refresh();
    setPulling(false);
  };

  const labelChips = ([
    ["eligible", "Подходящие", counts.eligible],
    ["high", FIT_LABEL_NAMES.high, counts.high],
    ["realistic", FIT_LABEL_NAMES.realistic, counts.realistic],
    ["ambitious", FIT_LABEL_NAMES.ambitious, counts.ambitious],
    ["not_eligible", FIT_LABEL_NAMES.not_eligible, counts.not_eligible],
    ["all", "Все", counts.all],
  ] as const).filter(([k, , n]) => n > 0 || (label === k && !backupOnly));

  const header = (
    <View style={{ gap: 14 }}>
      <Animated.View entering={FadeInDown.duration(450)} style={{ gap: 4 }}>
        <Txt v="eyebrow">Вузы</Txt>
        <Txt v="h1">Программы и <Txt v="h1" serif style={{ color: t.acc }}>гранты</Txt></Txt>
        <Txt v="small" color="muted" style={{ marginTop: 4 }}>Две отдельные оценки — поступление и финансирование — по каждой программе, без процентов. Свои вузы можно добавить из справочника 10 000+.</Txt>
      </Animated.View>
      <UniTabs
        value={tab}
        onChange={go}
        items={[
          { key: "match", label: "Подбор", count: lists ? String(tabCount(lists, "match")) : "…", icon: "spark" },
          { key: "mine", label: "Мой список", count: u.isPro ? String(mineCount) : `${mineCount} из ${u.limits.myPrograms}`, icon: "star" },
          { key: "custom", label: "Свои вузы", count: lists ? String(tabCount(lists, "custom")) : "…", icon: "pen" },
          { key: "world", label: "Все вузы мира", count: "10 000+", icon: "globe" },
        ]}
      />
      {note ? <Animated.View entering={FadeIn.duration(250)}><Note icon="check" onClose={() => setNote(null)}>{note}</Note></Animated.View> : null}
      {changes ? (
        <Animated.View entering={FadeIn.duration(250)}>
          <Note tone="good" icon="refresh" onClose={hide}>
            <Txt v="small" style={{ color: t.good }}>Подбор обновился после изменений в профиле</Txt>
            {[...changes.up, ...changes.down].slice(0, 4).map((c) => (
              <View key={c.id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6 }}>
                <Txt v="tiny" noTranslate>{c.university}:</Txt>
                <Txt v="tiny" color="muted">{FIT_LABEL_NAMES[c.from]}</Txt>
                <Icon name="chevron" size={12} color={t.muted} />
                <Txt v="tiny">{FIT_LABEL_NAMES[c.to]}</Txt>
              </View>
            ))}
            {changes.up.length + changes.down.length > 4 ? <Txt v="tiny" color="muted">{`и ещё ${changes.up.length + changes.down.length - 4}`}</Txt> : null}
          </Note>
        </Animated.View>
      ) : null}
      {tab === "match" && lists && lists.all.length > 0 && !hasBackup ? (
        <Note tone="orange" icon="shield">В подборке нет запасного варианта — программы, которая тебе подходит по требованиям и которую семья может оплатить без гранта. Посмотри вузы Узбекистана или пересмотри бюджет в профиле.</Note>
      ) : null}
    </View>
  );

  if (tab === "world") {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <WorldList
          header={header}
          lists={lists}
          catalog={u.catalog}
          limits={u.limits}
          major={filters.major ?? u.profile?.major ?? "cs"}
          myCountries={u.profile?.targetCountries ?? []}
          onDone={onWorldDone}
          padTop={ins.top + 14}
          padBottom={ins.bottom + 110}
        />
      </View>
    );
  }

  const listHeader = (
    <View style={{ gap: 14 }}>
      {header}
      {tab === "custom" && tabRows.length > 0 ? (
        <Card enamel="navy" style={{ gap: 10 }}>
          <Txt v="title" color="white">Вуза нет в подборе?</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>Найди его в справочнике — стоимость и требования соберутся сами.</Txt>
          <Button title="Добавить свой вуз" icon={<Icon name="plus" size={18} color={t.onCta} />} onPress={() => go("world")} />
        </Card>
      ) : null}
      {lists ? (
        <>
          <SearchBox value={filters.q} onChange={(q) => setFilters({ ...filters, q })} placeholder={tr("Поиск по вузу, программе или городу")} />
          <ChipRow>
            {labelChips.map(([k, l, n]) => <ChipBtn key={k} label={l} count={n} on={label === k && !backupOnly} onPress={() => { setLabel(k); setBackupOnly(false); }} />)}
            {counts.backup > 0 || backupOnly ? (
              <ChipBtn label="Запасные" count={counts.backup} on={backupOnly} onPress={() => setBackupOnly(!backupOnly)} icon={<Glyph name="shield" size={14} color={backupOnly ? t.bg : t.ink} />} />
            ) : null}
          </ChipRow>
          <Segmented<Where> items={[{ key: "all", label: "Везде" }, { key: "abroad", label: "За рубежом" }, { key: "local", label: "Узбекистан" }]} value={filters.where} onChange={(where) => setFilters({ ...filters, where })} />
          <View style={styles.row}>
            <Press onPress={() => setMoreOpen(true)} haptic="select" style={[styles.more, { borderColor: moreCount ? t.accent : t.line2, backgroundColor: moreCount ? t.infoBg : t.fill }]}>
              <Glyph name="sliders" size={17} color={moreCount ? t.accent : t.ink} />
              <Txt v="small" style={{ color: moreCount ? t.accent : t.ink }}>{moreCount ? `Ещё фильтры · ${moreCount}` : "Ещё фильтры"}</Txt>
            </Press>
            {anyFilter ? (
              <Press onPress={reset} haptic="select" style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 6 }}>
                <Txt v="small" color="accent">Сбросить</Txt>
              </Press>
            ) : null}
            {tab === "mine" && tabRows.length >= 2 ? (
              <Press onPress={() => router.push("/compare" as Href)} haptic="select" style={[styles.more, { marginLeft: "auto", borderColor: t.line2, backgroundColor: t.fill }]}>
                <Glyph name="compare" size={17} color={t.ink} />
                <Txt v="small">Сравнить</Txt>
              </Press>
            ) : null}
          </View>
          <Txt v="tiny" color="faint">
            {`Найдено: ${filtered.length}`}
            {tab === "match" && lists.pooled.length > 0 ? ` · из них из общей базы вузов: ${filtered.filter((i) => i.program.pooled).length}` : ""}
            {tab === "match" && u.pool.loading ? " · подгружаем вузы из общей базы…" : ""}
            {tab === "match" && !u.pool.loading && u.pool.growing ? " · база по твоим странам пополняется, новые вузы появятся сами" : ""}
          </Txt>
        </>
      ) : null}
    </View>
  );

  const empty = !u.me || !u.content ? (
    <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Card key={i} style={{ gap: 8 }}><Skeleton w="70%" h={18} /><Skeleton w="45%" h={13} /><Skeleton w="85%" h={22} r={11} /><Skeleton w="60%" h={13} /></Card>)}</View>
  ) : !u.profile ? (
    <Empty icon="info" title="Подбор появится после анкеты" text="Подбор вузов считается по твоему профилю." action={<Button title="Заполнить анкету" onPress={() => router.push("/quiz" as Href)} />} />
  ) : tabRows.length > 0 ? (
    <Empty icon="sliders" title="Под эти фильтры ничего нет" text="Сними часть фильтров или поищи по-другому." action={<SmallBtn title="Сбросить фильтры" onPress={reset} />} />
  ) : tab === "mine" ? (
    <Empty icon="building" title="В твоём списке пока пусто" text="Добавь программы из подбора звёздочкой — они появятся здесь, на главной и в плане." action={<Button title="Открыть подбор" onPress={() => go("match")} />} />
  ) : tab === "custom" ? (
    <Empty icon="building" title="Своих вузов пока нет" text="Найди вуз в справочнике из 10 000+ вузов — данные соберутся сами." action={<Button title="Добавить свой вуз" icon={<Icon name="plus" size={18} color={t.onCta} />} onPress={() => go("world")} />} />
  ) : (
    <Empty icon="building" title="Под твои страны и направления программ пока нет" text="Посмотри все вузы мира или поменяй страны в профиле." action={<Button title="Все вузы мира" onPress={() => go("world")} />} />
  );

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <FlatList
        ref={listRef}
        data={u.me && u.content && u.profile ? filtered : []}
        keyExtractor={(i) => i.program.id}
        ListHeaderComponent={listHeader}
        ListHeaderComponentStyle={{ marginBottom: 14 }}
        renderItem={({ item, index }) => (
          <Animated.View entering={index < 8 ? FadeInDown.delay(index * 45).duration(380) : undefined} style={{ marginBottom: 12 }}>
            <ProgramCard
              row={item}
              inList={Boolean(lists?.mine.has(item.program.id))}
              onToggle={() => void toggle(item.program.id)}
              onOpen={() => router.push({ pathname: "/program/[id]", params: { id: item.program.id } } as unknown as Href)}
            />
          </Animated.View>
        )}
        ListEmptyComponent={empty}
        ListFooterComponent={filtered.length ? <Txt v="tiny" color="faint" style={{ marginTop: 4 }}>Звёздочка — добавить в «Мой список». Метки ставит код по правилам, это не шанс поступления.</Txt> : undefined}
        initialNumToRender={6}
        windowSize={9}
        maxToRenderPerBatch={8}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: ins.top + 14, paddingBottom: ins.bottom + 110, paddingHorizontal: 18 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void onRefresh()} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      />
      <FilterSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        filters={filters}
        setFilters={setFilters}
        sort={sort}
        setSort={setSort}
        countries={presentCountries}
        languages={u.profile?.languages}
        onReset={reset}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  more: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, minHeight: 40 },
});
