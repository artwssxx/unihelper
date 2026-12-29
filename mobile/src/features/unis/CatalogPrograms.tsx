import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { FR_APPLY_NOTE } from "@/lib/ingest/programs";
import { catalogProgramStats, catalogSource, DEGREE_LEVEL, tuitionYearly, type CatalogProgram, type DegreeLevel } from "@/lib/uniView";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { loadCatalogPrograms, type ProgramsRes } from "./api";
import { ChipBtn, ChipRow, LinkLine, SearchBox, SmallBtn } from "./kit";
import { tr } from "~/i18n";

// Программы вуза из национальных баз (официальные данные, без ИИ): Франция — Parcoursup и Mon Master,
// Австралия — CRICOS, США — College Scorecard по направлениям и другие. По 40 на страницу, уровень и поиск — фильтры.

const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");

export function CatalogPrograms({ instId, total }: { instId: string; total: number }) {
  const { t } = useTheme();
  const [level, setLevel] = useState<DegreeLevel | "">("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<CatalogProgram[]>([]);
  const [res, setRes] = useState<ProgramsRes | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      setLoading(true);
      const j = await loadCatalogPrograms({ id: instId, level, q, page }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (j) {
        setRes(j);
        setItems((prev) => (page === 0 ? j.items : [...prev, ...j.items]));
      }
      setLoading(false);
    }, q ? 300 : 0);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [instId, level, q, page]);

  const levels = Object.entries(res?.levels ?? {}) as [DegreeLevel, number][];
  const sources = [...new Map(items.map((p) => [p.source_id, catalogSource(p)])).entries()];
  const pick = (l: DegreeLevel | "") => { setLevel(l); setPage(0); };

  return (
    <Card style={{ gap: 12 }}>
      <Txt v="h3">Программы — официальные данные · {fmt(total)}</Txt>
      {levels.length > 1 ? (
        <ChipRow inset={18}>
          <ChipBtn label="Все" count={total} on={!level} onPress={() => pick("")} />
          {levels.map(([l, n]) => <ChipBtn key={l} label={DEGREE_LEVEL[l]} count={n} on={level === l} onPress={() => pick(l)} />)}
        </ChipRow>
      ) : null}
      {total > 8 ? <SearchBox value={q} onChange={(s) => { setQ(s); setPage(0); }} placeholder={tr("Поиск программы: computer, économie, nursing…")} /> : null}
      {loading && !items.length ? (
        <View style={{ gap: 10 }}>{[0, 1, 2].map((i) => <View key={i} style={{ gap: 6 }}><Skeleton w="80%" h={15} /><Skeleton w="50%" h={11} /></View>)}</View>
      ) : null}
      <View>
        {items.map((p, i) => {
          const stats = catalogProgramStats(p);
          const meta = [DEGREE_LEVEL[p.degree_level], p.field].filter(Boolean).join(" · ");
          return (
            <View key={p.id} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line2 }]}>
              <Txt v="title" noTranslate style={{ fontSize: 15 }}>{p.name}</Txt>
              <Txt v="tiny" color="faint">
                {meta}
                {p.city ? <Txt v="tiny" color="faint" noTranslate>{` · ${p.city}`}</Txt> : null}
                {p.academic_year ? <Txt v="tiny" color="faint"> · набор <Txt v="tiny" color="faint" noTranslate>{p.academic_year}</Txt></Txt> : null}
              </Txt>
              {stats.length ? (
                <View style={styles.chips}>
                  {stats.map((s) => (
                    <View key={s.k} style={[styles.chip, { backgroundColor: t.fill }]}>
                      <Txt v="tiny" color="faint">{s.k}</Txt>
                      <Txt v="tiny" style={{ fontFamily: FONT.heavy }}>{s.v}</Txt>
                    </View>
                  ))}
                </View>
              ) : null}
              {p.tuition_note && p.tuition_min != null && !tuitionYearly(p) ? <Txt v="tiny" color="faint">{p.tuition_note}</Txt> : null}
              {p.official_url ? <LinkLine small title="Страница программы" url={p.official_url} /> : null}
            </View>
          );
        })}
      </View>
      {!loading && res && res.total === 0 ? <Txt v="small" color="muted">Под этот поиск программ нет.</Txt> : null}
      {res && items.length < res.total ? (
        <SmallBtn
          title={loading ? "Загружаем…" : `Показать ещё (${fmt(res.total - items.length)})`}
          icon={loading ? <ActivityIndicator size="small" color={t.accent} /> : undefined}
          disabled={loading}
          onPress={() => setPage(page + 1)}
        />
      ) : null}
      {sources.length || items.length ? (
        <View style={{ gap: 4 }}>
          {sources.map(([id, s]) => (
            <Txt key={id} v="tiny" color="faint">Источник: <Txt v="tiny" color="faint" noTranslate={!s.known}>{s.label}</Txt></Txt>
          ))}
          {items.some((p) => p.source_id === "parcoursup" || p.source_id === "mon_master") ? <Txt v="tiny" color="faint">{FR_APPLY_NOTE}</Txt> : null}
          {items.some((p) => p.source_id === "parcoursup") ? <Txt v="tiny" color="faint">«Предложение получили» — доля кандидатов основной фазы, которым программа предложила место; это не шанс поступления.</Txt> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 10, gap: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  chip: { flexDirection: "row", alignItems: "baseline", gap: 5, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
});
