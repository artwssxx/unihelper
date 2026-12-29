import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, TextInput, View, type TextInputInstance, type TextInputSelectionChangeEvent } from "react-native";
import { regression, type Fit, type RegKind } from "@/lib/calc/analysis";
import { fmt, fmtVal, type ExprLine, type Item, type Line, type Slider as SliderCfg, type TableLine } from "@/lib/calc/model";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { Slider } from "./Slider";
import { calc, nextColor, nextColorAfter, paint, uid } from "./store";

// Список выражений, как у сайта (components/calc/ExprList.tsx): цветной кружок (нажатие — скрыть/показать,
// долгое — другой цвет), строка ввода, значение или понятная ошибка под ней, «+ ползунок k» для неизвестной
// переменной, ползунок с анимацией и границами, таблица с регрессией.

const DEF_SLIDER: SliderCfg = { min: -10, max: 10, step: 0.1 };
const drawable = (it: Item | undefined) => !!it && ["curve", "implicit", "points", "table"].includes(it.t);

export type InputApi = {
  register: (id: string, input: TextInputInstance | null) => void;
  onFocus: (id: string) => void;
  onBlur: (id: string) => void;
  onSelection: (id: string, start: number, end: number) => void;
  onSubmit: (id: string) => void;
};

const patch = (id: string, p: Partial<ExprLine> | Partial<TableLine>) => calc.setLines((ls) => ls.map((l) => (l.id === id ? ({ ...l, ...p } as Line) : l)));
const remove = (id: string) => calc.setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.id !== id) : [{ id: ls[0].id, kind: "expr", text: "", color: ls[0].color } as Line]));
export const addAfter = (id: string, line: Line) => calc.setLines((ls) => { const i = ls.findIndex((l) => l.id === id); return [...ls.slice(0, i + 1), line, ...ls.slice(i + 1)]; });

/** Текст строки: не длиннее 200 символов; в конце списка всегда есть пустая строка. */
export function setText(id: string, raw: string) {
  const text = raw.slice(0, 200);
  calc.setLines((ls) => {
    const next = ls.map((x) => (x.id === id && x.kind === "expr" ? { ...x, text } : x)) as Line[];
    const last = next[next.length - 1];
    return last.kind === "expr" && last.text ? [...next, { id: uid(), kind: "expr", text: "", color: nextColor(next) }] : next;
  });
}

export function ExprList({ lines, items, focusId, keypad, api, forced, compact }: { lines: Line[]; items: Item[]; focusId: string | null; keypad: boolean; api: InputApi; forced: { id: string; start: number; end: number } | null; compact?: boolean }) {
  const { t } = useTheme();
  return (
    <View>
      {lines.map((l, i) => {
        const it = items[i];
        const color = paint(l.color, t.dark);
        const on = focusId === l.id;
        return (
          <View key={l.id} style={[styles.item, { borderColor: t.line }, on && { backgroundColor: t.infoBg }]}>
            <View style={styles.row}>
              <View style={styles.left}>
                <Txt v="tiny" color="faint" noTranslate>{String(i + 1)}</Txt>
                <Press
                  onPress={() => patch(l.id, { hidden: !l.hidden })}
                  onLongPress={() => patch(l.id, { color: nextColorAfter(l.color) })}
                  haptic="select"
                  scale={0.85}
                  hitSlop={8}
                  accessibilityLabel={l.hidden ? "Показать на графике" : "Скрыть с графика"}
                  accessibilityHint={tr("Долгое нажатие — другой цвет")}
                  style={[styles.dot, { borderColor: color, backgroundColor: l.hidden ? "transparent" : color, opacity: drawable(it) ? 1 : 0.3 }]}
                />
              </View>
              {l.kind === "expr" ? (
                <TextInput
                  ref={(r) => api.register(l.id, r)}
                  value={l.text}
                  selection={forced?.id === l.id ? { start: forced.start, end: forced.end } : undefined}
                  onChangeText={(v) => setText(l.id, v)}
                  onFocus={() => api.onFocus(l.id)}
                  onBlur={() => api.onBlur(l.id)}
                  onSelectionChange={(e: TextInputSelectionChangeEvent) => api.onSelection(l.id, e.nativeEvent.selection.start, e.nativeEvent.selection.end)}
                  onSubmitEditing={() => api.onSubmit(l.id)}
                  submitBehavior="submit"
                  returnKeyType="next"
                  showSoftInputOnFocus={!keypad}
                  autoCorrect={false}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  importantForAutofill="no"
                  keyboardType={Platform.OS === "android" ? "visible-password" : "ascii-capable"}
                  maxLength={200}
                  placeholder={i === 0 ? "y = x^2 - 4, f(x) = …, a = 2" : tr("ещё выражение")}
                  placeholderTextColor={t.faint}
                  selectionColor={t.accent}
                  cursorColor={t.accent}
                  accessibilityLabel={`${tr("Выражение")} ${i + 1}`}
                  style={[styles.input, { color: t.ink }, compact && { minHeight: 42, fontSize: 16 }]}
                />
              ) : (
                <TableEditor line={l} color={color} onFit={(f) => addAfter(l.id, { id: uid(), kind: "expr", text: f.formula, color: l.color })} />
              )}
              <Press onPress={() => remove(l.id)} haptic="select" scale={0.85} hitSlop={6} accessibilityLabel={`${tr("Удалить строку")} ${i + 1}`} style={styles.del}>
                <Glyph name="close" size={17} color={t.faint} />
              </Press>
            </View>
            <Under line={l} item={it} color={color} />
          </View>
        );
      })}
    </View>
  );
}

/** Что под строкой: значение, ошибка с «+ ползунок», ползунок. */
function Under({ line, item, color }: { line: Line; item: Item | undefined; color: string }) {
  const { t } = useTheme();
  if (line.kind !== "expr" || !item) return null;
  if (item.t === "error") {
    return (
      <View style={styles.under}>
        <Txt v="tiny" style={{ color: t.bad, flexShrink: 1 }}>{item.msg}</Txt>
        {item.missing && item.missing !== "x" && item.missing !== "y" ? (
          <Press onPress={() => addAfter(line.id, { id: uid(), kind: "expr", text: `${item.missing} = 1`, color: nextColor(calc.get().lines) })} haptic="select" style={[styles.addSlider, { backgroundColor: t.infoBg }]}>
            <Glyph name="plus" size={13} color={t.accent} width={2.6} />
            <Txt v="tiny" color="accent">ползунок</Txt>
            <Txt v="tiny" color="accent" noTranslate>{item.missing}</Txt>
          </Press>
        ) : null}
      </View>
    );
  }
  if (item.t === "value" || item.t === "points" || (item.t === "var" && !item.slider)) {
    return <Txt v="title" noTranslate numberOfLines={2} style={styles.value}>{`= ${fmtVal(item.value)}`}</Txt>;
  }
  if (item.t === "bool") return <Txt v="title" style={[styles.value, { color: item.ok ? t.good : t.bad }]}>{item.ok ? "верно" : "неверно"}</Txt>;
  if (item.t === "var" && item.slider && typeof item.value === "number") return <SliderRow line={line} name={item.name} value={item.value} color={color} />;
  return null;
}

function SliderRow({ line, name, value, color }: { line: ExprLine; name: string; value: number; color: string }) {
  const { t } = useTheme();
  const s = line.slider ?? DEF_SLIDER;
  const min = Math.min(s.min, value), max = Math.max(s.max, value);
  const [play, setPlay] = useState(false);
  const set = (v: number) => {
    const text = `${name} = ${fmt(Math.round(v / s.step) * s.step)}`;
    if (text !== line.text) patch(line.id, { text });
  };

  // Анимация: туда-обратно по диапазону примерно за 4 секунды (как у сайта), ~30 кадров в секунду.
  const cur = useRef(value);
  const dir = useRef(1);
  useEffect(() => { cur.current = value; }, [value]);
  useEffect(() => {
    if (!play) return;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now(), dt = (now - last) / 1000;
      last = now;
      let v = cur.current + dir.current * ((max - min) / 4) * dt;
      if (v > max) { v = max; dir.current = -1; }
      if (v < min) { v = min; dir.current = 1; }
      cur.current = v;
      calc.setLines((ls) => ls.map((l) => (l.id === line.id && l.kind === "expr" ? { ...l, text: `${name} = ${fmt(Math.round(v / s.step) * s.step)}` } : l)), { history: false });
    }, 33);
    return () => clearInterval(id);
  }, [play, min, max, s.step, line.id, name]);

  const num = (k: keyof SliderCfg, label: string) => (
    <TextInput
      key={`${k}:${s[k]}`}
      defaultValue={fmt(s[k])}
      keyboardType="numeric"
      selectTextOnFocus
      accessibilityLabel={tr(label)}
      onEndEditing={(e) => {
        const v = Number(e.nativeEvent.text.replace(",", ".").replace("−", "-"));
        if (Number.isFinite(v) && (k !== "step" || v > 0)) patch(line.id, { slider: { ...s, [k]: v } });
      }}
      style={[styles.num, { color: t.ink, borderColor: t.line2, backgroundColor: t.fill }]}
    />
  );
  return (
    <View style={styles.slider}>
      <Press onPress={() => setPlay(!play)} haptic="select" accessibilityLabel={play ? "Остановить" : "Запустить анимацию"} style={[styles.play, { borderColor: t.line2, backgroundColor: play ? t.infoBg : "transparent" }]}>
        <Glyph name={play ? "pause" : "play"} size={14} color={t.accent} fill={play ? "none" : t.accent} width={play ? 2.6 : 1.5} />
      </Press>
      {num("min", "Минимум ползунка")}
      <Slider value={value} min={min} max={max} color={color} onChange={set} label={`${tr("Ползунок")} ${name}`} />
      {num("max", "Максимум ползунка")}
      <View style={styles.stepBox}>
        <Txt v="tiny" color="faint">шаг</Txt>
        {num("step", "Шаг ползунка")}
      </View>
    </View>
  );
}

const REG: [RegKind, string][] = [["linear", "линейная"], ["quadratic", "квадратичная"], ["exponential", "экспонента"]];

function TableEditor({ line, color, onFit }: { line: TableLine; color: string; onFit: (f: Fit) => void }) {
  const { t } = useTheme();
  const rows = Math.max(line.xs.length, line.ys.length, 3) + 1;
  const [fit, setFit] = useState<Fit | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const setCell = (col: "xs" | "ys", i: number, v: string) => {
    const arr = [...line[col]];
    while (arr.length <= i) arr.push("");
    arr[i] = v;
    patch(line.id, { [col]: arr });
  };
  const pts = () =>
    Array.from({ length: rows }, (_, i) => ({ x: Number(line.xs[i]), y: Number(line.ys[i]) })).filter((p, i) => line.xs[i]?.trim() && line.ys[i]?.trim() && Number.isFinite(p.x) && Number.isFinite(p.y));
  const run = (k: RegKind) => {
    const f = regression(pts(), k);
    if (!f) {
      setErr(k === "exponential" ? "Нужны хотя бы 2 точки с y > 0" : `Нужно больше точек (минимум ${k === "quadratic" ? 3 : 2})`);
      return;
    }
    setErr(null);
    setFit(f);
    onFit(f);
  };
  const cell = [styles.cell, { borderColor: t.line2, color: t.ink }];
  return (
    <View style={{ flex: 1, gap: 8, paddingVertical: 4 }}>
      <View style={[styles.table, { borderColor: t.line2 }]}>
        <View style={[styles.tRow, { backgroundColor: t.fill }]}>
          <Txt v="small" noTranslate style={[styles.th, { color }]}>x₁</Txt>
          <Txt v="small" noTranslate style={[styles.th, { color, borderLeftWidth: 1, borderColor: t.line2 }]}>y₁</Txt>
        </View>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={[styles.tRow, { borderTopWidth: 1, borderColor: t.line2 }]}>
            {(["xs", "ys"] as const).map((col) => (
              <TextInput
                key={col}
                value={line[col][i] ?? ""}
                onChangeText={(v) => setCell(col, i, v.slice(0, 40))}
                keyboardType="numeric"
                accessibilityLabel={`${col === "xs" ? "x" : "y"} ${tr("строка")} ${i + 1}`}
                selectionColor={t.accent}
                style={[cell, col === "ys" && { borderLeftWidth: 1 }]}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.regRow}>
        <Txt v="tiny" color="muted">Регрессия:</Txt>
        {REG.map(([k, label]) => (
          <Press key={k} onPress={() => run(k)} haptic="select" style={[styles.regBtn, { borderColor: t.line2, backgroundColor: fit?.kind === k ? t.infoBg : "transparent" }]}>
            <Txt v="tiny" color={fit?.kind === k ? "accent" : "ink"}>{label}</Txt>
          </Press>
        ))}
      </View>
      {err ? <Txt v="tiny" style={{ color: t.bad }}>{err}</Txt> : null}
      {fit ? <Txt v="small" noTranslate>{`${fit.formula} · r² = ${fmt(fit.r2)}`}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { borderBottomWidth: 1, paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 6, paddingRight: 2 },
  left: { width: 30, alignItems: "center", gap: 2 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2.5 },
  input: { flex: 1, minHeight: 46, fontFamily: FONT.semi, fontSize: 17, paddingVertical: 8, paddingHorizontal: 4 },
  del: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  under: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, paddingLeft: 44, paddingRight: 12, paddingBottom: 6 },
  addSlider: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  value: { textAlign: "right", paddingRight: 46, paddingLeft: 44, paddingBottom: 6, fontSize: 15 },
  slider: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 40, paddingRight: 8, paddingBottom: 4 },
  play: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  num: { width: 46, height: 32, borderRadius: 9, borderWidth: 1, textAlign: "center", fontFamily: FONT.semi, fontSize: 13, paddingVertical: 0, paddingHorizontal: 2 },
  stepBox: { alignItems: "center", gap: 0 },
  table: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  tRow: { flexDirection: "row" },
  th: { flexGrow: 1, flexBasis: 0, textAlign: "center", paddingVertical: 6, fontFamily: FONT.bold },
  cell: { flexGrow: 1, flexBasis: 0, minWidth: 0, height: 40, textAlign: "center", fontFamily: FONT.semi, fontSize: 15, paddingVertical: 0 },
  regRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  regBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, minHeight: 32, justifyContent: "center" },
});
