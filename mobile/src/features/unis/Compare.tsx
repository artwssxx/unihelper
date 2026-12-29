import type { ReactNode } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { countryName } from "@/lib/countries";
import { programCost, usdText, type CostPart } from "@/lib/costs";
import { CHECK_DEADLINES, freshDeadline } from "@/lib/deadlines";
import { programLangsLabel } from "@/lib/languages";
import type { FitResult, Program } from "@/lib/types";
import { FUNDING } from "~/lib/fit";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { FitPills } from "./FitPills";
import { Mono } from "./kit";

// Сравнение программ из «Моего списка» (как components/compare/CompareTable.tsx): деньги, метки правил, требования и сроки.
// Обучение и проживание — отдельно, неизвестное — «нет данных» (lib/costs.ts). Два вида: колонки листаются вбок или строки по пунктам.

type Item = { program: Program; fit: FitResult };
type Cell = { text?: string; node?: ReactNode; strong?: boolean; noTranslate?: boolean };

const money = (x: Pick<CostPart, "usd" | "low">) => (x.usd == null ? "нет данных" : x.usd > 0 ? usdText(x) ?? "нет данных" : "бесплатно");
const FUND_TYPE: Record<Program["funding"]["type"], string> = { none: "нет", partial: "частичное", full: "полное" };
const BASIS: Record<Program["funding"]["basis"], string> = { need: "по нужде (need-based)", merit: "за достижения (merit)", government: "государственный грант", none: "" };

export const ROWS: [string, (i: Item) => Cell][] = [
  ["Страна", ({ program: p }) => ({ text: `${countryName(p.country)}${p.city ? `, ${p.city}` : ""}` })],
  ["Оценка правил", ({ fit }) => ({ node: <FitPills fit={fit} /> })],
  ["Обучение в год", ({ program: p }) => ({ text: money(programCost(p).tuition) })],
  ["Проживание в год", ({ program: p }) => ({ text: money(programCost(p).living) })],
  ["Всего в год без гранта", ({ program: p }) => {
    const c = programCost(p);
    return { text: c.total == null ? "не посчитать" : money({ usd: c.total, low: c.lowTotal }), strong: true };
  }],
  ["Финансирование", ({ program: p }) => ({ text: [FUND_TYPE[p.funding.type], BASIS[p.funding.basis]].filter(Boolean).join(", ") })],
  ["Метка финансирования", ({ fit }) => ({ text: FUNDING[fit.funding.label] })],
  // Язык и порог: английский — через IELTS, другие языки — уровень CEFR (без английского трека IELTS не нужен).
  ["Язык обучения", ({ program: p }) => ({ text: programLangsLabel(p) })],
  ["SAT", ({ program: p }) => ({ text: p.requirements.satRequired ? "обязателен" : "не обязателен" })],
  ["Доля принятых", ({ program: p }) => ({ text: p.acceptanceRate != null ? `${Math.round(p.acceptanceRate * 100)} из 100` : "нет данных" })],
  ["Сроки", ({ program: p }) => {
    const d = freshDeadline(p.deadlineNote);
    return { text: d ?? CHECK_DEADLINES, noTranslate: Boolean(d && (p.isCustom || p.pooled)) };
  }],
];

/** Цвет метки программы в сравнении — из токенов темы. */
export const dotsOf = (t: ReturnType<typeof useTheme>["t"]) => [t.blue, t.acc, t.good, t.gold];

function CellView({ c }: { c: Cell }) {
  if (c.node) return <>{c.node}</>;
  return <Txt v={c.strong ? "title" : "small"} noTranslate={c.noTranslate}>{c.text ?? "—"}</Txt>;
}

/** Колонки: карточка на программу, листаются вбок с примагничиванием. */
export function CompareColumns({ items }: { items: Item[] }) {
  const { t } = useTheme();
  const DOTS = dotsOf(t);
  const { width } = useWindowDimensions();
  const w = Math.min(340, width - 72);
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(i) => i.program.id}
      showsHorizontalScrollIndicator={false}
      snapToInterval={w + 12}
      decelerationRate="fast"
      style={{ marginHorizontal: -18, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: 18, gap: 12 }}
      renderItem={({ item, index }) => (
        <Card style={{ width: w, gap: 2, padding: 16, borderTopWidth: 3, borderTopColor: DOTS[index % DOTS.length] }}>
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center", marginBottom: 10 }}>
            <Mono name={item.program.university} country={item.program.country} size={44} />
            <View style={{ flex: 1 }}>
              <Txt v="title" noTranslate numberOfLines={2}>{item.program.university}</Txt>
              <Txt v="tiny" color="faint" noTranslate numberOfLines={1}>{item.program.name}</Txt>
            </View>
          </View>
          {ROWS.map(([label, cell], i) => (
            <View key={label} style={[styles.colRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line2 }]}>
              <Txt v="tiny" color="faint">{label}</Txt>
              <CellView c={cell(item)} />
            </View>
          ))}
        </Card>
      )}
    />
  );
}

/** Строки: по каждому пункту — значения всех выбранных программ друг под другом, с цветной меткой программы. */
export function CompareRows({ items }: { items: Item[] }) {
  const { t } = useTheme();
  const DOTS = dotsOf(t);
  return (
    <View style={{ gap: 12 }}>
      {ROWS.map(([label, cell]) => (
        <Card key={label} style={{ gap: 10, padding: 16 }}>
          <Txt v="eyebrow" color="faint" style={{ fontSize: 11 }}>{label}</Txt>
          {items.map((i, n) => (
            <View key={i.program.id} style={[styles.line, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line2, paddingTop: 10 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={[styles.dot, { backgroundColor: DOTS[n % DOTS.length] }]} />
                <Txt v="tiny" color="muted" noTranslate numberOfLines={1} style={{ flex: 1 }}>{i.program.university}</Txt>
              </View>
              <View style={{ paddingLeft: 16 }}><CellView c={cell(i)} /></View>
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  colRow: { paddingVertical: 8, gap: 4 },
  line: { gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
