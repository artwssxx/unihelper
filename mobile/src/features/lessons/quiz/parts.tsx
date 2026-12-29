import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown, LinearTransition, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PublicQuizQuestion, QuizAnswer, QuizGrade } from "@/lib/quiz";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "../glyphs";
import type { BankResult } from "./api";

// Ввод ответа для каждого типа вопроса урока (lib/quiz.ts) — всё пальцем: варианты, поля, порядок стрелками,
// пары — из списка снизу, таблица — кнопками, пропуски — полями под текстом. После проверки — подсветка и разбор.

const L = "ABCDEFGHIJ";
type Mark = "idle" | "on" | "right" | "wrong" | "dim";

function useMarkColors() {
  const { t } = useTheme();
  return (m: Mark) =>
    m === "on" ? { bg: t.infoBg, border: t.accent, fg: t.accent }
      : m === "right" ? { bg: t.goodBg, border: t.good, fg: t.good }
        : m === "wrong" ? { bg: t.badBg, border: t.bad, fg: t.bad }
          : { bg: t.fill, border: t.line2, fg: t.muted };
}

// ── Варианты ──

export function ChoiceList({ options, selected, multi, onToggle, done, correct, letters = true }: {
  options: { id: string; text: string }[];
  selected: string[];
  multi: boolean;
  onToggle: (id: string) => void;
  done: boolean;
  /** После проверки: какие варианты верные. */
  correct?: string[];
  letters?: boolean;
}) {
  const { t } = useTheme();
  const col = useMarkColors();
  return (
    <View style={{ gap: 9 }} accessibilityRole={multi ? undefined : "radiogroup"}>
      {options.map((o, i) => {
        const on = selected.includes(o.id);
        const right = Boolean(correct?.includes(o.id));
        const m: Mark = done ? (right ? "right" : on ? "wrong" : "dim") : on ? "on" : "idle";
        const c = col(m);
        const filled = m !== "idle" && m !== "dim";
        return (
          <Press
            key={o.id}
            onPress={() => onToggle(o.id)}
            disabled={done}
            haptic="select"
            scale={0.98}
            accessibilityRole={multi ? "checkbox" : "radio"}
            accessibilityState={{ checked: on, disabled: done }}
            style={[styles.opt, { backgroundColor: c.bg, borderColor: m === "idle" || m === "dim" ? t.line2 : c.border, opacity: m === "dim" ? 0.6 : 1 }]}
          >
            <View style={[multi ? styles.box : styles.badge, { borderColor: filled ? c.border : t.line2, backgroundColor: filled ? c.border : "transparent" }]}>
              {done && right ? <Glyph name="check" size={15} color="#fff" width={2.6} />
                : done && on ? <Glyph name="close" size={14} color="#fff" width={2.6} />
                  : multi ? (on ? <Glyph name="check" size={15} color="#fff" width={2.6} /> : null)
                    : letters ? <Txt v="small" style={{ color: on ? "#fff" : t.muted }}>{L[i]}</Txt> : null}
            </View>
            <Txt style={{ flex: 1, fontSize: 16, lineHeight: 23 }}>{o.text}</Txt>
            {done && right && !on && multi ? <View style={[styles.tag, { backgroundColor: t.surface }]}><Txt v="tiny" style={{ color: t.good }}>не выбран</Txt></View> : null}
          </Press>
        );
      })}
    </View>
  );
}

// ── Поле ответа: слово, число, выражение ──

const MATH_KEYS = ["x", "^", "(", ")", "+", "-", "*", "/"];

export function AnswerInput({ kind, value, onChange, done, ok, placeholder }: {
  kind: "text" | "number" | "formula";
  value: string;
  onChange: (v: string) => void;
  done: boolean;
  ok?: boolean;
  placeholder?: string;
}) {
  const { t } = useTheme();
  const [sel, setSel] = useState({ start: value.length, end: value.length });
  const border = done ? (ok ? t.good : t.bad) : t.line2;
  const insert = (k: string) => {
    const s = Math.min(sel.start, value.length), e = Math.min(sel.end, value.length);
    onChange(value.slice(0, s) + k + value.slice(e));
    setSel({ start: s + k.length, end: s + k.length });
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          editable={!done}
          placeholder={placeholder ?? (kind === "number" ? "Число" : kind === "formula" ? "2x + 6" : "Ответ")}
          placeholderTextColor={t.faint}
          keyboardType={kind === "number" ? "decimal-pad" : "default"}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          onSelectionChange={(e) => setSel(e.nativeEvent.selection)}
          accessibilityLabel={kind === "number" ? "Ответ числом" : kind === "formula" ? "Выражение" : "Ответ"}
          style={[styles.input, { color: t.ink, borderColor: border, backgroundColor: t.fill, fontFamily: kind === "formula" ? FONT.bold : FONT.semi, letterSpacing: kind === "formula" ? 0.6 : 0 }]}
        />
        {kind === "number" && !done ? (
          // На цифровой клавиатуре Android нет минуса — знак меняет отдельная кнопка.
          <Press onPress={() => onChange(value.startsWith("-") ? value.slice(1) : `-${value}`)} haptic="select" accessibilityLabel="Сменить знак" style={[styles.sign, { borderColor: t.line2, backgroundColor: t.fill }]}>
            <Txt v="h3">±</Txt>
          </Press>
        ) : null}
      </View>
      {kind === "formula" && !done ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6 }}>
          {MATH_KEYS.map((k) => (
            <Press key={k} onPress={() => insert(k)} haptic="select" scale={0.9} style={[styles.key, { borderColor: t.line2, backgroundColor: t.surface }]}>
              <Txt v="title">{k === "*" ? "·" : k === "-" ? "−" : k}</Txt>
            </Press>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

// ── Порядок ──

export function Sorting({ q, value, set, done, keyIds }: { q: PublicQuizQuestion; value?: QuizAnswer; set: (a: QuizAnswer) => void; done: boolean; keyIds?: string[] }) {
  const { t } = useTheme();
  const col = useMarkColors();
  const opts = q.options ?? [];
  const order = value?.optionIds?.length === opts.length ? value.optionIds : opts.map((o) => o.id);
  const text = (id: string) => opts.find((o) => o.id === id)?.text ?? "";
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ optionIds: next });
  };
  return (
    <View style={{ gap: 8 }}>
      {order.map((id, i) => {
        const m: Mark = done ? (keyIds?.[i] === id ? "right" : "wrong") : "idle";
        const c = col(m);
        return (
          <Animated.View key={id} layout={LinearTransition.springify().damping(18).stiffness(220)} style={[styles.sortRow, { backgroundColor: done ? c.bg : t.surface, borderColor: done ? c.border : t.line2 }]}>
            <View style={[styles.num, { backgroundColor: done ? c.border : t.fill }]}>
              <Txt v="small" style={{ color: done ? "#fff" : t.ink }}>{String(i + 1)}</Txt>
            </View>
            <Txt style={{ flex: 1, fontSize: 15.5, lineHeight: 22 }}>{text(id)}</Txt>
            {!done ? (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Press onPress={() => move(i, -1)} disabled={i === 0} haptic="select" scale={0.9} accessibilityLabel={`Выше: ${text(id)}`} style={[styles.arrow, { borderColor: t.line2, opacity: i === 0 ? 0.3 : 1 }]}>
                  <Glyph name="up" size={18} color={t.ink} />
                </Press>
                <Press onPress={() => move(i, 1)} disabled={i === order.length - 1} haptic="select" scale={0.9} accessibilityLabel={`Ниже: ${text(id)}`} style={[styles.arrow, { borderColor: t.line2, opacity: i === order.length - 1 ? 0.3 : 1 }]}>
                  <Glyph name="down" size={18} color={t.ink} />
                </Press>
              </View>
            ) : null}
          </Animated.View>
        );
      })}
    </View>
  );
}

// ── Сопоставление ──

export function Matching({ q, value, set, done }: { q: PublicQuizQuestion; value?: QuizAnswer; set: (a: QuizAnswer) => void; done: boolean }) {
  const { t } = useTheme();
  const col = useMarkColors();
  const pairs = value?.pairs ?? {};
  const [open, setOpen] = useState<string | null>(null);
  const right = q.right ?? [];
  const rightText = (id?: string) => right.find((r) => r.id === id)?.text;
  const current = q.left?.find((l) => l.id === open);
  return (
    <View style={{ gap: 9 }}>
      {(q.left ?? []).map((l) => {
        const chosen = pairs[l.id];
        const m: Mark = done ? (chosen === l.id ? "right" : "wrong") : chosen ? "on" : "idle";
        const c = col(m);
        return (
          <View key={l.id} style={[styles.matchRow, { backgroundColor: done ? c.bg : t.surface, borderColor: m === "idle" ? t.line2 : c.border }]}>
            <Txt v="title" style={{ fontSize: 15.5 }}>{l.text}</Txt>
            <Press onPress={() => setOpen(l.id)} disabled={done} haptic="select" scale={0.98} accessibilityLabel={`Пара для: ${l.text}`} style={[styles.pairBtn, { backgroundColor: chosen ? t.infoBg : t.fill, borderColor: chosen ? t.accent : t.line2 }]}>
              <Txt style={{ flex: 1, color: chosen ? t.ink : t.faint }} numberOfLines={2}>{rightText(chosen) ?? "Выбери пару"}</Txt>
              {!done ? <Glyph name="chevD" size={18} color={t.faint} /> : null}
            </Press>
            {done && chosen !== l.id ? <Txt v="small" color="muted">{`Верная пара: ${rightText(l.id) ?? ""}`}</Txt> : null}
          </View>
        );
      })}
      <PickSheet
        open={open != null}
        title={current?.text ?? ""}
        options={right.map((r) => ({ id: r.id, text: r.text, note: Object.entries(pairs).some(([k, v]) => v === r.id && k !== open) ? "уже выбрано" : undefined }))}
        selected={open ? pairs[open] : undefined}
        onPick={(id) => { if (open) set({ pairs: { ...pairs, [open]: id } }); setOpen(null); }}
        onClose={() => setOpen(null)}
      />
    </View>
  );
}

/** Выбор из списка в нижнем листе (системная «Назад» закрывает). */
function PickSheet({ open, title, options, selected, onPick, onClose }: {
  open: boolean; title: string; options: { id: string; text: string; note?: string }[]; selected?: string; onPick: (id: string) => void; onClose: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(6,10,30,0.55)" }]} onPress={onClose} accessibilityLabel="Закрыть" />
      {open ? (
        <Animated.View entering={SlideInDown.springify().damping(20)} style={[styles.sheet, { backgroundColor: t.surface, borderColor: t.line, paddingBottom: Math.max(ins.bottom, 14) + 8 }]}>
          <View style={[styles.handle, { backgroundColor: t.line2 }]} />
          <Txt v="eyebrow">Выбери пару</Txt>
          <Txt v="h3">{title}</Txt>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingTop: 6 }}>
            {options.map((o) => {
              const on = o.id === selected;
              return (
                <Press key={o.id} onPress={() => onPick(o.id)} haptic="select" scale={0.98} style={[styles.pickRow, { backgroundColor: on ? t.infoBg : t.fill, borderColor: on ? t.accent : t.line2 }]}>
                  <Txt style={{ flex: 1, fontSize: 16 }}>{o.text}</Txt>
                  {o.note ? <Txt v="tiny" color="faint">{o.note}</Txt> : null}
                  {on ? <Glyph name="check" size={18} color={t.accent} /> : null}
                </Press>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}
    </Modal>
  );
}

// ── Таблица ──

export function TableQ({ q, value, set, done, keyCells }: { q: PublicQuizQuestion; value?: QuizAnswer; set: (a: QuizAnswer) => void; done: boolean; keyCells?: string[] }) {
  const { t } = useTheme();
  const col = useMarkColors();
  const cells = new Set(value?.cells ?? []);
  const want = new Set(keyCells ?? []);
  const toggle = (c: string) => {
    const next = new Set(cells);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    set({ cells: [...next] });
  };
  return (
    <View style={{ gap: 10 }}>
      {(q.table?.rows ?? []).map((r, i) => (
        <View key={r} style={[styles.tableRow, { backgroundColor: t.fill }]}>
          <Txt v="title" style={{ fontSize: 15.5 }}>{r}</Txt>
          <View style={styles.cells}>
            {(q.table?.columns ?? []).map((c, j) => {
              const id = `${i}:${j}`;
              const on = cells.has(id);
              const m: Mark = done ? (want.has(id) ? "right" : on ? "wrong" : "dim") : on ? "on" : "idle";
              const k = col(m);
              const filled = m === "on" || m === "right" || m === "wrong";
              return (
                <Press key={c} onPress={() => toggle(id)} disabled={done} haptic="select" scale={0.94} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${r} — ${c}`}
                  style={[styles.cell, { backgroundColor: filled ? k.border : t.surface, borderColor: filled ? k.border : t.line2, opacity: m === "dim" ? 0.55 : 1 }]}>
                  {filled ? <Glyph name={m === "wrong" ? "close" : "check"} size={14} color="#fff" width={2.6} /> : null}
                  <Txt v="small" style={{ color: filled ? "#fff" : t.ink }}>{c}</Txt>
                </Press>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Пропуски ──

export function Blanks({ q, value, set, done, marks }: { q: PublicQuizQuestion; value?: QuizAnswer; set: (a: QuizAnswer) => void; done: boolean; marks?: boolean[] }) {
  const { t } = useTheme();
  const texts = value?.texts ?? [];
  const parts = q.prompt.split(/\{\{(\d+)\}\}/g);
  const n = q.blanks ?? 0;
  const put = (k: number, v: string) => {
    const next = Array.from({ length: n }, (_, j) => texts[j] ?? "");
    next[k] = v;
    set({ texts: next });
  };
  const tone = (k: number) => (done ? (marks?.[k] ? t.good : t.bad) : texts[k]?.trim() ? t.accent : t.faint);
  return (
    <View style={{ gap: 12 }}>
      <Txt style={styles.prompt}>
        {parts.map((p, i) => {
          if (i % 2 === 0) return p;
          const k = Number(p) - 1;
          const filled = texts[k]?.trim();
          return (
            <Txt key={i} style={[styles.prompt, { color: tone(k), backgroundColor: done ? (marks?.[k] ? t.goodBg : t.badBg) : t.infoBg, textDecorationLine: "underline" }]}>
              {filled ? ` ${filled} ` : ` (${k + 1}) ______ `}
            </Txt>
          );
        })}
      </Txt>
      {Array.from({ length: n }, (_, k) => (
        <View key={k} style={styles.blankRow}>
          <View style={[styles.num, { backgroundColor: done ? tone(k) : t.infoBg }]}><Txt v="small" style={{ color: done ? "#fff" : t.accent }}>{String(k + 1)}</Txt></View>
          <TextInput
            value={texts[k] ?? ""}
            onChangeText={(v) => put(k, v)}
            editable={!done}
            placeholder={`Пропуск ${k + 1}`}
            placeholderTextColor={t.faint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={`Пропуск ${k + 1}`}
            style={[styles.input, { flex: 1, color: t.ink, borderColor: done ? tone(k) : t.line2, backgroundColor: t.fill, fontFamily: FONT.semi }]}
          />
        </View>
      ))}
    </View>
  );
}

// ── Разбор после проверки ──

export function Feedback({ grade }: { grade: QuizGrade }) {
  const { t } = useTheme();
  const st = grade.correct ? { fg: t.good, bg: t.goodBg, label: "Верно", icon: "checkCircle" as const } : grade.partial > 0 ? { fg: t.warn, bg: t.warnBg, label: "Частично верно", icon: "half" as const } : { fg: t.bad, bg: t.badBg, label: "Неверно", icon: "xCircle" as const };
  return (
    <Animated.View entering={FadeInDown.duration(320)} style={[styles.fb, { backgroundColor: st.bg }]}>
      <View style={styles.fbHead}>
        <Glyph name={st.icon} size={18} color={st.fg} />
        <Txt v="title" style={{ color: st.fg }}>{st.label}</Txt>
      </View>
      {!grade.correct && grade.expected ? <Txt v="small"><Txt v="small" color="muted">Правильный ответ: </Txt>{grade.expected}</Txt> : null}
      {grade.explanation ? <Txt v="small" color="muted">{grade.explanation}</Txt> : null}
    </Animated.View>
  );
}

export function BankFeedback({ r }: { r: BankResult }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(320)} style={[styles.fb, { backgroundColor: r.correct ? t.goodBg : t.badBg }]}>
      <View style={styles.fbHead}>
        <Glyph name={r.correct ? "checkCircle" : "xCircle"} size={18} color={r.correct ? t.good : t.bad} />
        <Txt v="title" style={{ color: r.correct ? t.good : t.bad }}>{r.correct ? "Верно" : `Правильный ответ: ${r.answer}`}</Txt>
      </View>
      {r.explanation ? <Txt v="small" color="muted">{r.explanation}</Txt> : null}
    </Animated.View>
  );
}


const styles = StyleSheet.create({
  opt: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 10 },
  badge: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  inputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: { flex: 1, minHeight: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, fontSize: 17 },
  sign: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  key: { minWidth: 44, height: 40, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  sortRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1.5, paddingLeft: 10, paddingRight: 8, paddingVertical: 8, minHeight: 56 },
  num: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  arrow: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  matchRow: { borderRadius: 16, borderWidth: 1.5, padding: 12, gap: 8 },
  pairBtn: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 20, paddingTop: 10, gap: 6, elevation: 24 },
  handle: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 8 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 10 },
  tableRow: { borderRadius: 16, padding: 12, gap: 10 },
  cells: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 14 },
  prompt: { fontFamily: FONT.semi, fontSize: 16.5, lineHeight: 27 },
  blankRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  fb: { borderRadius: 14, padding: 12, gap: 4 },
  fbHead: { flexDirection: "row", alignItems: "center", gap: 7 },
});
