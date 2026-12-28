import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import type { CoinState } from "@/lib/coins";
import { fmtNum } from "@/lib/format";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { ACH_GLYPH } from "./format";
import { Glyph } from "./glyphs";
import { Bar, Pill, SectionHead, alpha } from "./kit";

const FIRST = 4;

/** Достижения: сначала ближайшие к получению, потом полученные. Полученные — золотые медали, остальные — с замком и прогрессом. */
export function Achievements({ s }: { s: CoinState }) {
  const { t } = useTheme();
  const [all, setAll] = useState(false);
  const got = s.achievements.filter((a) => a.done).length;
  const list = [...s.achievements].sort((a, b) => Number(a.done) - Number(b.done) || b.value / b.target - a.value / a.target);
  const shown = all ? list : list.slice(0, FIRST);
  return (
    <View style={{ gap: 12 }}>
      <SectionHead eyebrow="Коллекция" title="Достижения" right={<Pill text={`получено: ${got} из ${s.achievements.length}`} fg={t.muted} bg={t.fill} />} />
      <View style={styles.grid}>
        {shown.map((a, i) => {
          const p = Math.min(1, a.target ? a.value / a.target : 0);
          const value = Number.isInteger(a.target) ? Math.min(a.value, a.target) : a.value;
          return (
            <Animated.View key={a.id} entering={FadeInDown.delay(Math.min(i, 6) * 50).duration(360)} layout={LinearTransition.springify().damping(18)} style={styles.cell}>
              <View style={[styles.tile, { backgroundColor: t.surface, borderColor: a.done ? alpha(t.gold, 0.55) : t.line }, !t.dark && styles.dayShadow]}>
                {a.done && <LinearGradient colors={[alpha(t.gold, 0.22), "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.8 }} style={StyleSheet.absoluteFill} />}
                <View style={styles.top}>
                  {a.done ? (
                    <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.medal}>
                      <Glyph name={ACH_GLYPH(a.metric)} size={20} color={t.navy[1]} width={2.2} />
                    </LinearGradient>
                  ) : (
                    <View style={[styles.medal, { backgroundColor: t.fill, borderWidth: 1, borderColor: t.line }]}>
                      <Glyph name="lock" size={18} color={t.faint} />
                    </View>
                  )}
                  <Pill text={`+${a.reward}`} fg={a.done ? t.good : t.dark ? t.gold : t.eyebrow} bg={a.done ? t.goodBg : alpha(t.gold, 0.14)} />
                </View>
                <Txt v="title" numberOfLines={2}>{a.title}</Txt>
                <Txt v="tiny" color="faint" numberOfLines={2}>{a.hint}</Txt>
                <View style={{ flex: 1 }} />
                {a.done ? (
                  <View style={styles.done}><Glyph name="check" size={14} color={t.good} width={2.6} /><Txt v="tiny" style={{ color: t.good }}>получено</Txt></View>
                ) : (
                  <View style={{ gap: 5 }}>
                    <Bar value={p} color={t.accent} track={t.fill} height={6} delay={150 + i * 40} />
                    <Txt v="tiny" color="muted">{`${fmtNum(value)} из ${fmtNum(a.target)}`}</Txt>
                  </View>
                )}
              </View>
            </Animated.View>
          );
        })}
      </View>
      {list.length > FIRST && (
        <Press onPress={() => setAll((v) => !v)} haptic="select" style={[styles.more, { borderColor: t.line2, backgroundColor: t.fill }]} accessibilityRole="button">
          <Txt v="small">{all ? "Свернуть" : `Показать все: ${list.length}`}</Txt>
          <View style={{ transform: [{ rotate: all ? "180deg" : "0deg" }] }}><Glyph name="chevronDown" size={16} color={t.muted} /></View>
        </Press>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  cell: { width: "50%", padding: 5 },
  tile: { minHeight: 186, borderRadius: 22, borderWidth: 1, padding: 14, gap: 6, overflow: "hidden" },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  top: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 },
  medal: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  done: { flexDirection: "row", alignItems: "center", gap: 5 },
  more: { minHeight: 46, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
