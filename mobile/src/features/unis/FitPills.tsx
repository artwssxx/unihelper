import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { FitResult } from "@/lib/types";
import { ADMISSION, FUNDING, admissionTone, fundingTone } from "~/lib/fit";
import { useTheme } from "~/theme/ThemeProvider";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";

/** Две отдельные метки — поступление и финансирование (никогда не одно число) — и «Запасной вариант». */
export function FitPills({ fit, children }: { fit: FitResult; children?: ReactNode }) {
  const { t } = useTheme();
  const a = admissionTone(fit.admission.label, t), f = fundingTone(fit.funding.label, t);
  return (
    <View style={styles.row}>
      <View style={[styles.pill, { backgroundColor: a.bg }]}>
        <View style={[styles.dot, { backgroundColor: a.fg }]} />
        <Txt v="tiny" style={{ color: a.fg }}>Поступление: {ADMISSION[fit.admission.label]}</Txt>
      </View>
      <View style={[styles.pill, { backgroundColor: f.bg }]}>
        <View style={[styles.dot, { backgroundColor: f.fg }]} />
        <Txt v="tiny" style={{ color: f.fg }}>Финансирование: {FUNDING[fit.funding.label]}</Txt>
      </View>
      {fit.isBackup ? (
        <View style={[styles.pill, { borderWidth: 1, borderColor: t.line2 }]}>
          <Glyph name="shield" size={12} color={t.ink} />
          <Txt v="tiny">Запасной вариант</Txt>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
