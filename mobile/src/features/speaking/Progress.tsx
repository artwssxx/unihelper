import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { fmtNum } from "@/lib/format";
import { SPEAKING_KEYS, SPEAKING_SHORT, criteriaLine, speakingSeries, speakingStats, type SpeakingAttempt, type SpeakingMetric } from "@/lib/speakingHistory";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { shortDate } from "~/features/mocks/catalog";
import { BandBar } from "./Result";

// Динамика Speaking — как у сайта (components/speaking/SpeakingProgress.tsx): последний и лучший результат,
// график итога или одного из 4 критериев, попытки. Только баллы из store.speaking — без записей и текста.

const signed = (d: number) => (d > 0 ? `+${fmtNum(d)}` : d < 0 ? `−${fmtNum(-d)}` : "0");
const METRICS: [SpeakingMetric, string][] = [["overall", "Итог"], ...SPEAKING_KEYS.map((k): [SpeakingMetric, string] => [k, SPEAKING_SHORT[k]])];

export function SpeakingProgress({ list }: { list: SpeakingAttempt[] }) {
  const { t } = useTheme();
  const [metric, setMetric] = useState<SpeakingMetric>("overall");
  const st = speakingStats(list);
  if (!st.last) return null;
  const pts = speakingSeries(list, metric, 12);
  return (
    <Card style={{ gap: 16 }}>
      <View style={styles.head}>
        <Txt v="h3" style={{ flex: 1 }}>Динамика Speaking</Txt>
        <View style={[styles.pill, { backgroundColor: t.fill }]}><Txt v="tiny" color="muted">примерная оценка</Txt></View>
      </View>
      <View style={{ gap: 4 }}>
        <Txt v="num">{`≈ ${fmtNum(st.last.overall)}`}</Txt>
        <Txt v="tiny" color="faint">{`Последняя попытка, ${shortDate(st.last.finishedAt)}: диапазон ${fmtNum(st.last.low)}–${fmtNum(st.last.high)}. Примерная оценка, не официальный балл.`}</Txt>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Tile label="Лучший" value={st.best ? `≈ ${fmtNum(st.best.overall)}` : "—"} />
        <Tile label="К прошлой" value={st.delta == null ? "—" : signed(st.delta)} />
        <Tile label="Попыток" value={String(st.count)} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {METRICS.map(([k, label]) => {
          const on = k === metric;
          return (
            <Press key={k} onPress={() => setMetric(k)} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, { borderColor: on ? t.blue : t.line2, backgroundColor: on ? t.blue : "transparent" }]}>
              <Txt v="small" noTranslate={k !== "overall"} style={{ color: on ? "#ffffff" : t.ink }}>{label}</Txt>
            </Press>
          );
        })}
      </ScrollView>
      {pts.length ? (
        <Animated.View key={metric} entering={FadeIn.duration(260)}><Chart pts={pts} /></Animated.View>
      ) : (
        <Txt v="small" color="muted">{metric === "p" ? "Произношение не оценивалось: ответы были напечатаны." : "Нет оценок по этому критерию."}</Txt>
      )}
      <View style={{ gap: 12 }}>
        {st.criteria.map((c, i) => (
          <BandBar
            key={c.key}
            label={c.name}
            band={c.last}
            delay={200 + i * 100}
            note={c.last == null ? (c.key === "p" ? "Не оценивалось: ответы были напечатаны." : "Нет оценки.") : [c.best != null ? `лучший ≈ ${fmtNum(c.best)}` : null, c.delta != null ? `к прошлой ${signed(c.delta)}` : null].filter(Boolean).join(" · ")}
          />
        ))}
      </View>
      <View>
        <Txt v="title" style={{ marginBottom: 4 }}>Попытки</Txt>
        {[...list].reverse().slice(0, 8).map((a, i) => (
          <View key={a.id} style={[styles.att, i > 0 && { borderTopWidth: 1, borderTopColor: t.line }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="small" numberOfLines={1}>{shortDate(a.finishedAt)} · <Txt v="small" noTranslate>{a.topic || "IELTS Speaking"}</Txt></Txt>
              <Txt v="tiny" color="faint" noTranslate>{criteriaLine(a, fmtNum)}</Txt>
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <Txt v="title" style={{ fontVariant: ["tabular-nums"] }}>{`≈ ${fmtNum(a.overall)}`}</Txt>
              <Txt v="tiny" color="faint">{`${a.typed ? "текстом" : "голосом"} · ${a.source === "ai" ? "ИИ" : "по правилам"}`}</Txt>
            </View>
          </View>
        ))}
      </View>
      <Txt v="tiny" color="faint">В истории — только баллы, без записей и текста ответов. Мок Speaking — тренировка: в силу профиля и требования вузов он не идёт.</Txt>
    </Card>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: t.fill }]}>
      <Txt v="tiny" color="muted">{label}</Txt>
      <Txt v="title" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
    </View>
  );
}

/** Линия по попыткам (равный шаг), шкала band с запасом в 1 — рост на 0,5 видно и на телефоне. */
function Chart({ pts }: { pts: { id: string; at: string; v: number }[] }) {
  const { t } = useTheme();
  const [w, setW] = useState(0);
  const H = 160, L = 26, R = 10, T = 10, B = 8;
  const vs = pts.map((p) => p.v);
  const lo = Math.max(0, Math.min(4, Math.floor(Math.min(...vs)) - 1)), hi = Math.min(9, Math.max(8, Math.ceil(Math.max(...vs)) + 1));
  const x = (i: number) => (pts.length === 1 ? (L + w - R) / 2 : L + (i / (pts.length - 1)) * (w - L - R));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={pts.map((p) => `${shortDate(p.at)} ${fmtNum(p.v)}`).join(", ")}>
        {w > 0 ? (
          <Svg width={w} height={H}>
            {ticks.map((v) => (
              <Line key={v} x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.line} strokeWidth={1} />
            ))}
            {ticks.map((v) => (
              <SvgText key={`l${v}`} x={L - 8} y={y(v) + 4} fontSize={11} textAnchor="end" fill={t.faint} fontFamily={FONT.semi}>{String(v)}</SvgText>
            ))}
            {pts.length > 1 ? <Polyline points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} fill="none" stroke={t.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" /> : null}
            {pts.map((p, i) => (
              <Circle key={p.id} cx={x(i)} cy={y(p.v)} r={i === pts.length - 1 ? 6 : 4} fill={i === pts.length - 1 ? t.acc : t.blue} stroke={t.surface} strokeWidth={2} />
            ))}
          </Svg>
        ) : <View style={{ height: H }} />}
      </View>
      <View style={[styles.axis, { justifyContent: pts.length > 1 ? "space-between" : "center" }]}>
        <Txt v="tiny" color="faint">{shortDate(pts[0].at)}</Txt>
        {pts.length > 1 ? <Txt v="tiny" color="faint">{shortDate(pts[pts.length - 1].at)}</Txt> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tile: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, gap: 2 },
  chip: { minHeight: 38, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, justifyContent: "center" },
  att: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  axis: { flexDirection: "row", marginTop: 4, paddingLeft: 26 },
});
