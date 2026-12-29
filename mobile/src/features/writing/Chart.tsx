import { useState } from "react";
import { View } from "react-native";
import Svg, { G, Line, Rect, Text as SvgText } from "react-native-svg";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";
import type { WritingChart } from "./types";

// Диаграмма Task 1 — столбцы по категориям, два года рядом (как BarChart у сайта в components/mock/WritingView.tsx).
// Шкала — «красивый» шаг 1/2/5 × 10ⁿ. Данные вымышленные (учебные); подписи — английские, как на экзамене.

export function BarChart({ chart }: { chart: WritingChart }) {
  const { t } = useTheme();
  const [w, setW] = useState(0);
  const colors = [t.blue, t.acc];
  const top = Math.max(...chart.categories.flatMap((c) => c.values), 1);
  const raw = top / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((x) => x >= raw) ?? raw;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
  const H = 190, pad = 34, foot = 24, head = 16;
  const plot = H - foot - head;
  const groupW = w ? (w - pad - 6) / chart.categories.length : 0;
  const bw = Math.max(10, Math.min(26, groupW / 2.6));
  const y = (v: number) => head + plot - (v / max) * plot;
  const label = `${chart.unit}: ${chart.categories.map((c) => `${c.label} — ${c.values.join(" / ")}`).join("; ")}`;
  return (
    <View style={{ gap: 8 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={label}>
        {w > 0 ? (
          <Svg width={w} height={H}>
            <SvgText x={0} y={10} fontSize={10.5} fill={t.faint} fontFamily={FONT.semi}>{chart.unit}</SvgText>
            {ticks.map((v) => (
              <G key={v}>
                <Line x1={pad} x2={w - 4} y1={y(v)} y2={y(v)} stroke={t.line} strokeWidth={1} />
                <SvgText x={pad - 6} y={y(v) + 3.5} fontSize={10} textAnchor="end" fill={t.faint} fontFamily={FONT.semi}>{String(v)}</SvgText>
              </G>
            ))}
            {chart.categories.map((c, ci) => {
              const cx = pad + ci * groupW + groupW / 2;
              const x0 = cx - (bw * c.values.length) / 2;
              return (
                <G key={c.label}>
                  {c.values.map((v, si) => {
                    const h = (v / max) * plot;
                    return (
                      <G key={si}>
                        <Rect x={x0 + si * bw + 1.5} y={y(v)} width={bw - 3} height={Math.max(1, h)} rx={4} fill={colors[si % colors.length]} />
                        <SvgText x={x0 + si * bw + bw / 2} y={y(v) - 4} fontSize={9.5} textAnchor="middle" fill={t.ink} fontFamily={FONT.bold}>{String(v)}</SvgText>
                      </G>
                    );
                  })}
                  <SvgText x={cx} y={H - 7} fontSize={10.5} textAnchor="middle" fill={t.muted} fontFamily={FONT.semi}>{c.label}</SvgText>
                </G>
              );
            })}
          </Svg>
        ) : (
          <View style={{ height: H }} />
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 16, justifyContent: "center" }}>
        {chart.series.map((s, i) => (
          <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: colors[i % colors.length] }} />
            <Txt v="tiny" color="muted" noTranslate>{s}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}
