import { useEffect, useRef, type ComponentRef } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { FlagToggle, LETTERS } from "./runner";
import type { Active, Passage, PublicQuestion } from "./types";
import { tr } from "~/i18n";

// IELTS Reading на телефоне: текст и вопросы — две страницы, переключатель внизу под большим пальцем.
// Обе страницы остаются в памяти: переключение не сбрасывает, где ты читал.

export type ReadView = "text" | "questions";

/** Абзацы текста; строка из одной буквы (A, B…) — метка абзаца для заданий на заголовки. */
function paragraphs(text: string): { label?: string; body: string }[] {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = /^([A-H])\s*\n([\s\S]+)$/.exec(p);
    return m ? { label: m[1], body: m[2].trim() } : { body: p };
  });
}

export function passageOf(a: Active): { passage: Passage | undefined; idx: number[]; pIndex: number; passages: Passage[] } {
  const passages = a.att.passages ?? [];
  const curQ = a.att.questions[a.cur];
  const passage = passages.find((p) => p.id === curQ?.passageId) ?? passages[0];
  const idx = a.att.questions.map((q, i) => ({ q, i })).filter(({ q }) => !passage || !q.passageId || q.passageId === passage.id).map(({ i }) => i);
  return { passage, idx, pIndex: passage ? passages.indexOf(passage) : 0, passages };
}

export function ReadingPane(props: {
  a: Active;
  view: ReadView;
  jump: { qid: string; n: number } | null;
  focusQ: (i: number) => void;
  goPassage: (pIndex: number) => void;
  setAnswer: (qid: string, v: string) => void;
  toggleFlag: (qid: string) => void;
  onFinish: () => void;
}) {
  const { t } = useTheme();
  const { a } = props;
  const { passage, idx, pIndex, passages } = passageOf(a);
  const textScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const qScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const ys = useRef<Record<string, number>>({});
  const pid = passage?.id;
  useEffect(() => {
    textScroll.current?.scrollTo({ y: 0, animated: false });
    qScroll.current?.scrollTo({ y: 0, animated: false });
  }, [pid]);
  // Переход из сетки вопросов: прокрутить к нужному вопросу, когда страница отрисуется.
  useEffect(() => {
    if (!props.jump) return;
    const qid = props.jump.qid;
    const id = setTimeout(() => {
      const y = ys.current[qid];
      if (y != null) qScroll.current?.scrollTo({ y: Math.max(0, y - 10), animated: true });
    }, 140);
    return () => clearTimeout(id);
  }, [props.jump]);

  const next = passages[pIndex + 1];
  const tabs = passages.length > 1 ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={{ flexGrow: 0 }}>
      {passages.map((p, i) => {
        const qs = a.att.questions.filter((q) => q.passageId === p.id);
        const done = qs.filter((q) => (a.answers[q.id] ?? "") !== "").length;
        const on = p.id === passage?.id;
        return (
          <Press key={p.id} onPress={() => props.goPassage(i)} haptic="select" scale={0.95} style={[styles.tab, { backgroundColor: on ? t.blue : t.fill, borderColor: on ? t.blue : t.line }]}>
            <Txt v="small" style={{ color: on ? "#ffffff" : t.ink }}>{`Текст ${i + 1}`}</Txt>
            <Txt v="tiny" style={{ color: on ? "rgba(255,255,255,0.8)" : t.faint }}>{`${done}/${qs.length}`}</Txt>
          </Press>
        );
      })}
    </ScrollView>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      {tabs}
      <View style={[{ flex: 1 }, props.view !== "text" && styles.hidden]}>
        <ScrollView ref={textScroll} contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 14 }} showsVerticalScrollIndicator={false}>
          {passage ? (
            <Animated.View key={passage.id} entering={FadeIn.duration(260)} style={{ gap: 14 }}>
              <Txt v="eyebrow" color="faint">{`Reading Passage ${pIndex + 1}`}</Txt>
              <Txt v="h2" selectable>{passage.title}</Txt>
              {paragraphs(passage.text).map((p, i) => (
                <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                  {p.label ? (
                    <View style={[styles.pLabel, { backgroundColor: t.infoBg }]}><Txt v="small" color="accent">{p.label}</Txt></View>
                  ) : null}
                  <Txt style={[styles.read, { color: t.ink, flex: 1 }]} selectable>{p.body}</Txt>
                </View>
              ))}
            </Animated.View>
          ) : null}
        </ScrollView>
      </View>
      <View style={[{ flex: 1 }, props.view !== "questions" && styles.hidden]}>
        <ScrollView ref={qScroll} contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {idx.map((i, k) => {
            const q = a.att.questions[i];
            const prev = k > 0 ? a.att.questions[idx[k - 1]] : undefined;
            return (
              <View key={q.id} onLayout={(e) => { ys.current[q.id] = e.nativeEvent.layout.y; }} style={{ gap: 10 }}>
                {q.group && q.group !== prev?.group ? (
                  <View style={[styles.group, { backgroundColor: t.infoBg }]}>
                    <Glyph name="layers" size={16} color={t.accent} />
                    <Txt v="small" style={{ flex: 1, color: t.ink }}>{q.group}</Txt>
                  </View>
                ) : null}
                <RQuestion
                  q={q}
                  n={i + 1}
                  cur={i === a.cur}
                  given={a.answers[q.id] ?? ""}
                  flagged={a.flags.includes(q.id)}
                  onFocus={() => props.focusQ(i)}
                  onAnswer={(v) => props.setAnswer(q.id, v)}
                  onFlag={() => props.toggleFlag(q.id)}
                />
              </View>
            );
          })}
          {next ? (
            <Press onPress={() => props.goPassage(pIndex + 1)} scale={0.98} style={[styles.end, { borderColor: t.line2, backgroundColor: t.fill }]}>
              <Txt v="title">{`Дальше: текст ${pIndex + 2}`}</Txt>
              <Glyph name="arrow" size={18} color={t.ink} />
            </Press>
          ) : (
            <Press onPress={props.onFinish} haptic="medium" scale={0.98} style={[styles.end, { backgroundColor: t.cta[1], borderColor: t.cta[1] }]}>
              <Txt v="title" style={{ color: t.onCta }}>Завершить тест</Txt>
            </Press>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function RQuestion({ q, n, cur, given, flagged, onFocus, onAnswer, onFlag }: { q: PublicQuestion; n: number; cur: boolean; given: string; flagged: boolean; onFocus: () => void; onAnswer: (v: string) => void; onFlag: () => void }) {
  const { t } = useTheme();
  const choices = q.choices ?? [];
  const pills = choices.length > 0 && choices.length <= 4 && choices.every((c) => c.length <= 16);
  return (
    <View style={[styles.card, { backgroundColor: t.surface, borderColor: cur ? t.blue : t.line }]}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <View style={[styles.num, { backgroundColor: cur ? t.blue : given ? t.infoBg : t.fill }]}>
          <Txt v="small" style={{ color: cur ? "#ffffff" : given ? t.accent : t.muted }}>{n}</Txt>
        </View>
        <Txt style={[styles.stem, { color: t.ink }]}>{q.stem}</Txt>
        <FlagToggle compact on={flagged} onPress={onFlag} />
      </View>
      {q.answerType === "mcq" ? (
        pills ? (
          <View style={styles.pills}>
            {choices.map((c, ci) => {
              const L = LETTERS[ci], on = given === L;
              return (
                <Press key={L} onPress={() => { onFocus(); onAnswer(on ? "" : L); }} haptic="select" scale={0.95} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.pill, { backgroundColor: on ? t.blue : t.surface, borderColor: on ? t.blue : t.line2 }]}>
                  <Txt v="small" style={{ color: on ? "#ffffff" : t.ink }}>{c}</Txt>
                </Press>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {choices.map((c, ci) => {
              const L = LETTERS[ci], on = given === L;
              return (
                <Press key={L} onPress={() => { onFocus(); onAnswer(on ? "" : L); }} haptic="select" scale={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.row, { backgroundColor: on ? t.infoBg : "transparent", borderColor: on ? t.blue : t.line2 }]}>
                  <View style={[styles.rowL, { backgroundColor: on ? t.blue : t.fill }]}><Txt v="tiny" style={{ color: on ? "#ffffff" : t.muted }}>{L}</Txt></View>
                  <Txt v="small" style={{ flex: 1, color: t.ink }}>{c}</Txt>
                </Press>
              );
            })}
          </View>
        )
      ) : (
        <TextInput
          value={given}
          onChangeText={(v) => onAnswer(v.slice(0, 60))}
          onFocus={onFocus}
          placeholder={tr("Твой ответ")}
          placeholderTextColor={t.faint}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          returnKeyType="done"
          accessibilityLabel={tr(`Ответ на вопрос ${n}`)}
          style={[styles.input, { color: t.ink, borderColor: given ? t.blue : t.line2, backgroundColor: t.surface2 }]}
        />
      )}
    </View>
  );
}

/** Нижняя панель Reading: «Текст / Вопросы» и сетка всех вопросов. */
export function ReadingBottom({ a, view, setView, onGrid }: { a: Active; view: ReadView; setView: (v: ReadView) => void; onGrid: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { idx } = passageOf(a);
  const done = idx.filter((i) => (a.answers[a.att.questions[i].id] ?? "") !== "").length;
  return (
    <View style={[styles.bottom, { paddingBottom: Math.max(ins.bottom, 10) + 4, borderTopColor: t.line, backgroundColor: t.bg }]}>
      <View style={{ flex: 1 }}>
        <Segmented<ReadView> items={[{ key: "text", label: "Текст" }, { key: "questions", label: `Вопросы · ${done}/${idx.length}` }]} value={view} onChange={setView} />
      </View>
      <Press onPress={onGrid} haptic="select" accessibilityLabel="Все вопросы" style={[styles.gridBtn, { backgroundColor: t.fill }]}>
        <Glyph name="grid" size={19} color={t.ink} />
        {a.flags.length ? <View style={[styles.badge, { backgroundColor: t.acc }]}><Txt v="tiny" color="white">{a.flags.length}</Txt></View> : null}
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { display: "none" },
  tabs: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  tab: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 38 },
  pLabel: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", marginTop: 2 },
  read: { fontFamily: FONT.regular, fontSize: 16.5, lineHeight: 27 },
  group: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: 16, padding: 12, marginTop: 6 },
  card: { borderWidth: 1.5, borderRadius: 20, padding: 14, gap: 12 },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  stem: { flex: 1, fontFamily: FONT.semi, fontSize: 15.5, lineHeight: 23, marginTop: 3 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { minHeight: 42, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 16, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1.5, borderRadius: 14, padding: 10, minHeight: 46 },
  rowL: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, height: 48, fontFamily: FONT.semi, fontSize: 16 },
  end: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: 18, minHeight: 54, marginTop: 6 },
  bottom: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1 },
  gridBtn: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
});
