import { useFocusEffect } from "expo-router";
import { goSpeaking, goWritingResult } from "~/features/writing/nav";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fmtNum } from "@/lib/format";
import { refresh, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { pendingItems, storedResultIds } from "~/features/mocks/api";
import { SECTION_TITLE, glyphFor, historyOf, scoreText, shortDate, speakingOf, toneFor } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { Fact, GlyphBadge, RoundButton, goBack } from "~/features/mocks/ui";
import type { MockHistoryItem, SpeakingRow } from "~/features/mocks/types";
import { trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";

// История попыток: моки и Speaking одной лентой по месяцам (как «История попыток» на сайте), сверху — динамика SAT.

type Row = { kind: "mock"; at: string; m: MockHistoryItem } | { kind: "speaking"; at: string; s: SpeakingRow };
type Filter = "all" | "sat" | "ielts";

const monthName = (iso: string) => {
  const s = fmtDate(iso, { month: "long", year: "numeric", timeZone: "Asia/Tashkent" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export default function History() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me, loading } = useData();
  const [pending, setPending] = useState<MockHistoryItem[]>([]);
  const [stored, setStored] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState<Filter>("all");

  useFocusEffect(
    useCallback(() => {
      let off = false;
      pendingItems().then((p) => !off && setPending(p));
      storedResultIds().then((s) => !off && setStored(s));
      return () => { off = true; };
    }, []),
  );

  const mocks = historyOf(me, pending);
  const speaking = speakingOf(me);
  const rows: Row[] = [
    ...mocks.map((m): Row => ({ kind: "mock", at: m.finishedAt, m })),
    ...speaking.map((s): Row => ({ kind: "speaking", at: s.finishedAt, s })),
  ]
    .filter((r) => filter === "all" || (filter === "sat" ? r.kind === "mock" && r.m.exam === "sat" : r.kind === "speaking" || r.m.exam === "ielts"))
    .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  const groups: { key: string; label: string; rows: Row[]; start: number }[] = [];
  rows.forEach((r, i) => {
    const key = r.at.slice(0, 7);
    const g = groups.at(-1);
    if (g?.key === key) g.rows.push(r);
    else groups.push({ key, label: monthName(r.at), rows: [r], start: i });
  });
  const satFull = mocks.filter((m) => m.exam === "sat" && !m.part && m.status === "completed" && m.scoreLow && m.scoreHigh).reverse();

  const open = (r: Row) => {
    if (r.kind === "speaking") return goSpeaking();
    if (stored.has(r.m.attemptId)) return nav.result(r.m.attemptId);
    if (r.m.section === "writing") return goWritingResult(r.m.attemptId);
    if (r.m.section === "listening") return nav.web(`/mocks/result/${r.m.attemptId}`, "IELTS Listening");
  };
  const canOpen = (r: Row) => r.kind === "speaking" || stored.has(r.m.attemptId) || r.m.section === "writing" || r.m.section === "listening";

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 32, gap: 16 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!me} onRefresh={refresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <RoundButton glyph="back" label="Назад" onPress={() => goBack("/mocks")} />
        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 6 }}>
          <Txt v="eyebrow">Моки и Speaking</Txt>
          <Txt v="h1">История попыток</Txt>
          <Txt color="muted">Баллы — примерная оценка, не официальный результат. Разбор открывается на телефоне, где проходил мок.</Txt>
        </Animated.View>

        {satFull.length >= 2 ? (
          <Animated.View entering={FadeInDown.delay(100).duration(500)}><SatTrend items={satFull} /></Animated.View>
        ) : null}

        <Segmented<Filter> items={[{ key: "all", label: "Все" }, { key: "sat", label: "SAT" }, { key: "ielts", label: "IELTS" }]} value={filter} onChange={setFilter} />

        {!me ? (
          <View style={{ gap: 10 }}>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={68} r={20} />)}
          </View>
        ) : rows.length === 0 ? (
          <Card style={{ alignItems: "center", gap: 10, paddingVertical: 28 }}>
            <View style={[styles.empty, { backgroundColor: t.infoBg }]}><Glyph name="history" size={26} color={t.accent} /></View>
            <Txt v="h3">Пока пусто</Txt>
            <Txt color="muted" style={{ textAlign: "center" }}>Пройди первый мок — результат и разбор появятся здесь.</Txt>
            <Button title="Выбрать мок" onPress={() => goBack("/mocks")} style={{ alignSelf: "stretch", marginTop: 6 }} />
          </Card>
        ) : (
          groups.map((g) => (
            <View key={g.key} style={{ gap: 8 }}>
              <Txt v="eyebrow" color="faint" style={{ marginTop: 4 }}>{g.label}</Txt>
              <Card style={{ padding: 0, overflow: "hidden" }}>
                {g.rows.map((r, i) => (
                  <Animated.View key={r.kind === "mock" ? r.m.attemptId : `s-${r.s.id}`} entering={FadeInDown.delay(Math.min(g.start + i, 12) * 40).duration(380)}>
                    <HistoryRow r={r} last={i === g.rows.length - 1} open={canOpen(r)} onPress={() => open(r)} />
                  </Animated.View>
                ))}
              </Card>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function HistoryRow({ r, last, open, onPress }: { r: Row; last: boolean; open: boolean; onPress: () => void }) {
  const { t } = useTheme();
  const section = r.kind === "mock" ? r.m.section : "speaking";
  const title = r.kind === "mock" ? SECTION_TITLE[r.m.section] : "IELTS · Speaking";
  const meta = r.kind === "mock"
    ? [shortDate(r.m.finishedAt), r.m.mode === "hard" ? "хард" : "лёгкий", r.m.part].filter(Boolean).join(" · ")
    : [shortDate(r.s.finishedAt), r.s.typed ? "текстом" : "голосом"].join(" · ");
  const sc = r.kind === "mock" ? scoreText(r.m) : { main: `band ≈ ${fmtNum(r.s.overall)}`, sub: `${fmtNum(r.s.low)}–${fmtNum(r.s.high)}` as string | undefined, bad: false };
  return (
    <Press onPress={onPress} disabled={!open} scale={0.985} style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <GlyphBadge glyph={glyphFor(section)} tone={toneFor(section)} size={38} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="title" numberOfLines={1}>{title}</Txt>
        <Txt v="tiny" color="faint" numberOfLines={1}>{meta}</Txt>
      </View>
      <View style={{ alignItems: "flex-end", gap: 1 }}>
        <Txt style={{ fontFamily: FONT.heavy, fontSize: 15.5, lineHeight: 20, color: sc.bad ? t.bad : t.ink }}>{sc.main}</Txt>
        {sc.sub ? <Txt v="tiny" color="faint">{sc.sub}</Txt> : null}
      </View>
      {open ? <Icon name="chevron" size={18} color={t.faint} /> : <View style={{ width: 18 }} />}
    </Press>
  );
}

/** Динамика полных SAT-моков: середина диапазона по каждой секции. */
function SatTrend({ items }: { items: MockHistoryItem[] }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const W = width - 36 - 36, H = 120, padY = 12;
  const mids = items.map((m) => ((m.scoreLow ?? 0) + (m.scoreHigh ?? 0)) / 2);
  const lo = Math.max(200, Math.floor((Math.min(...mids) - 40) / 50) * 50);
  const hi = Math.min(800, Math.ceil((Math.max(...mids) + 40) / 50) * 50);
  const x = (i: number) => (items.length === 1 ? W / 2 : (i / (items.length - 1)) * (W - 16) + 8);
  const y = (v: number) => padY + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - padY * 2);
  const series = (["math", "rw"] as const).map((s) => ({
    s,
    color: s === "math" ? t.blue : t.acc,
    pts: items.map((m, i) => ({ m, i })).filter(({ m }) => m.section === s).map(({ m, i }) => ({ x: x(i), y: y(((m.scoreLow ?? 0) + (m.scoreHigh ?? 0)) / 2) })),
  }));
  const last = items.at(-1)!;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Txt v="h3">Динамика SAT</Txt>
        <Fact text="примерная оценка" />
      </View>
      <Svg width={W} height={H}>
        {[lo, (lo + hi) / 2, hi].map((v) => <Line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke={t.line} strokeWidth={1} strokeDasharray="4 6" />)}
        {series.map((se) => (
          <Polyline key={se.s} points={se.pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={se.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {series.map((se) => se.pts.map((p, i) => <Circle key={`${se.s}${i}`} cx={p.x} cy={p.y} r={i === se.pts.length - 1 ? 5 : 3.5} fill={t.surface} stroke={se.color} strokeWidth={2.5} />))}
      </Svg>
      <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap" }}>
        {series.filter((se) => se.pts.length).map((se) => (
          <View key={se.s} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: se.color }} />
            <Txt v="tiny" color="muted">{se.s === "math" ? "Math" : "Reading & Writing"}</Txt>
          </View>
        ))}
        <Txt v="tiny" color="faint" style={{ marginLeft: "auto" }}>{trf("шкала #–# · последний #", lo, hi, shortDate(last.finishedAt))}</Txt>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  empty: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 66 },
});
