import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { FEATURE_ROWS } from "@/lib/plans";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "~/features/coins/glyphs";
import { SectionHead, alpha } from "~/features/coins/kit";

// Что даёт Pro — строки сравнения тарифов сайта (FEATURE_ROWS в lib/plans.ts), без своих обещаний.

const GLYPH: [RegExp, GlyphName][] = [
  [/моём списке/i, "list"],
  [/Причины/i, "reasons"],
  [/Свои вузы/i, "building"],
  [/SAT/i, "target"],
  [/Reading/i, "book"],
  [/Writing/i, "pen"],
  [/эссе/i, "docCheck"],
  [/Advisor/i, "chat"],
  [/Уроки/i, "cap"],
  [/портфолио/i, "layout"],
  [/Комьюнити/i, "users"],
  [/организации/i, "flag"],
];
const glyphFor = (label: string): GlyphName => GLYPH.find(([re]) => re.test(label))?.[1] ?? "check";

export function Benefits() {
  const { t } = useTheme();
  const [more, setMore] = useState(false);
  const better = FEATURE_ROWS.filter((r) => r.free !== r.pro);
  const same = FEATURE_ROWS.filter((r) => r.free === r.pro);
  return (
    <View style={{ gap: 12 }}>
      <SectionHead eyebrow="Free и Pro" title="Что даёт Pro" />
      <Card style={{ paddingVertical: 6 }}>
        {better.map((r, i) => (
          <Animated.View key={r.label} entering={FadeInDown.delay(60 + i * 45).duration(380)} style={[styles.row, i < better.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
            <View style={[styles.icon, { backgroundColor: alpha(t.gold, t.dark ? 0.14 : 0.18) }]}>
              <Glyph name={glyphFor(r.label)} size={19} color={t.dark ? t.gold : t.eyebrow} />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <Txt v="title">{r.label}</Txt>
              <View style={styles.compare}>
                <View style={[styles.side, { backgroundColor: t.fill }]}>
                  <Txt v="tiny" color="faint">Free</Txt>
                  <Txt v="small" color="muted">{r.free === "—" ? "нет" : r.free}</Txt>
                </View>
                <View style={[styles.side, { backgroundColor: alpha(t.gold, t.dark ? 0.16 : 0.2), borderColor: alpha(t.gold, 0.45), borderWidth: 1 }]}>
                  <Txt v="tiny" style={{ color: t.dark ? t.gold : t.eyebrow }}>Pro</Txt>
                  <Txt v="small" style={{ color: t.ink }}>{r.pro}</Txt>
                </View>
              </View>
            </View>
          </Animated.View>
        ))}
      </Card>
      <Press onPress={() => setMore((v) => !v)} haptic="select" style={[styles.more, { borderColor: t.line2, backgroundColor: t.fill }]} accessibilityRole="button" accessibilityState={{ expanded: more }}>
        <Txt v="small">{more ? "Свернуть" : `Одинаково в обоих тарифах: ${same.length}`}</Txt>
        <View style={{ transform: [{ rotate: more ? "180deg" : "0deg" }] }}><Glyph name="chevronDown" size={16} color={t.muted} /></View>
      </Press>
      {more && (
        <Animated.View entering={FadeIn.duration(260)}>
          <Card style={{ paddingVertical: 6 }}>
            {same.map((r, i) => (
              <View key={r.label} style={[styles.sameRow, i < same.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
                <Glyph name="checkCircle" size={18} color={t.good} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="small">{r.label}</Txt>
                  <Txt v="tiny" color="faint">{r.free}</Txt>
                </View>
              </View>
            ))}
          </Card>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingVertical: 14 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  compare: { flexDirection: "row", gap: 8 },
  side: { flex: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, gap: 1 },
  more: { minHeight: 46, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  sameRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
});
