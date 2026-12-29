import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import type { Lesson } from "@/lib/content/lessons";
import { isAnswered, QUIZ_TYPE_LABEL, type PublicQuizQuestion, type QuizAnswer, type QuizType } from "@/lib/quiz";
import type { CardSource } from "@/lib/reviewCards";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph } from "../glyphs";
import { saveQuiz } from "../model";
import { checkQuiz, loadQuiz, type BankQuestion, type Checked, type Loaded } from "./api";
import { AnswerInput, BankFeedback, Blanks, ChoiceList, Feedback, Matching, Sorting, TableQ } from "./parts";

// Мини-тест урока: вопросы приходят без ответов, проверяет сервер (как у сайта). Ответы и разбор — только после проверки.
// Итог: балл урока и ошибки в карточки повторения (saveQuiz), от 60% сервер начисляет монеты за урок.

const L = "ABCDEFGH";
const HINT: Partial<Record<QuizType, string>> = {
  multiple: "Выбери все верные варианты.",
  sorting: "Расставь по порядку кнопками со стрелками.",
  matching: "Для каждого пункта выбери пару.",
  table: "Отметь нужные ячейки.",
  blanks: "Впиши слова в пропуски.",
  formula: "Запиши выражение, например 2x + 6. Степень — через ^.",
};

/** Начальные ответы, которые уже что-то значат: порядок как показан, пустая таблица. */
function defaults(typed: PublicQuizQuestion[]): Record<string, QuizAnswer> {
  const out: Record<string, QuizAnswer> = {};
  for (const q of typed) {
    if (q.type === "sorting") out[q.id] = { optionIds: (q.options ?? []).map((o) => o.id) };
    if (q.type === "table") out[q.id] = { cells: [] };
  }
  return out;
}

type Props = {
  lesson: Lesson;
  courseTitle: string;
  watched: boolean;
  /** Тест сдан от 60% — экран обновит монеты и покажет поздравление. */
  onPassed: () => void;
  onReview: () => void;
};

/** «Пройти ещё раз» — новая попытка с нуля (новый сид у задач с числами): раунд пересоздаётся по ключу. */
export function Quiz(props: Props) {
  const [round, setRound] = useState(0);
  return <QuizRound key={`${props.lesson.id}:${round}`} {...props} onRetry={() => setRound((r) => r + 1)} />;
}

function QuizRound({ lesson, courseTitle, watched, onPassed, onReview, onRetry }: Props & { onRetry: () => void }) {
  const { t } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, QuizAnswer>>({});
  const [res, setRes] = useState<Checked | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [mistakes, setMistakes] = useState(0);

  useEffect(() => {
    let off = false;
    loadQuiz(lesson.id).then((l) => {
      if (off) return;
      setLoaded(l);
      setTyped(l.kind === "ok" ? defaults(l.typed) : {});
    });
    return () => { off = true; };
  }, [lesson.id]);

  if (!loaded) {
    return (
      <Card style={{ gap: 12 }}>
        <Skeleton w="45%" h={20} />
        <Skeleton h={52} r={16} />
        <Skeleton h={52} r={16} />
        <Skeleton w="70%" h={52} r={16} />
      </Card>
    );
  }
  if (loaded.kind === "pro") {
    return (
      <Card style={{ gap: 10 }}>
        <Txt v="title">Мини-тест этого урока — в Pro</Txt>
        <Txt v="small" color="muted">Конспект открыт всем, а тест с разбором ответов — с Pro. Можно открыть Pro на день за UniCoins.</Txt>
        <Button title="Открыть Pro" onPress={() => router.push("/pro")} />
        <Button kind="ghost" title="Pro за UniCoins" onPress={() => router.push({ pathname: "/coins", params: { section: "shop" } })} />
      </Card>
    );
  }
  if (loaded.kind !== "ok") {
    return (
      <Card style={{ gap: 10 }}>
        <Txt v="title">{loaded.kind === "missing" ? "Тест к этому уроку не найден" : "Не получилось загрузить вопросы"}</Txt>
        <Txt v="small" color="muted">{loaded.kind === "missing" ? "Возможно, урок обновили. Загляни позже." : "Проверь интернет и попробуй ещё раз."}</Txt>
        {loaded.kind === "error" ? <Button kind="ghost" title="Повторить" onPress={onRetry} /> : null}
      </Card>
    );
  }

  const { bank, typed: tq } = loaded;
  const total = bank.length + tq.length;
  if (!total) return null;
  const answered = bank.filter((q) => answers[q.id]?.trim()).length + tq.filter((q) => isAnswered(q, typed[q.id])).length;
  const ready = answered === total;
  const right = res ? res.results.filter((r) => r.correct).length + res.typed.filter((g) => g.correct).length : 0;

  async function check() {
    setBusy(true);
    setFailed(false);
    const r = await checkQuiz(lesson.id, answers, typed);
    setBusy(false);
    if (r === "pro") return setLoaded({ kind: "pro" });
    if (r === "error") {
      setFailed(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    setRes(r);
    Haptics.notificationAsync(r.score >= 0.6 ? Haptics.NotificationFeedbackType.Success : r.score > 0 ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error).catch(() => {});
    // Ошибки — в карточки повторения, как у сайта (addLessonMistakes).
    const items: CardSource[] = [
      ...r.results.filter((x) => !x.correct).flatMap((x) => {
        const q = bank.find((b) => b.id === x.id);
        return q ? [{ id: x.id, domain: q.domain ?? lesson.domains[0] ?? "Другое", skill: q.skill, stem: q.stem, choices: q.choices, answer: x.answer, explanation: x.explanation ?? "" }] : [];
      }),
      ...r.typed.filter((g) => !g.correct).map((g) => ({ id: `${lesson.id}:${g.id}`, domain: g.question.domain ?? lesson.domains[0] ?? courseTitle, stem: g.question.prompt, answer: g.expected, explanation: g.explanation, quiz: g.question })),
    ];
    setMistakes(items.length);
    await saveQuiz(lesson, r.score, items);
    if (r.score >= 0.6) onPassed();
  }

  const setTypedOne = (q: PublicQuizQuestion, patch: QuizAnswer) =>
    setTyped((cur) => ({ ...cur, [q.id]: { ...(cur[q.id] ?? {}), ...(q.seed ? { seed: q.seed } : {}), ...patch } }));

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head}>
        <View style={[styles.headIcon, { backgroundColor: t.warnBg }]}><Glyph name="target" size={19} color={t.acc} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">Мини-тест</Txt>
          <Txt v="tiny" color="faint">{res ? `Проверено: верно ${right} из ${total}` : `Отвечено ${answered} из ${total}`}</Txt>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: t.fill }]}>
        <Animated.View style={{ width: `${((res ? total : answered) / total) * 100}%`, height: "100%", borderRadius: 3, backgroundColor: res ? (res.score >= 0.6 ? t.good : t.warn) : t.accent }} />
      </View>

      {bank.map((q, i) => (
        <BankCard key={q.id} q={q} n={i + 1} value={answers[q.id] ?? ""} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} result={res?.results.find((x) => x.id === q.id)} />
      ))}
      {tq.map((q, i) => {
        const g = res?.typed.find((x) => x.id === q.id);
        const v = typed[q.id];
        const done = Boolean(res);
        return (
          <Card key={q.id} style={{ gap: 12 }}>
            <QHead n={bank.length + i + 1} label={QUIZ_TYPE_LABEL[q.type]} state={g ? (g.correct ? "right" : "wrong") : null} />
            {q.type !== "blanks" ? <Txt style={styles.prompt}>{q.prompt}</Txt> : null}
            {HINT[q.type] && !done ? <Txt v="tiny" color="faint">{HINT[q.type]}</Txt> : null}
            {q.type === "single" || q.type === "multiple" ? (
              <ChoiceList
                options={q.options ?? []}
                selected={v?.optionIds ?? []}
                multi={q.type === "multiple"}
                done={done}
                correct={g?.key.optionIds}
                onToggle={(id) => {
                  const cur = v?.optionIds ?? [];
                  setTypedOne(q, { optionIds: q.type === "single" ? [id] : cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
                }}
              />
            ) : q.type === "text" || q.type === "formula" ? (
              <AnswerInput kind={q.type} value={v?.text ?? ""} onChange={(text) => setTypedOne(q, { text })} done={done} ok={g?.correct} />
            ) : q.type === "number" || q.type === "random_number" ? (
              <AnswerInput kind="number" value={v?.number == null ? "" : String(v.number)} onChange={(number) => setTypedOne(q, { number })} done={done} ok={g?.correct} />
            ) : q.type === "sorting" ? (
              <Sorting q={q} value={v} set={(a) => setTypedOne(q, a)} done={done} keyIds={g?.key.optionIds} />
            ) : q.type === "matching" ? (
              <Matching q={q} value={v} set={(a) => setTypedOne(q, a)} done={done} />
            ) : q.type === "table" ? (
              <TableQ q={q} value={v} set={(a) => setTypedOne(q, a)} done={done} keyCells={g?.key.cells} />
            ) : q.type === "blanks" ? (
              <Blanks q={q} value={v} set={(a) => setTypedOne(q, a)} done={done} marks={g?.parts} />
            ) : null}
            {g ? <Feedback grade={g} /> : null}
          </Card>
        );
      })}

      {failed ? <Txt v="small" style={{ color: t.bad }}>Не получилось проверить. Проверь интернет и попробуй ещё раз.</Txt> : null}
      {res ? (
        <Result right={right} total={total} score={res.score} watched={watched} mistakes={mistakes} marks={[...res.results.map((x) => x.correct), ...res.typed.map((x) => x.correct)]} onRetry={onRetry} onReview={onReview} />
      ) : (
        <View style={{ gap: 8 }}>
          <Button title={busy ? "Проверяем…" : "Проверить ответы"} onPress={() => void check()} loading={busy} disabled={!ready} />
          {!ready ? <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Ответь на все вопросы, чтобы проверить.</Txt> : null}
        </View>
      )}
    </View>
  );
}

function QHead({ n, label, state }: { n: number; label: string; state: "right" | "wrong" | null }) {
  const { t } = useTheme();
  const c = state === "right" ? t.good : state === "wrong" ? t.bad : t.accent;
  return (
    <View style={styles.qhead}>
      <View style={[styles.qnum, { backgroundColor: state ? c : t.infoBg }]}>
        {state ? <Glyph name={state === "right" ? "check" : "close"} size={14} color="#fff" width={2.6} /> : <Txt v="small" style={{ color: t.accent }}>{String(n)}</Txt>}
      </View>
      <Txt v="eyebrow" style={{ color: t.faint, flex: 1 }}>{`Вопрос ${n} · ${label}`}</Txt>
    </View>
  );
}

function BankCard({ q, n, value, onChange, result }: { q: BankQuestion; n: number; value: string; onChange: (v: string) => void; result?: { correct: boolean; answer: string; explanation: string; id: string } }) {
  const { t } = useTheme();
  const done = Boolean(result);
  return (
    <Card style={{ gap: 12 }}>
      <QHead n={n} label="как в моке" state={result ? (result.correct ? "right" : "wrong") : null} />
      {q.passage ? (
        <View style={[styles.passage, { backgroundColor: t.fill, borderLeftColor: t.accent }]}>
          <Txt style={{ fontSize: 15.5, lineHeight: 24 }} color="muted">{q.passage}</Txt>
        </View>
      ) : null}
      <Txt style={styles.prompt}>{q.stem}</Txt>
      {q.choices?.length ? (
        <ChoiceList
          options={q.choices.map((c, j) => ({ id: L[j], text: c }))}
          selected={value ? [value] : []}
          multi={false}
          done={done}
          correct={result ? [result.answer.trim().toUpperCase()] : undefined}
          onToggle={onChange}
        />
      ) : (
        <AnswerInput kind={q.answerType === "spr" ? "number" : "text"} value={value} onChange={onChange} done={done} ok={result?.correct} />
      )}
      {result ? <BankFeedback r={result} /> : null}
    </Card>
  );
}

function Result({ right, total, score, watched, mistakes, marks, onRetry, onReview }: {
  right: number; total: number; score: number; watched: boolean; mistakes: number; marks: boolean[]; onRetry: () => void; onReview: () => void;
}) {
  const ok = score >= 0.6;
  return (
    <Animated.View entering={FadeInDown.springify().damping(16)}>
      <Card enamel={ok ? "blue" : "navy"} style={{ gap: 12 }}>
        <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.75)" }}>Результат</Txt>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <Animated.View entering={ZoomIn.delay(120).springify()}><Txt v="num" color="white">{String(right)}</Txt></Animated.View>
          <Txt v="h3" style={{ color: "rgba(255,255,255,0.75)", marginBottom: 6 }}>{`из ${total}`}</Txt>
        </View>
        <View style={styles.dots}>
          {marks.map((m, i) => (
            <Animated.View key={i} entering={FadeIn.delay(200 + i * 90)} style={[styles.dot, { backgroundColor: m ? "#6fd394" : "#ff8a80" }]} />
          ))}
        </View>
        <Txt style={{ color: "rgba(255,255,255,0.88)" }}>
          {ok ? (watched ? "Тест сдан — урок засчитан." : "Тест сдан. Отметь конспект прочитанным — и урок засчитан.") : "Нужно от 60% верных. Перечитай конспект и попробуй ещё раз."}
        </Txt>
        {mistakes > 0 ? (
          <Press onPress={onReview} haptic="select" style={styles.reviewLink}>
            <Glyph name="refresh" size={16} color="#ffffff" />
            <Txt v="small" color="white" style={{ flex: 1 }}>{`Ошибки (${mistakes}) — в карточках повторения`}</Txt>
            <Glyph name="chevR" size={16} color="rgba(255,255,255,0.7)" />
          </Press>
        ) : null}
        <Press onPress={onRetry} haptic="medium" style={styles.retry}>
          <Glyph name="retry" size={17} color="#ffffff" />
          <Txt v="title" color="white">Пройти ещё раз</Txt>
        </Press>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  track: { height: 5, borderRadius: 3, overflow: "hidden" },
  qhead: { flexDirection: "row", alignItems: "center", gap: 9 },
  qnum: { width: 26, height: 26, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  prompt: { fontSize: 16.5, lineHeight: 25, fontFamily: FONT.semi },
  passage: { borderRadius: 14, borderLeftWidth: 3, padding: 12 },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dot: { width: 22, height: 8, borderRadius: 4 },
  reviewLink: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, padding: 12, backgroundColor: "rgba(255,255,255,0.1)" },
  retry: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", backgroundColor: "rgba(255,255,255,0.08)" },
});
