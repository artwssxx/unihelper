import { Platform, ScrollView, StyleSheet, View } from "react-native";
import type { KeyAction } from "@/lib/calc/keys";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type CalcGlyph } from "./glyphs";

// Клавиши калькулятора. QuickKeys — ряд над системной клавиатурой (x, y, степень, корень, дробь, π, скобки…),
// Keypad — своя клавиатура вместо системной, как у сайта (components/calc/Keypad.tsx). Нажатия не забирают фокус у строки.

export type AppKey = KeyAction | { cmd: "enter" | "keypad" | "system" | "hide" };
type K = { label: string; a: AppKey; name?: string; glyph?: CalcGlyph; text?: string; tone?: "num" | "op" | "fn" | "go"; sys?: boolean };

// «|» в Manrope похожа на «l» — модуль подписываем системным шрифтом.
const SYS_FONT = Platform.select({ android: "sans-serif-medium", ios: "System", default: "system-ui" });

const QUICK: K[] = [
  { label: "x", a: { insert: "x" } },
  { label: "y", a: { insert: "y" } },
  { label: "a²", a: { insert: "^2" }, name: "Квадрат" },
  { label: "aᵇ", a: { insert: "^" }, name: "Степень" },
  { label: "√", a: { insert: "sqrt()", caret: -1 }, name: "Корень" },
  { label: "a/b", a: { cmd: "frac" }, name: "Дробь" },
  { label: "π", a: { insert: "π" } },
  { label: "(", a: { insert: "(" } },
  { label: ")", a: { insert: ")" } },
  { label: "=", a: { insert: "=" } },
  { label: "|a|", a: { insert: "||", caret: -1 }, name: "Модуль", sys: true },
  { label: "<", a: { insert: "<" } },
  { label: ">", a: { insert: ">" } },
  { label: "≤", a: { insert: "<=" } },
  { label: "≥", a: { insert: ">=" } },
  { label: "sin", a: { insert: "sin()", caret: -1 }, tone: "fn" },
  { label: "cos", a: { insert: "cos()", caret: -1 }, tone: "fn" },
  { label: "tan", a: { insert: "tan()", caret: -1 }, tone: "fn" },
  { label: "ln", a: { insert: "ln()", caret: -1 }, tone: "fn" },
  { label: "log", a: { insert: "log()", caret: -1 }, tone: "fn" },
  { label: "e", a: { insert: "e" } },
  { label: ",", a: { insert: ", " } },
  { label: "[ ]", a: { insert: "[]", caret: -1 }, name: "Список" },
  { label: "{ }", a: { insert: "{}", caret: -1 }, name: "Условие" },
];

const PAD_ROWS: K[][] = [
  [
    { label: "x", a: { insert: "x" } }, { label: "y", a: { insert: "y" } }, { label: "a²", a: { insert: "^2" }, name: "Квадрат" }, { label: "aᵇ", a: { insert: "^" }, name: "Степень" },
    { label: "√", a: { insert: "sqrt()", caret: -1 }, name: "Корень" }, { label: "π", a: { insert: "π" } }, { label: "(", a: { insert: "(" } }, { label: ")", a: { insert: ")" } },
  ],
  [
    { label: "7", a: { insert: "7" }, tone: "num" }, { label: "8", a: { insert: "8" }, tone: "num" }, { label: "9", a: { insert: "9" }, tone: "num" }, { label: "÷", a: { insert: "/" }, tone: "op", name: "Разделить" },
    { label: "a/b", a: { cmd: "frac" }, name: "Дробь" }, { label: "sin", a: { insert: "sin()", caret: -1 }, tone: "fn" }, { label: "cos", a: { insert: "cos()", caret: -1 }, tone: "fn" }, { label: "tan", a: { insert: "tan()", caret: -1 }, tone: "fn" },
  ],
  [
    { label: "4", a: { insert: "4" }, tone: "num" }, { label: "5", a: { insert: "5" }, tone: "num" }, { label: "6", a: { insert: "6" }, tone: "num" }, { label: "×", a: { insert: "*" }, tone: "op", name: "Умножить" },
    { label: "|a|", a: { insert: "||", caret: -1 }, name: "Модуль", sys: true }, { label: "<", a: { insert: "<" } }, { label: "≤", a: { insert: "<=" } }, { label: "=", a: { insert: "=" } },
  ],
  [
    { label: "1", a: { insert: "1" }, tone: "num" }, { label: "2", a: { insert: "2" }, tone: "num" }, { label: "3", a: { insert: "3" }, tone: "num" }, { label: "−", a: { insert: "-" }, tone: "op", name: "Минус" },
    { label: "ln", a: { insert: "ln()", caret: -1 }, tone: "fn" }, { label: "log", a: { insert: "log()", caret: -1 }, tone: "fn" }, { label: ">", a: { insert: ">" } }, { label: "≥", a: { insert: ">=" } },
  ],
  [
    { label: "0", a: { insert: "0" }, tone: "num" }, { label: ".", a: { insert: "." }, tone: "num" }, { label: ",", a: { insert: ", " } }, { label: "+", a: { insert: "+" }, tone: "op", name: "Плюс" },
    { label: "left", a: { cmd: "left" }, name: "Курсор влево", glyph: "left" }, { label: "right", a: { cmd: "right" }, name: "Курсор вправо", glyph: "right" },
    { label: "back", a: { cmd: "back" }, name: "Стереть", glyph: "backspace" }, { label: "enter", a: { cmd: "enter" }, name: "Новая строка", glyph: "enter", tone: "go" },
  ],
];

/** Ряд быстрых клавиш над системной клавиатурой; справа — переход на клавиатуру калькулятора. */
export function QuickKeys({ onKey }: { onKey: (a: AppKey) => void }) {
  const { t } = useTheme();
  return (
    <View style={[styles.quickBar, { backgroundColor: t.dark ? t.surface2 : "#eef2fb", borderColor: t.line }]}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
        {QUICK.map((k) => (
          <Press key={k.label} onPress={() => onKey(k.a)} haptic="select" scale={0.9} accessibilityLabel={k.name ?? k.label} style={[styles.quickKey, { backgroundColor: t.dark ? t.fill : "#ffffff", borderColor: t.line }]}>
            <Txt noTranslate style={[styles.keyText, { color: k.tone === "fn" ? t.accent : t.ink }, k.sys && { fontFamily: SYS_FONT }]}>{k.label}</Txt>
          </Press>
        ))}
      </ScrollView>
      <View style={[styles.quickSide, { borderColor: t.line }]}>
        <Press onPress={() => onKey({ cmd: "left" })} haptic="select" scale={0.9} accessibilityLabel="Курсор влево" style={styles.sideKey}><Glyph name="left" size={18} color={t.muted} /></Press>
        <Press onPress={() => onKey({ cmd: "right" })} haptic="select" scale={0.9} accessibilityLabel="Курсор вправо" style={styles.sideKey}><Glyph name="right" size={18} color={t.muted} /></Press>
        <Press onPress={() => onKey({ cmd: "keypad" })} haptic="select" scale={0.9} accessibilityLabel="Клавиатура калькулятора" style={[styles.sideKey, { backgroundColor: t.infoBg }]}><Glyph name="keyboard" size={19} color={t.accent} /></Press>
      </View>
    </View>
  );
}

/** Своя клавиатура калькулятора (8 × 5) вместо системной. «abc» — вернуть системную, стрелка вниз — убрать. */
export function Keypad({ onKey, bottom }: { onKey: (a: AppKey) => void; bottom: number }) {
  const { t } = useTheme();
  return (
    <View style={[styles.pad, { backgroundColor: t.dark ? t.surface2 : "#e9eef9", borderColor: t.line, paddingBottom: bottom + 8 }]} accessibilityLabel="Клавиатура калькулятора">
      <View style={styles.padHead}>
        <Press onPress={() => onKey({ cmd: "system" })} haptic="select" scale={0.94} accessibilityLabel="Обычная клавиатура" style={[styles.padTool, { backgroundColor: t.fill, borderColor: t.line }]}>
          <Glyph name="keyboard" size={17} color={t.ink} />
          <Txt v="small" noTranslate>abc</Txt>
        </Press>
        <Press onPress={() => onKey({ cmd: "hide" })} haptic="select" scale={0.94} accessibilityLabel="Скрыть клавиатуру" style={[styles.padTool, { backgroundColor: t.fill, borderColor: t.line }]}>
          <Txt v="small">Готово</Txt>
        </Press>
      </View>
      {PAD_ROWS.map((row, r) => (
        <View key={r} style={styles.padRow}>
          {row.map((k) => {
            const bg = k.tone === "go" ? t.cta[1] : k.tone === "op" ? (t.dark ? "rgba(255,255,255,0.12)" : "#d9e1f3") : k.tone === "num" ? (t.dark ? t.surface : "#ffffff") : t.dark ? t.fill : "#f6f8fd";
            const fg = k.tone === "go" ? t.onCta : k.tone === "fn" ? t.accent : t.ink;
            return (
              <Press key={k.label} onPress={() => onKey(k.a)} haptic="select" scale={0.9} accessibilityLabel={k.name ?? k.label} style={[styles.padKey, { backgroundColor: bg, borderColor: t.line }]}>
                {k.glyph ? <Glyph name={k.glyph} size={19} color={fg} /> : <Txt noTranslate style={[styles.keyText, { color: fg }, k.tone === "fn" && { fontSize: 14 }, k.sys && { fontFamily: SYS_FONT }]}>{k.label}</Txt>}
              </Press>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  quickBar: { flexDirection: "row", alignItems: "center", borderTopWidth: 1 },
  quickRow: { gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  quickKey: { minWidth: 42, height: 38, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  quickSide: { flexDirection: "row", gap: 4, paddingHorizontal: 6, borderLeftWidth: 1 },
  sideKey: { width: 36, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  keyText: { fontFamily: FONT.bold, fontSize: 16, lineHeight: 20 },
  pad: { borderTopWidth: 1, paddingHorizontal: 6, paddingTop: 6, gap: 5 },
  padHead: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 2, paddingBottom: 2 },
  padTool: { flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1 },
  padRow: { flexDirection: "row", gap: 5 },
  padKey: { flex: 1, height: 44, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
