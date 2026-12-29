import { Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import type { PublicQuizQuestion, QuizAnswer, QuizGrade } from "@/lib/quiz";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/flashcards/glyphs";
import { Field, alpha } from "~/features/flashcards/kit";

// Вопрос урока любого типа (lib/quiz.ts) — как components/quiz/QuizQuestionView.tsx на сайте, но под палец:
// порядок — кнопками «выше/ниже», пары — нажатием на вариант, пропуски — полями под текстом, таблица — галочками.
// Проверяет общий код (gradeQuestion), здесь — только ввод ответа и подсветка после проверки.

const L = "ABCDEFGHIJ";
const HINT: Partial<Record<PublicQuizQuestion["type"], string>> = {
  multiple: "Выбери все верные варианты.",
  sorting: "Расставь по порядку кнопками со стрелками.",
  matching: "Для каждого пункта слева выбери пару.",
  table: "Отметь нужные ячейки.",
  blanks: "Впиши слова в пропуски.",
  formula: "Запиши выражение, например 2x + 6. Степень — через ^.",
};
/** Числа с минусом и дробью: на Android — клавиатура с цифрами в верхнем ряду и всеми знаками. */
export const NUM_KEYBOARD = Platform.OS === "android" ? ("visible-password" as const) : ("numbers-and-punctuation" as const);

type Part = { q: PublicQuizQuestion; value: QuizAnswer | undefined; set: (p: QuizAnswer) => void; done: boolean };

export function QuizView({ q, value, onChange, grade }: { q: PublicQuizQuestion; value: QuizAnswer | undefined; onChange: (a: QuizAnswer) => void; grade?: QuizGrade }) {
  const { t } = useTheme();
  const done = Boolean(grade);
  const key = grade?.key;
  const set = (patch: QuizAnswer) => onChange({ ...(value ?? {}), ...(q.seed ? { seed: q.seed } : {}), ...patch });

  return (
    <View style={{ gap: 12 }}>
      {q.type === "blanks" ? <BlanksText q={q} value={value} marks={grade?.parts} /> : <Txt noTranslate style={styles.prompt}>{q.prompt}</Txt>}
      {HINT[q.type] && !done ? <Txt v="small" color="faint">{HINT[q.type]!}</Txt> : null}

      {(q.type === "single" || q.type === "multiple") && (
        <View style={{ gap: 10 }}>
          {q.options!.map((o, i) => {
            const on = value?.optionIds?.includes(o.id) ?? false;
            const right = key?.optionIds?.includes(o.id) ?? false;
            const state = done ? (right ? "right" : on ? "wrong" : null) : on ? "on" : null;
            const color = state === "right" ? t.good : state === "wrong" ? t.bad : state === "on" ? t.blue : t.line2;
            return (
              <Press
                key={o.id}
                disabled={done}
                haptic="select"
                scale={0.985}
                accessibilityRole={q.type === "single" ? "radio" : "checkbox"}
                accessibilityState={{ checked: on }}
                onPress={() => set({ optionIds: q.type === "single" ? [o.id] : on ? (value?.optionIds ?? []).filter((x) => x !== o.id) : [...(value?.optionIds ?? []), o.id] })}
                style={[styles.opt, { borderColor: color, backgroundColor: state === "right" ? t.goodBg : state === "wrong" ? t.badBg : state === "on" ? t.infoBg : t.surface }]}
              >
                <View style={[q.type === "single" ? styles.letter : styles.box, { borderColor: color, backgroundColor: state ? color : "transparent" }]}>
                  {q.type === "single" ? <Txt v="title" style={{ color: state ? "#fff" : t.muted }}>{L[i]}</Txt> : on || (done && right) ? <Glyph name="check" size={15} color="#fff" width={2.8} /> : null}
                </View>
                <Txt noTranslate style={styles.optText}>{o.text}</Txt>
                {done && right && !on && q.type === "multiple" ? <View style={[styles.miss, { backgroundColor: t.surface }]}><Txt v="tiny" style={{ color: t.good }}>не выбран</Txt></View> : null}
              </Press>
            );
          })}
        </View>
      )}

      {q.type === "text" && <Field value={value?.text ?? ""} editable={!done} onChangeText={(v) => set({ text: v })} placeholder={tr("Ответ")} accessibilityLabel={tr("Ответ")} autoCapitalize="none" />}
      {q.type === "formula" && (
        <Field value={value?.text ?? ""} editable={!done} onChangeText={(v) => set({ text: v })} placeholder="2x + 6" accessibilityLabel={tr("Выражение")} autoCapitalize="none" autoCorrect={false} spellCheck={false} keyboardType={NUM_KEYBOARD} />
      )}
      {(q.type === "number" || q.type === "random_number") && (
        <Field
          value={typeof value?.number === "number" ? String(value.number).replace(".", ",") : value?.number ?? ""}
          editable={!done}
          onChangeText={(v) => set({ number: v })}
          placeholder={tr("Число")}
          accessibilityLabel={tr("Ответ числом")}
          keyboardType={NUM_KEYBOARD}
          autoCorrect={false}
          style={{ maxWidth: 240 }}
        />
      )}

      {q.type === "sorting" && <Sorting q={q} value={value} set={set} done={done} keyIds={key?.optionIds} />}
      {q.type === "matching" && <Matching q={q} value={value} set={set} done={done} />}
      {q.type === "table" && <Table q={q} value={value} set={set} done={done} keyCells={key?.cells} />}
      {q.type === "blanks" && <BlanksInputs q={q} value={value} set={set} done={done} marks={grade?.parts} />}

      {grade ? (
        <Animated.View entering={FadeIn.duration(220)} style={[styles.grade, { backgroundColor: grade.correct ? t.goodBg : t.badBg }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Glyph name={grade.correct ? "checkCircle" : "xCircle"} size={18} color={grade.correct ? t.good : t.bad} />
            <Txt v="title" style={{ color: grade.correct ? t.good : t.bad }}>{grade.correct ? "Верно" : grade.partial > 0 ? "Частично верно" : "Неверно"}</Txt>
          </View>
          {!grade.correct && grade.expected ? (
            <Txt v="small" color="muted">Правильный ответ: <Txt v="small" noTranslate style={{ color: t.ink }}>{grade.expected}</Txt></Txt>
          ) : null}
          {grade.explanation ? <Txt v="small" noTranslate style={{ color: t.ink }}>{grade.explanation}</Txt> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function Sorting({ q, value, set, done, keyIds }: Part & { keyIds?: string[] }) {
  const { t } = useTheme();
  const order = value?.optionIds?.length === q.options!.length ? value.optionIds : q.options!.map((o) => o.id);
  const text = (id: string) => q.options!.find((o) => o.id === id)?.text ?? "";
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ optionIds: next });
  };
  return (
    <View style={{ gap: 8 }}>
      {order.map((id, i) => {
        const ok = keyIds?.[i] === id;
        return (
          <Animated.View key={id} layout={LinearTransition.springify().damping(18)} style={[styles.sortRow, {
            borderColor: done ? (ok ? t.good : t.bad) : t.line2, backgroundColor: done ? (ok ? t.goodBg : t.badBg) : t.surface,
          }]}>
            <View style={[styles.num, { backgroundColor: t.fill }]}><Txt v="small">{i + 1}</Txt></View>
            <Txt noTranslate style={[styles.optText, { flex: 1 }]}>{text(id)}</Txt>
            {!done ? (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Press onPress={() => move(i, -1)} disabled={i === 0} haptic="select" accessibilityLabel={`${tr("Выше")}: ${text(id)}`} style={[styles.arrow, { borderColor: t.line2, opacity: i === 0 ? 0.3 : 1 }]}>
                  <Glyph name="up" size={18} color={t.ink} />
                </Press>
                <Press onPress={() => move(i, 1)} disabled={i === order.length - 1} haptic="select" accessibilityLabel={`${tr("Ниже")}: ${text(id)}`} style={[styles.arrow, { borderColor: t.line2, opacity: i === order.length - 1 ? 0.3 : 1 }]}>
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

function Matching({ q, value, set, done }: Part) {
  const { t } = useTheme();
  const pairs = value?.pairs ?? {};
  return (
    <View style={{ gap: 10 }}>
      {q.left!.map((l) => {
        const ok = pairs[l.id] === l.id;
        return (
          <View key={l.id} style={[styles.match, { borderColor: done ? (ok ? t.good : t.bad) : t.line2, backgroundColor: done ? (ok ? t.goodBg : t.badBg) : t.surface }]}>
            <Txt v="title" noTranslate>{l.text}</Txt>
            <View style={styles.wrap}>
              {q.right!.map((r) => {
                const on = pairs[l.id] === r.id;
                return (
                  <Press key={r.id} disabled={done} haptic="select" scale={0.97} onPress={() => set({ pairs: { ...pairs, [l.id]: on ? "" : r.id } })}
                    accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={[styles.pairChip, { borderColor: on ? t.blue : t.line2, backgroundColor: on ? t.infoBg : t.fill }]}>
                    <Txt v="small" noTranslate style={{ color: on ? t.ink : t.muted }}>{r.text}</Txt>
                  </Press>
                );
              })}
            </View>
            {done && !ok ? (
              <Txt v="tiny" color="muted">Верная пара: <Txt v="tiny" noTranslate style={{ color: t.ink }}>{q.right!.find((r) => r.id === l.id)?.text ?? ""}</Txt></Txt>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function Table({ q, value, set, done, keyCells }: Part & { keyCells?: string[] }) {
  const { t } = useTheme();
  const cells = new Set(value?.cells ?? []);
  const want = new Set(keyCells ?? []);
  const toggle = (c: string) => {
    const next = new Set(cells);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    set({ cells: [...next] });
  };
  const cols = q.table!.columns;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={[styles.table, { borderColor: t.line }]}>
        <View style={[styles.tr, { backgroundColor: t.fill }]}>
          <View style={styles.th} />
          {cols.map((c) => <View key={c} style={styles.td}><Txt v="tiny" noTranslate style={{ textAlign: "center" }}>{c}</Txt></View>)}
        </View>
        {q.table!.rows.map((r, i) => (
          <View key={r} style={[styles.tr, { borderTopWidth: 1, borderTopColor: t.line }]}>
            <View style={styles.th}><Txt v="small" noTranslate>{r}</Txt></View>
            {cols.map((c, j) => {
              const id = `${i}:${j}`;
              const on = cells.has(id);
              const bg = done ? (want.has(id) ? t.good : on ? t.badBg : "transparent") : on ? t.blue : "transparent";
              const border = done ? (want.has(id) ? t.good : on ? t.bad : t.line2) : on ? t.blue : t.line2;
              return (
                <View key={c} style={styles.td}>
                  <Press disabled={done} haptic="select" onPress={() => toggle(id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${r} — ${c}`}
                    style={[styles.cell, { backgroundColor: bg, borderColor: border }]}>
                    {on || (done && want.has(id)) ? <Glyph name={done && on && !want.has(id) ? "close" : "check"} size={16} color={done && !want.has(id) ? t.bad : "#fff"} width={2.6} /> : null}
                  </Press>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/** Текст с пропусками: на месте {{n}} — вписанное слово (или номер пропуска), подсвечено. */
function BlanksText({ q, value, marks }: { q: PublicQuizQuestion; value: QuizAnswer | undefined; marks?: boolean[] }) {
  const { t } = useTheme();
  const parts = q.prompt.split(/\{\{(\d+)\}\}/g);
  return (
    <Txt noTranslate style={styles.prompt}>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        const k = Number(p) - 1;
        const v = value?.texts?.[k]?.trim();
        const c = marks ? (marks[k] ? t.good : t.bad) : t.accent;
        return <Txt key={i} noTranslate style={[styles.prompt, { color: c, backgroundColor: alpha(c, 0.14) }]}>{v ? ` ${v} ` : ` (${k + 1}) ____ `}</Txt>;
      })}
    </Txt>
  );
}

function BlanksInputs({ q, value, set, done, marks }: Part & { marks?: boolean[] }) {
  const { t } = useTheme();
  const n = q.blanks ?? 0;
  const texts = value?.texts ?? [];
  return (
    <View style={{ gap: 8 }}>
      {Array.from({ length: n }, (_, k) => (
        <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={[styles.num, { backgroundColor: t.fill }]}><Txt v="small">{k + 1}</Txt></View>
          <Field
            value={texts[k] ?? ""}
            editable={!done}
            autoCapitalize="none"
            accessibilityLabel={`${tr("Пропуск")} ${k + 1}`}
            onChangeText={(v) => {
              const next = Array.from({ length: n }, (_, j) => texts[j] ?? "");
              next[k] = v;
              set({ texts: next });
            }}
            style={{ flex: 1, borderColor: done ? (marks?.[k] ? t.good : t.bad) : t.line2 }}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: { fontFamily: FONT.semi, fontSize: 16.5, lineHeight: 25 },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  optText: { flex: 1, fontFamily: FONT.semi, fontSize: 15.5, lineHeight: 21 },
  letter: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  miss: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  sortRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 8 },
  num: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  arrow: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  match: { borderRadius: 18, borderWidth: 1.5, padding: 12, gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pairChip: { borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 8, minHeight: 38, justifyContent: "center" },
  table: { borderWidth: 1, borderRadius: 16, overflow: "hidden", minWidth: "100%" },
  tr: { flexDirection: "row", alignItems: "center" },
  th: { width: 120, paddingHorizontal: 10, paddingVertical: 8 },
  td: { width: 64, alignItems: "center", justifyContent: "center", paddingVertical: 6, paddingHorizontal: 4 },
  cell: { width: 40, height: 40, borderRadius: 10, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  grade: { borderRadius: 18, padding: 14, gap: 6 },
});
