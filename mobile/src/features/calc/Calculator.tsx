import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, ScrollView as RNScrollView, StyleSheet, View, type TextInputInstance } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Poi } from "@/lib/calc/analysis";
import { applyKey, type KeyAction } from "@/lib/calc/keys";
import { buildModel, fmt } from "@/lib/calc/model";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { ExprList, addAfter, setText, type InputApi } from "./ExprList";
import { Glyph, type CalcGlyph } from "./glyphs";
import { Graph, POI_NAME } from "./Graph";
import { Keypad, QuickKeys, type AppKey } from "./Keys";
import { calc, nextColor, uid, useCalc } from "./store";

// Графический калькулятор уровня Desmos (как в Bluebook) — нативно, с той же математикой, что у сайта (lib/calc):
// переменные с ползунками, функции, неявные кривые и неравенства, точки и списки, таблицы с регрессией,
// особые точки, градусы/радианы. mode="screen" — отдельный экран, mode="sheet" — лист поверх мока или урока.
// Сверху — график, под ним — строки, у самой клавиатуры — ряд быстрых клавиш или своя клавиатура калькулятора.

const isEdit = (a: AppKey): a is KeyAction => !("cmd" in a) || a.cmd === "left" || a.cmd === "right" || a.cmd === "back" || a.cmd === "frac";

/** Своя клавиатура вместо системной — выбор ученика на всё время работы приложения (экран и лист — одна настройка). */
let keypadPref = false;

export function Calculator({ mode, head, avail }: { mode: "screen" | "sheet"; head: ReactNode; avail?: number }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const st = useCalc();
  const model = useMemo(() => buildModel(st.lines, st.deg), [st.lines, st.deg]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [selected, setSelected] = useState<Poi | null>(null);
  const [keypad, setKeypadState] = useState(keypadPref);
  const [kb, setKb] = useState(false);
  const [box, setBox] = useState(0);
  const [forced, setForced] = useState<{ id: string; start: number; end: number } | null>(null);
  const forcedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(forcedTimer.current), []);
  const compact = mode === "sheet";

  const inputs = useRef(new Map<string, TextInputInstance>());
  const sel = useRef(new Map<string, { start: number; end: number }>());
  const pendingFocus = useRef<string | null>(null);
  const now = useRef({ editing, keypad });
  useEffect(() => { now.current = { editing, keypad }; }, [editing, keypad]);

  const setKeypad = (v: boolean) => { keypadPref = v; now.current.keypad = v; setKeypadState(v); };

  // Системная клавиатура закрыта кнопкой «Назад» — строка теряет фокус, ряд быстрых клавиш прячется.
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKb(true));
    const b = Keyboard.addListener("keyboardDidHide", () => {
      setKb(false);
      const n = now.current;
      if (!n.keypad && n.editing) inputs.current.get(n.editing)?.blur();
    });
    return () => { a.remove(); b.remove(); };
  }, []);

  // Своя клавиатура открыта — «Назад» сначала убирает её.
  const padShown = keypad && editing !== null;
  useEffect(() => {
    if (!padShown) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const id = now.current.editing;
      if (id) inputs.current.get(id)?.blur();
      return true;
    });
    return () => sub.remove();
  }, [padShown]);

  // Новая строка (Ввод, «Таблица») получает фокус после отрисовки.
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    const el = inputs.current.get(id);
    if (el) {
      pendingFocus.current = null;
      el.focus();
    }
  });

  const newLineAfter = useCallback((id: string) => {
    const nid = uid();
    addAfter(id, { id: nid, kind: "expr", text: "", color: nextColor(calc.get().lines) });
    pendingFocus.current = nid;
  }, []);

  const api = useMemo<InputApi>(() => ({
    register: (id, el) => { if (el) inputs.current.set(id, el); else inputs.current.delete(id); },
    onFocus: (id) => { setEditing(id); setFocusId(id); setSelected(null); },
    onBlur: (id) => setEditing((e) => (e === id ? null : e)),
    onSelection: (id, start, end) => sel.current.set(id, { start, end }),
    onSubmit: newLineAfter,
  }), [newLineAfter]);

  const refocus = (id: string) => setTimeout(() => inputs.current.get(id)?.focus(), 80);

  function key(a: AppKey) {
    const id = now.current.editing;
    if (!isEdit(a)) {
      if (a.cmd === "keypad") {
        setKeypad(true);
        Keyboard.dismiss();
        if (id) refocus(id);
      } else if (a.cmd === "system") {
        setKeypad(false);
        if (id) { inputs.current.get(id)?.blur(); refocus(id); }
      } else if (a.cmd === "hide") {
        if (id) inputs.current.get(id)?.blur();
        Keyboard.dismiss();
      } else if (id) newLineAfter(id);
      return;
    }
    if (!id) return;
    const line = calc.get().lines.find((l) => l.id === id);
    if (!line || line.kind !== "expr") return;
    const s = sel.current.get(id) ?? { start: line.text.length, end: line.text.length };
    const r = applyKey(line.text, s.start, s.end, a);
    sel.current.set(id, { start: r.caret, end: r.caret });
    // Курсор уходит в поле вместе с новым текстом (одной командой), потом поле снова свободное.
    setForced({ id, start: r.caret, end: r.caret });
    if (r.text !== line.text) setText(id, r.text);
    clearTimeout(forcedTimer.current);
    forcedTimer.current = setTimeout(() => {
      setForced(null);
      inputs.current.get(id)?.setSelection(r.caret, r.caret);
    }, 90);
  }

  const addTable = () => {
    calc.setLines((ls) => [
      ...ls.filter((l) => l.kind !== "expr" || l.text.trim()),
      { id: uid(), kind: "table", xs: ["", "", ""], ys: ["", "", ""], color: nextColor(ls) },
      { id: uid(), kind: "expr", text: "", color: nextColor([...ls, ls[0]]) },
    ]);
  };

  const blurEditing = () => {
    const id = now.current.editing;
    if (id) inputs.current.get(id)?.blur();
    Keyboard.dismiss();
  };

  const focusIdx = st.lines.findIndex((l) => l.id === focusId);
  const focusedCurve = focusIdx >= 0 && model.items[focusIdx]?.t === "curve";
  const quickShown = editing !== null && !keypad && kb;
  const listMax = Math.max(120, Math.round((box || 600) * (padShown || quickShown ? 0.34 : 0.42)));

  return (
    <View style={{ flex: 1 }}>
      {head}
      <Toolbar
        deg={st.deg}
        grid={st.grid}
        keypad={keypad}
        canUndo={calc.canUndo()}
        canRedo={calc.canRedo()}
        onTable={addTable}
        onDeg={() => calc.setOpt({ deg: !st.deg })}
        onGrid={() => calc.setOpt({ grid: !st.grid })}
        onKeypad={() => {
          const v = !keypad;
          setKeypad(v);
          const id = now.current.editing;
          if (id) { Keyboard.dismiss(); inputs.current.get(id)?.blur(); refocus(id); }
        }}
        onClear={() => { blurEditing(); setSelected(null); setFocusId(null); calc.clear(); }}
      />
      <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout.height)}>
        <View style={[styles.graphBox, { paddingHorizontal: compact ? 10 : 12 }]}>
          <Graph
            lines={st.lines}
            items={model.items}
            view={st.view}
            onView={calc.setView}
            grid={st.grid}
            focusIdx={focusIdx}
            onFocusLine={(id) => { blurEditing(); setFocusId(id); }}
            selected={selected}
            onSelect={(p) => { if (p) blurEditing(); setSelected(p); }}
            compact={compact}
          />
        </View>
        <Hint selected={selected} focused={focusedCurve} compact={compact || padShown || quickShown} />
        <View style={[styles.list, { backgroundColor: t.dark ? t.surface : "#ffffff", borderColor: t.line, maxHeight: avail ? Math.min(listMax, avail * 0.45) : listMax }]}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            <ExprList lines={st.lines} items={model.items} focusId={focusId} keypad={keypad} api={api} forced={forced} compact={compact} />
          </ScrollView>
        </View>
      </View>
      {padShown ? <Keypad onKey={key} bottom={mode === "screen" ? ins.bottom : Math.max(ins.bottom, 6)} /> : quickShown ? <QuickKeys onKey={key} /> : <View style={{ height: mode === "screen" ? ins.bottom + 6 : Math.max(ins.bottom, 10) }} />}
    </View>
  );
}

function Hint({ selected, focused, compact }: { selected: Poi | null; focused: boolean; compact: boolean }) {
  const { t } = useTheme();
  if (selected) {
    return (
      <View style={[styles.hint, compact && styles.hintCompact]} accessibilityLiveRegion="polite">
        <View style={[styles.poiDot, { borderColor: t.muted, backgroundColor: t.surface }]} />
        <Txt v="small">{POI_NAME[selected.kind]}</Txt>
        <Txt v="title" noTranslate>{`(${fmt(selected.x)}, ${fmt(selected.y)})`}</Txt>
      </View>
    );
  }
  return (
    <View style={[styles.hint, compact && styles.hintCompact]}>
      <Txt v="tiny" color="faint" numberOfLines={compact ? 1 : 2} style={{ flex: 1 }}>
        {focused
          ? "Серые точки — корни, вершина и пересечения: нажми на точку. Веди пальцем по графику — увидишь координаты."
          : "Нажми на график, чтобы увидеть корни, вершину и пересечения. Двигай одним пальцем, масштабируй двумя."}
      </Txt>
    </View>
  );
}

function Toolbar(p: { deg: boolean; grid: boolean; keypad: boolean; canUndo: boolean; canRedo: boolean; onTable: () => void; onDeg: () => void; onGrid: () => void; onKeypad: () => void; onClear: () => void }) {
  const { t } = useTheme();
  const chip = (glyph: CalcGlyph, label: string, onPress: () => void, on?: boolean, a11y?: string) => (
    <Press key={label} onPress={onPress} haptic="select" scale={0.95} accessibilityRole="button" accessibilityState={on === undefined ? undefined : { selected: on }} accessibilityLabel={a11y ?? label}
      style={[styles.chip, { borderColor: on ? t.accent : t.line2, backgroundColor: on ? t.infoBg : t.fill }]}>
      <Glyph name={glyph} size={16} color={on ? t.accent : t.ink} />
      <Txt v="small" color={on ? "accent" : "ink"}>{label}</Txt>
    </Press>
  );
  return (
    <View style={styles.toolbarWrap}>
      <View style={styles.history}>
        <Press onPress={calc.undo} disabled={!p.canUndo} haptic="select" scale={0.9} accessibilityLabel="Отменить" style={[styles.round, { backgroundColor: t.fill, opacity: p.canUndo ? 1 : 0.35 }]}>
          <Glyph name="undo" size={18} color={t.ink} />
        </Press>
        <Press onPress={calc.redo} disabled={!p.canRedo} haptic="select" scale={0.9} accessibilityLabel="Повторить" style={[styles.round, { backgroundColor: t.fill, opacity: p.canRedo ? 1 : 0.35 }]}>
          <Glyph name="redo" size={18} color={t.ink} />
        </Press>
      </View>
      <RNScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.toolbar}>
        {chip("angle", p.deg ? "Градусы" : "Радианы", p.onDeg, undefined, p.deg ? "Углы в градусах — переключить на радианы" : "Углы в радианах — переключить на градусы")}
        {chip("table", "Таблица", p.onTable)}
        {chip("grid", "Сетка", p.onGrid, p.grid)}
        {chip("keyboard", "Клавиатура", p.onKeypad, p.keypad, "Своя клавиатура калькулятора вместо обычной")}
        {chip("trash", "Очистить", p.onClear)}
      </RNScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbarWrap: { flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingBottom: 8, gap: 6 },
  history: { flexDirection: "row", gap: 6 },
  toolbar: { gap: 6, paddingRight: 12 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  graphBox: { flex: 1, minHeight: 130 },
  hint: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, height: 42 },
  hintCompact: { height: 30 },
  poiDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  list: { marginHorizontal: 10, borderWidth: 1, borderRadius: 18, overflow: "hidden" },
});
