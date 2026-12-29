import { router, type Href } from "expo-router";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { countryName } from "@/lib/countries";
import type { PlanLimits } from "@/lib/plans";
import type { Major, Program } from "@/lib/types";
import type { Lists } from "@/lib/uniList";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { browse, type BrowseRes, type Hit } from "./api";
import { FactChips, UniMeta } from "./Facts";
import { Glyph } from "./glyphs";
import { ChipBtn, ChipRow, Empty, LinkLine, Mono, SearchBox, Sheet, SmallBtn } from "./kit";
import { worldNote, type WorldResult } from "./model";
import { hitKeyOf, useAddFromWorld } from "./world";
import { tr } from "~/i18n";

// «Все вузы мира»: 10 000+ вузов из открытого справочника — поиск, страна, бесконечная лента по 24.
// Карточку вуза и данные для оценки собирает система (общий кеш, ИИ один раз для всех) — ученик ничего не заполняет.

export type WorldDone = { tab: "mine" | "custom" | null; note: string | null };

/** Куда вести после «Добавить и оценить» и что написать. */
export function afterWorld(r: WorldResult | null): WorldDone | null {
  if (!r) return null;
  const note = worldNote(r);
  if (r.kind === "catalog") {
    router.push({ pathname: "/program/[id]", params: { id: r.id } } as unknown as Href);
    return { tab: null, note };
  }
  if (r.kind === "pooled") return { tab: "mine", note };
  if (r.kind === "own" || r.kind === "new") return { tab: "custom", note };
  return null;
}

export const openUni = (h: Pick<Hit, "name" | "country" | "web">) =>
  router.push({ pathname: "/unis/uni", params: { name: h.name, country: h.country, ...(h.web ? { web: h.web } : {}) } } as unknown as Href);
export const openManual = (h: { name: string; country?: string; web?: string | null }) =>
  router.push({ pathname: "/unis/add", params: { name: h.name, ...(h.country ? { country: h.country } : {}), ...(h.web ? { web: h.web } : {}) } } as unknown as Href);

type Props = {
  header: ReactElement;
  lists: Lists | null;
  catalog: Program[];
  limits: PlanLimits;
  major: Major;
  myCountries: string[];
  onDone: (d: WorldDone) => void;
  padTop: number;
  padBottom: number;
};

export function WorldList({ header, lists, catalog, limits, major, myCountries, onDone, padTop, padBottom }: Props) {
  const { t } = useTheme();
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Hit[]>([]);
  const [meta, setMeta] = useState<Omit<BrowseRes, "items" | "facets"> | null>(null);
  const [facets, setFacets] = useState<BrowseRes["facets"]>();
  const [loading, setLoading] = useState(true);
  const [failedNet, setFailedNet] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [nonce, setNonce] = useState(0);
  const adder = useAddFromWorld({ lists, catalog, limits, major });

  useEffect(() => {
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      setLoading(true);
      const r = await browse({ q, country, page, facets: !facets }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setLoading(false);
      setPulling(false);
      if (!r) { setFailedNet(true); return; }
      setFailedNet(false);
      setItems((prev) => (page === 1 ? r.items : [...prev, ...r.items.filter((h) => !prev.some((x) => hitKeyOf(x) === hitKeyOf(h)))]));
      setMeta({ total: r.total, totalWorld: r.totalWorld, page: r.page, pages: r.pages });
      if (r.facets) setFacets(r.facets);
    }, q && page === 1 ? 280 : 0);
    return () => { clearTimeout(id); ctrl.abort(); };
    // facets берём один раз
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, country, page, nonce]);

  const search = (s: string) => { setQ(s); setPage(1); };
  const pickCountry = (c: string) => { setCountry(c); setPage(1); setSheet(false); };
  const more = () => { if (!loading && meta && page < meta.pages) setPage(page + 1); };

  async function add(h: Hit) {
    const d = afterWorld(await adder.add(h));
    if (d) onDone(d);
  }

  const top = (
    <View style={{ gap: 14 }}>
      {header}
      <SearchBox value={q} onChange={search} placeholder={tr("Название вуза: Seoul, Budapest, Technical…")} />
      <ChipRow>
        <ChipBtn label={country && !myCountries.includes(country) ? countryName(country) : "Все страны"} on={Boolean(country && !myCountries.includes(country))} onPress={() => setSheet(true)} icon={<Glyph name="sliders" size={15} color={country && !myCountries.includes(country) ? t.bg : t.ink} />} />
        {myCountries.map((c) => <ChipBtn key={c} label={countryName(c)} on={country === c} onPress={() => pickCountry(country === c ? "" : c)} />)}
      </ChipRow>
      <Txt v="tiny" color="faint">Город и год основания — из открытого реестра вузов, у вузов США — официальная статистика приёма и стоимости. «Подробнее» — полная карточка: рейтинги, требования, стипендии и сроки. «Добавить и оценить» — вуз попадёт в подборку с оценкой по твоему профилю, заполнять ничего не нужно.</Txt>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Txt v="small" color="muted">{meta ? `Найдено: ${meta.total.toLocaleString("ru-RU")} из ${meta.totalWorld.toLocaleString("ru-RU")}` : "Загружаем…"}</Txt>
        {loading && items.length ? <ActivityIndicator size="small" color={t.accent} /> : null}
      </View>
    </View>
  );

  const manual = q.trim().length >= 2 && !loading ? (
    <Press onPress={() => openManual({ name: q.trim(), country: country || undefined })} haptic="select" style={[styles.manual, { borderColor: t.line2 }]}>
      <Icon name="plus" size={18} color={t.accent} />
      <Txt v="small" color="accent" style={{ flex: 1 }}>Нет в списке — добавить «<Txt v="small" color="accent" noTranslate>{q.trim()}</Txt>» вручную</Txt>
    </Press>
  ) : null;

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={hitKeyOf}
        ListHeaderComponent={top}
        ListHeaderComponentStyle={{ marginBottom: 14 }}
        renderItem={({ item, index }) => (
          <Animated.View entering={index < 8 ? FadeInDown.delay((index % 8) * 45).duration(380) : undefined} style={{ marginBottom: 12 }}>
            <WorldCard hit={item} adding={adder.adding === hitKeyOf(item)} retry={adder.retry} busy={Boolean(adder.adding)} failed={adder.failed === hitKeyOf(item)} onAdd={() => void add(item)} />
          </Animated.View>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Card key={i} style={{ gap: 8 }}><Skeleton w="70%" h={18} /><Skeleton w="40%" h={12} /><Skeleton w="90%" h={28} r={10} /></Card>)}</View>
          ) : failedNet ? (
            <Empty icon="refresh" title="Нет связи" text="Справочник не загрузился. Проверь интернет." action={<SmallBtn title="Повторить" onPress={() => setNonce(nonce + 1)} />} />
          ) : (
            <Empty icon="building" title="Ничего не нашли" text="Попробуй другое написание или убери фильтр страны." action={country ? <SmallBtn title="Все страны" onPress={() => pickCountry("")} /> : undefined} />
          )
        }
        ListFooterComponent={
          <View style={{ gap: 12 }}>
            {loading && items.length ? <ActivityIndicator color={t.accent} style={{ marginVertical: 12 }} /> : null}
            {manual}
          </View>
        }
        onEndReached={more}
        onEndReachedThreshold={0.6}
        initialNumToRender={6}
        windowSize={9}
        maxToRenderPerBatch={8}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: padTop, paddingBottom: padBottom, paddingHorizontal: 18 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { setPulling(true); setPage(1); setNonce(nonce + 1); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      />
      <CountrySheet open={sheet} onClose={() => setSheet(false)} facets={facets ?? []} value={country} onPick={pickCountry} />
    </>
  );
}

function WorldCard({ hit: h, adding, retry, busy, failed, onAdd }: { hit: Hit; adding: boolean; retry: number; busy: boolean; failed: boolean; onAdd: () => void }) {
  const { t } = useTheme();
  const site = h.web ? h.web.replace(/^https?:\/\//, "").replace(/\/$/, "") : null;
  return (
    <Press onPress={() => (h.programId ? router.push({ pathname: "/program/[id]", params: { id: h.programId } } as unknown as Href) : openUni(h))} scale={0.985}>
      <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Mono name={h.name} country={h.country} size={46} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="title" noTranslate numberOfLines={3}>
              {h.name}
              {h.facts?.acronym && !h.name.includes(h.facts.acronym) ? <Txt v="title" color="faint" noTranslate>{`  ${h.facts.acronym}`}</Txt> : null}
            </Txt>
            <UniMeta country={h.country} facts={h.facts} />
          </View>
        </View>
        <FactChips facts={h.facts} />
        {h.facts?.programs ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Glyph name="layers" size={15} color={t.accent} />
            <Txt v="tiny" color={h.programId ? "muted" : "accent"}>Программ в официальных базах: {h.facts.programs.toLocaleString("ru-RU")}</Txt>
          </View>
        ) : null}
        {site && h.web ? <LinkLine small title={site} url={h.web} noTranslate /> : null}
        <View style={styles.actions}>
          {h.programId ? (
            <SmallBtn title="Есть в каталоге — открыть оценку" icon={<Icon name="check" size={16} color={t.good} />} onPress={() => router.push({ pathname: "/program/[id]", params: { id: h.programId! } } as unknown as Href)} />
          ) : (
            <>
              <SmallBtn title="Подробнее" onPress={() => openUni(h)} />
              <SmallBtn
                primary
                title={adding ? (retry ? "ИИ занят, пробуем ещё…" : "Собираем данные…") : "Добавить и оценить"}
                icon={adding ? <ActivityIndicator size="small" color={t.onCta} /> : <Icon name="plus" size={16} color={t.onCta} />}
                disabled={busy}
                onPress={onAdd}
              />
            </>
          )}
        </View>
        {failed ? (
          <View style={[styles.failed, { backgroundColor: t.warnBg }]}>
            <Txt v="tiny" style={{ color: t.warn, flex: 1 }}>Не удалось собрать данные автоматически.</Txt>
            <Press onPress={() => openManual(h)} haptic="select" style={{ minHeight: 36, justifyContent: "center" }}>
              <Txt v="tiny" color="accent">Заполнить вручную</Txt>
            </Press>
          </View>
        ) : null}
      </View>
    </Press>
  );
}

/** Выбор страны: все страны справочника с числом вузов, поиск по названию. */
function CountrySheet({ open, onClose, facets, value, onPick }: { open: boolean; onClose: () => void; facets: { country: string; count: number }[]; value: string; onPick: (c: string) => void }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const named = facets.map((f) => ({ ...f, name: countryName(f.country) || f.country }));
    return s ? named.filter((f) => f.name.toLowerCase().includes(s) || f.country.toLowerCase() === s) : named;
  }, [facets, q]);
  return (
    <Sheet open={open} onClose={onClose} title="Страна">
      <SearchBox value={q} onChange={setQ} placeholder={tr("Найти страну")} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <ChipBtn label="Все страны" on={!value} onPress={() => onPick("")} />
        {list.map((f) => <ChipBtn key={f.country} label={f.name} count={f.count} on={value === f.country} onPress={() => onPick(f.country)} />)}
      </View>
      {!facets.length ? <Txt v="small" color="muted">Список стран загружается…</Txt> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 10 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  failed: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  manual: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderStyle: "dashed", borderRadius: 16, padding: 14 },
});
