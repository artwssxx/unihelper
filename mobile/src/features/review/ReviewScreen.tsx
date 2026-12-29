import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { gradeQuestion, isAnswered, publicQuestion, type QuizAnswer, type QuizGrade } from "@/lib/quiz";
import { SESSION_SIZE, checkAnswer, dueCards, examLabel, mastery, nextDue, topicLabel, type ReviewCard } from "@/lib/reviewCards";
import { tr } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Confetti } from "~/features/flashcards/Confetti";
import { Glyph } from "~/features/flashcards/glyphs";
import { Bar, Field, RoundBtn, alpha, goBack, hhmm, href } from "~/features/flashcards/kit";
import { addMistakes, answerReview, flushPractice, useFlushOnLeave, usePractice } from "~/features/flashcards/practice";
import { phoneMistakes } from "./mistakes";
import { Mastery } from "./Mastery";
import { NUM_KEYBOARD, QuizView } from "./QuizView";

const L = ["A", "B", "C", "D", "E", "F"];
const numeric = (s: string) => /^-?[\d.,/]+$/.test(s.trim());

/** Повторение ошибок по расписанию повторений — как /lessons/review на сайте: верно — вернётся через дни, ошибка — через 10 минут. */
export default function ReviewScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { view, ready, loading } = usePractice();
  useFlushOnLeave();
  const [now, setNow] = useState(() => new Date());
  const [queue, setQueue] = useState<string[] | null>(null);
  const [pos, setPos] = useState(0);
  const [given, setGiven] = useState("");
  const [shown, setShown] = useState<{ correct: boolean } | null>(null);
  const [stats, setStats] = useState({ done: 0, right: 0 });
  const [added, setAdded] = useState(0);
  const [typed, setTyped] = useState<QuizAnswer | undefined>();
  const [typedGrade, setTypedGrade] = useState<QuizGrade | null>(null);
  const [seed, setSeed] = useState(1);
  const [passageOpen, setPassageOpen] = useState(false);

  const [synced, setSynced] = useState(false);

  // Сначала свежие данные аккаунта (копия на телефоне может отставать), потом ошибки из моков,
  // пройденных на этом телефоне, — в карточки (уже известные аккаунту не трогаем).
  useEffect(() => {
    let off = false;
    refresh().finally(() => { if (!off) setSynced(true); });
    return () => { off = true; };
  }, []);
  useEffect(() => {
    if (!ready || !synced) return;
    let off = false;
    phoneMistakes().then((g) => { if (!off) { const n = addMistakes(g); if (n) setAdded(n); } }).catch(() => {});
    return () => { off = true; };
  }, [ready, synced]);

  const cards = useMemo(() => view.cards ?? [], [view.cards]);
  const due = useMemo(() => dueCards(cards, now), [cards, now]);
  const card: ReviewCard | undefined = queue ? cards.find((c) => c.id === queue[pos]) : undefined;
  const passage = card?.passageRef ? view.cardTexts?.[card.passageRef] : undefined;
  const pq = useMemo(() => (card?.quiz ? publicQuestion(card.quiz, seed) : null), [card?.quiz, seed]);
  const inSession = Boolean(queue && pos < queue.length);
  const finished = Boolean(queue && pos >= queue.length);

  // «Назад» на Android во время занятия — закончить занятие, а не уйти с экрана.
  useEffect(() => {
    if (!inSession) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { finish(); return true; });
    return () => sub.remove();
  });

  function start() {
    const at = new Date();
    setNow(at);
    setQueue(dueCards(cards, at).slice(0, SESSION_SIZE).map((c) => c.id));
    setPos(0);
    setStats({ done: 0, right: 0 });
    reset();
  }
  function reset() {
    setShown(null);
    setGiven("");
    setTyped(undefined);
    setTypedGrade(null);
    setPassageOpen(false);
  }
  function feedback(correct: boolean) {
    Haptics.notificationAsync(correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    setShown({ correct });
    setStats((s) => ({ done: s.done + 1, right: s.right + (correct ? 1 : 0) }));
  }
  function submit(answer: string) {
    if (!card || shown || !answer.trim()) return;
    const correct = checkAnswer(card, answer);
    setGiven(answer);
    feedback(correct);
    answerReview(card.id, correct);
  }
  function submitTyped() {
    if (!card?.quiz || shown) return;
    const g = gradeQuestion(card.quiz, { ...typed, seed });
    setTypedGrade(g);
    feedback(g.correct);
    answerReview(card.id, g.correct);
  }
  function next() {
    reset();
    setSeed(Math.floor(Math.random() * 2 ** 30) + 1);
    setPos((p) => p + 1);
    if (queue && pos + 1 >= queue.length) {
      setNow(new Date());
      void flushPractice();
    }
  }
  function finish() {
    setPos(queue?.length ?? 0);
    reset();
    setNow(new Date());
    void flushPractice();
  }

  // ───── Занятие ─────
  if (inSession && queue) {
    const last = pos + 1 >= queue.length;
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <View style={{ paddingTop: ins.top + 6, paddingHorizontal: 18, gap: 10 }}>
          <View style={styles.top}>
            <RoundBtn glyph="close" label="Закончить занятие" onPress={finish} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <Txt v="small" color="muted" numberOfLines={1} style={{ flex: 1 }}>
                  {card ? `${examLabel(card.exam)} · ${topicLabel(card)} · ${card.source === "mock" ? "из мока" : "из урока"}` : ""}
                </Txt>
                <Txt v="small">{`${pos + 1} из ${queue.length}`}</Txt>
              </View>
              <Bar share={(pos + (shown ? 1 : 0)) / queue.length} color={t.acc} />
            </View>
          </View>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <ScrollView key={`${pos}`} contentContainerStyle={{ padding: 18, paddingBottom: 30, gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {!card ? (
              <Card style={{ gap: 12 }}>
                <Txt color="muted">Карточка не найдена.</Txt>
                <Button kind="ghost" title="Дальше" onPress={next} />
              </Card>
            ) : (
              <Animated.View entering={FadeInDown.springify().damping(17)} style={{ gap: 14 }}>
                {passage ? (
                  <Card style={{ padding: 0, overflow: "hidden" }}>
                    <Press onPress={() => setPassageOpen((o) => !o)} haptic="select" scale={0.99} style={styles.passageHead} accessibilityState={{ expanded: passageOpen }}>
                      <Glyph name="doc" size={18} color={t.accent} />
                      <Txt v="title" style={{ flex: 1 }}>Текст к вопросу</Txt>
                      <Glyph name={passageOpen ? "up" : "down"} size={18} color={t.faint} />
                    </Press>
                    {passageOpen ? (
                      <Animated.View entering={FadeIn.duration(200)} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                        <Txt noTranslate style={{ fontSize: 15, lineHeight: 24 }}>{passage}</Txt>
                      </Animated.View>
                    ) : null}
                  </Card>
                ) : null}

                {card.quiz && pq ? (
                  <QuizView q={pq} value={typed} onChange={setTyped} grade={typedGrade ?? undefined} />
                ) : (
                  <>
                    <Txt noTranslate style={styles.stem}>{card.stem}</Txt>
                    {card.choices?.length ? (
                      <View style={{ gap: 10 }}>
                        {card.choices.map((c, i) => {
                          const letter = L[i];
                          const isAnswer = shown && letter === card.answer.toUpperCase();
                          const isGiven = shown && letter === given;
                          const color = isAnswer ? t.good : isGiven ? t.bad : t.line2;
                          return (
                            <Press key={letter} disabled={Boolean(shown)} haptic="select" scale={0.985} onPress={() => submit(letter)} accessibilityRole="radio"
                              style={[styles.opt, { borderColor: color, backgroundColor: isAnswer ? t.goodBg : isGiven ? t.badBg : t.surface, opacity: shown && !isAnswer && !isGiven ? 0.6 : 1 }]}>
                              <View style={[styles.letter, { borderColor: color, backgroundColor: isAnswer || isGiven ? color : "transparent" }]}>
                                <Txt v="title" style={{ color: isAnswer || isGiven ? "#fff" : t.muted }}>{letter}</Txt>
                              </View>
                              <Txt noTranslate style={styles.optText}>{c}</Txt>
                              {isAnswer ? <Glyph name="check" size={20} color={t.good} width={2.6} /> : isGiven ? <Glyph name="close" size={20} color={t.bad} width={2.6} /> : null}
                            </Press>
                          );
                        })}
                      </View>
                    ) : (
                      <Field
                        value={given}
                        editable={!shown}
                        onChangeText={setGiven}
                        onSubmitEditing={() => submit(given)}
                        returnKeyType="done"
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType={numeric(card.answer) ? NUM_KEYBOARD : "default"}
                        placeholder={tr("Ответ")}
                        accessibilityLabel={tr("Ответ")}
                        style={{ fontSize: 18, borderColor: shown ? (shown.correct ? t.good : t.bad) : t.line2 }}
                      />
                    )}
                  </>
                )}

                {shown && !card.quiz ? (
                  <Animated.View entering={FadeIn.duration(220)} style={[styles.verdict, { backgroundColor: shown.correct ? t.goodBg : t.badBg }]}>
                    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                      <Glyph name={shown.correct ? "checkCircle" : "xCircle"} size={18} color={shown.correct ? t.good : t.bad} />
                      <Txt v="title" style={{ flex: 1, color: shown.correct ? t.good : t.bad }}>
                        {shown.correct ? "Верно — вернётся через несколько дней" : `Неверно. Правильный ответ: ${card.answer} — вернётся через 10 минут`}
                      </Txt>
                    </View>
                    {card.explanation ? <Txt v="small" noTranslate style={{ color: t.ink }}>{card.explanation}</Txt> : null}
                  </Animated.View>
                ) : shown && card.quiz ? (
                  <Txt v="small" color="faint">{shown.correct ? "Вернётся через несколько дней." : "Вернётся через 10 минут."}</Txt>
                ) : null}
              </Animated.View>
            )}
          </ScrollView>

          {card ? (
            <View style={[styles.bottom, { paddingBottom: ins.bottom + 14 }]}>
              {shown ? (
                <Animated.View entering={FadeInUp.duration(220)} style={{ gap: 10 }}>
                  <Button title={last ? "Закончить" : "Дальше"} onPress={next} />
                  {!shown.correct ? (
                    <Button
                      kind="ghost"
                      title="Спросить Юни"
                      icon={<Glyph name="chat" size={18} color={t.ink} />}
                      onPress={() => router.push(href("/yuni", { q: tr(`Объясни, почему в этом вопросе правильный ответ ${card.answer}, а не ${given || "мой"}: `) + card.stem.slice(0, 500) }))}
                    />
                  ) : null}
                </Animated.View>
              ) : card.quiz && pq ? (
                <Button title="Ответить" disabled={!isAnswered(pq, typed)} onPress={submitTyped} />
              ) : !card.choices?.length ? (
                <Button title="Ответить" disabled={!given.trim()} onPress={() => submit(given)} />
              ) : (
                <Txt v="small" color="faint" style={{ textAlign: "center", paddingVertical: 8 }}>Выбери вариант ответа</Txt>
              )}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ───── Обзор ─────
  const m = mastery(cards, now);
  const nd = nextDue(cards, now);
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, paddingHorizontal: 18, gap: 18 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && ready} onRefresh={() => { void refresh(); setNow(new Date()); }} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="Назад" onPress={() => goBack("/")} />
          <RoundBtn glyph="stack" label="Флеш-карточки" onPress={() => router.push(href("/flashcards"))} />
        </View>
        <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 8 }}>
          <Txt v="eyebrow">Повторение ошибок</Txt>
          <Txt v="h1">
            Ошибки, которые{"\n"}<Txt v="h1" serif style={{ color: t.acc, fontSize: 42, lineHeight: 44 }}>не повторятся</Txt>
          </Txt>
          <Txt color="muted">Вопросы, где ты ошибся в моках и мини-тестах уроков, возвращаются по расписанию повторений: ответил верно — следующий раз через несколько дней, ошибся — через 10 минут.</Txt>
          {added > 0 ? (
            <Animated.View entering={FadeIn} style={[styles.added, { backgroundColor: t.goodBg }]}>
              <Glyph name="plus" size={15} color={t.good} width={2.6} />
              <Txt v="small" style={{ color: t.good }}>{`Добавлено новых карточек из моков: ${added}.`}</Txt>
            </Animated.View>
          ) : null}
        </Animated.View>

        {!ready ? (
          <View style={{ gap: 14 }}><Skeleton h={180} r={26} /><Skeleton h={220} r={24} /></View>
        ) : !cards.length ? (
          <Card style={{ gap: 12, alignItems: "flex-start" }}>
            <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Glyph name="target" size={24} color={t.accent} /></View>
            <Txt v="h3">Карточек пока нет</Txt>
            <Txt color="muted">Они появятся после мока или мини-теста урока — из вопросов, где был неверный ответ.</Txt>
            <Button title="Пройти мок" onPress={() => router.push(href("/mocks"))} style={{ alignSelf: "stretch" }} />
          </Card>
        ) : (
          <Animated.View entering={FadeInDown.delay(80).springify().damping(18)}>
            <Card enamel="navy">
              <View style={{ gap: 12 }}>
                {finished && stats.done ? (
                  <View style={[styles.done, { backgroundColor: "rgba(255,255,255,0.1)" }]}>
                    <Glyph name="checkCircle" size={18} color={t.gold} />
                    <Txt v="title" color="white" style={{ flex: 1 }}>{`Занятие закончено: верно ${stats.right} из ${stats.done}.`}</Txt>
                  </View>
                ) : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.7)" }}>К повторению</Txt>
                    <Txt v="num" color="white">{due.length}</Txt>
                    <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>
                      {due.length ? `За одно занятие — до ${SESSION_SIZE}.` : nd ? `Ошибки на сегодня повторены. Следующие — ${fmtDate(nd, { day: "numeric", month: "long" })}, ${hhmm(nd)}.` : "Ошибки на сегодня повторены."}
                    </Txt>
                  </View>
                  <View style={[styles.orb, { borderColor: alpha(t.acc, 0.6), backgroundColor: alpha(t.acc, 0.16) }]}>
                    <Glyph name="target" size={40} color={t.acc} width={1.8} />
                  </View>
                </View>
                {due.length ? (
                  <Press onPress={start} haptic="medium" style={styles.cta}>
                    <Glyph name="flip" size={18} color="#14214d" />
                    <Txt v="title" style={{ color: "#14214d" }}>{finished ? "Ещё одно занятие" : "Начать повторение"}</Txt>
                  </Press>
                ) : null}
              </View>
            </Card>
          </Animated.View>
        )}

        {ready && m.length ? <Mastery items={m} /> : null}
      </ScrollView>
      {finished && stats.done > 0 ? <Confetti key={stats.done} y={0.3} count={stats.right === stats.done ? 40 : 22} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  passageHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  stem: { fontFamily: FONT.semi, fontSize: 17, lineHeight: 26 },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  optText: { flex: 1, fontFamily: FONT.semi, fontSize: 15.5, lineHeight: 21 },
  letter: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  verdict: { borderRadius: 18, padding: 14, gap: 8 },
  bottom: { paddingHorizontal: 18, paddingTop: 8 },
  added: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 4 },
  ico: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  done: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  orb: { width: 88, height: 88, borderRadius: 44, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  cta: { minHeight: 50, borderRadius: 16, backgroundColor: "#ffffff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 },
});
