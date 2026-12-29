import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ANSWER_SEC, PREP_SEC, type SpeakingQuestion } from "@/lib/mocks/bank/ieltsSpeaking";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { hush, say, type Take, type useRecorder } from "./audio";
import { SGlyph } from "./glyphs";
import { Countdown, Examiner, MicButton, Wave, fmtSec } from "./kit";

// Один вопрос: экзаменатор читает его вслух, потом сразу запись с таймером и жёстким пределом (как у сайта).
// Part 2 — минута подготовки с заметками. Без микрофона — ответ текстом.

type Rec = ReturnType<typeof useRecorder>;
type Stage = "asking" | "prep" | "recording";

export const PART_TITLE: Record<1 | 2 | 3, string> = { 1: "Part 1 · Вопросы о тебе", 2: "Part 2 · Карточка", 3: "Part 3 · Обсуждение" };

export function QuestionStep({ q, steps, index, typedMode, voiceOn, rec, onRecorded, onTyped, onExit }: {
  q: SpeakingQuestion; steps: SpeakingQuestion[]; index: number; typedMode: boolean; voiceOn: boolean; rec: Rec;
  onRecorded: (take: Take | null) => void; onTyped: (text: string) => void; onExit: () => void;
}) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const [stage, setStage] = useState<Stage>(q.part === 2 ? "prep" : "asking");
  const [speaking, setSpeaking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const [micError, setMicError] = useState(false);
  const [typedHere, setTypedHere] = useState(typedMode);
  const t0 = useRef(0);
  const stopping = useRef(false);
  const started = useRef(false);
  const prepDone = useRef(false);
  const alive = useRef(true);
  const limits = ANSWER_SEC[q.part];
  const typed = typedMode || typedHere;

  useEffect(() => () => { alive.current = false; }, []);

  const talk = useCallback(async (s: string) => {
    if (!voiceOn) return;
    setSpeaking(true);
    await say(s, true);
    if (alive.current) setSpeaking(false);
  }, [voiceOn]);

  const startRec = useCallback(async () => {
    if (!alive.current || started.current) return;
    started.current = true;
    t0.current = Date.now();
    setElapsed(0);
    if (typed) { setStage("recording"); return; }
    try {
      await rec.start();
      if (!alive.current) { await rec.cancel(); return; }
      t0.current = Date.now();
      setStage("recording");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      setMicError(true);
      setTypedHere(true);
      setStage("recording");
    }
  }, [typed, rec]);

  const stopRec = useCallback(async () => {
    if (stopping.current || !rec.recording) return;
    stopping.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const take = await rec.stop();
    onRecorded(take);
  }, [rec, onRecorded]);

  // Экзаменатор задаёт вопрос, потом сразу запись (Part 2 — после подготовки).
  useEffect(() => {
    t0.current = Date.now();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- голос экзаменатора — внешний процесс, состояние «говорит» ставится по нему
    if (q.part === 2) talk(`Now I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. You have one minute to prepare. ${q.text}`);
    else talk(q.text).then(() => startRec());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- один раз на вопрос
  }, []);

  // Таймер: подготовка Part 2 и запись ответа с жёстким пределом.
  useEffect(() => {
    if (stage !== "prep" && stage !== "recording") return;
    if (!t0.current) t0.current = Date.now();
    const id = setInterval(() => {
      const s = (Date.now() - t0.current) / 1000;
      setElapsed(s);
      if (stage === "prep" && s >= PREP_SEC && !prepDone.current && !started.current) {
        prepDone.current = true;
        clearInterval(id);
        talk("All right? Remember you have one to two minutes for this. Please start speaking now.").then(startRec);
      }
      if (stage === "recording" && !typed && s >= limits.max) {
        clearInterval(id);
        stopRec();
      }
    }, 250);
    return () => clearInterval(id);
  }, [stage, typed, limits.max, talk, startRec, stopRec]);

  // Свернул приложение во время записи — ответ заканчивается тем, что уже записано.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active" && stage === "recording" && !typed) stopRec(); });
    return () => sub.remove();
  }, [stage, typed, stopRec]);

  const enough = elapsed >= limits.target;
  const recordingNow = stage === "recording" && !typed && rec.recording;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={{ paddingTop: ins.top + 6, paddingHorizontal: 16, gap: 10 }}>
        <View style={styles.head}>
          <Press onPress={onExit} haptic="select" accessibilityLabel="Выйти из мока" style={[styles.round, { backgroundColor: t.fill }]}>
            <Glyph name="close" size={19} color={t.muted} />
          </Press>
          <View style={{ flex: 1 }}>
            <Txt v="eyebrow" numberOfLines={1}>{PART_TITLE[q.part]}</Txt>
            <Txt v="tiny" color="faint">{`Вопрос ${index + 1} из ${steps.length}`}</Txt>
          </View>
          {recordingNow ? (
            <View style={[styles.rec, { backgroundColor: t.badBg }]}>
              <View style={[styles.recDot, { backgroundColor: t.bad }]} />
              <Txt v="small" style={{ color: t.bad, fontVariant: ["tabular-nums"] }}>{fmtSec(elapsed)}</Txt>
            </View>
          ) : null}
        </View>
        <Steps steps={steps} index={index} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, gap: 16, flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(420)} style={styles.askRow}>
          <Examiner speaking={speaking} size={52} />
          <View style={[styles.bubble, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Txt v="tiny" color="faint">{speaking ? "Экзаменатор говорит…" : "Экзаменатор"}</Txt>
            <Txt noTranslate style={styles.qText}>{q.text}</Txt>
          </View>
        </Animated.View>

        {q.bullets ? (
          <Animated.View entering={FadeInDown.delay(120).duration(420)} style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Txt v="title" noTranslate>You should say:</Txt>
            {q.bullets.map((b) => (
              <View key={b} style={styles.bullet}>
                <View style={[styles.dot, { backgroundColor: t.acc }]} />
                <Txt noTranslate style={{ flex: 1 }}>{b}</Txt>
              </View>
            ))}
          </Animated.View>
        ) : null}

        {voiceOn && stage !== "recording" ? (
          <Press onPress={() => talk(q.text)} haptic="select" style={styles.again} accessibilityRole="button">
            <SGlyph name="replay" size={16} color={t.accent} />
            <Txt v="small" color="accent">Повторить вопрос вслух</Txt>
          </Press>
        ) : null}

        {stage === "prep" ? (
          <Animated.View entering={FadeIn.duration(300)} style={{ gap: 14, alignItems: "center" }}>
            <Countdown left={Math.max(0, Math.ceil(PREP_SEC - elapsed))} total={PREP_SEC} />
            <Txt v="small" color="muted" style={{ textAlign: "center" }}>Минута на подготовку — запиши ключевые слова по каждому пункту.</Txt>
            <View style={[styles.notes, { backgroundColor: t.surface, borderColor: t.line }]}>
              <SGlyph name="notes" size={18} color={t.faint} />
              <TextInput
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder={tr("Заметки (видны только тебе)")}
                placeholderTextColor={t.faint}
                autoCorrect={false}
                style={[styles.notesInput, { color: t.ink }]}
                accessibilityLabel={tr("Заметки к карточке")}
              />
            </View>
          </Animated.View>
        ) : null}

        {stage === "asking" && !typed ? (
          <Txt v="small" color="faint" style={{ textAlign: "center" }}>{voiceOn ? "Слушай вопрос — запись начнётся сама." : "Готовим запись…"}</Txt>
        ) : null}

        {recordingNow ? (
          <Animated.View entering={FadeInUp.duration(320)} style={{ gap: 12, alignItems: "center", marginTop: 4 }}>
            {q.part === 2 && notes.trim() ? (
              <View style={[styles.noteShow, { backgroundColor: t.fill }]}>
                <Txt v="small" noTranslate>{notes}</Txt>
              </View>
            ) : null}
            <Wave levels={rec.levels} color={t.bad} />
            <Txt style={{ fontFamily: FONT.heavy, fontSize: 22, color: t.ink, fontVariant: ["tabular-nums"] }}>{`${fmtSec(elapsed)} из ${fmtSec(limits.max)}`}</Txt>
            <Txt v="small" color={enough ? "accent" : "muted"} style={{ textAlign: "center" }}>
              {enough ? "Хороший объём — можно заканчивать." : q.part === 2 ? "Говори 1–2 минуты по всем пунктам карточки." : "Отвечай развёрнуто: мысль, причина, пример."}
            </Txt>
          </Animated.View>
        ) : null}

        {typed && (stage === "asking" || stage === "recording") ? (
          <Animated.View entering={FadeIn.duration(260)} style={{ gap: 10 }}>
            {micError ? <Txt v="small" style={{ color: t.warn }}>Не удалось включить микрофон — ответь на этот вопрос текстом.</Txt> : null}
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              autoFocus={!micError}
              placeholder={tr("Ответ по-английски")}
              placeholderTextColor={t.faint}
              autoCorrect={false}
              maxLength={4000}
              textAlignVertical="top"
              style={[styles.typed, { color: t.ink, backgroundColor: t.surface, borderColor: t.line }]}
              accessibilityLabel={tr("Ответ текстом")}
            />
          </Animated.View>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 18, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 6, alignItems: "center", gap: 8 }}>
        {stage === "prep" ? (
          <View style={{ alignSelf: "stretch" }}>
            <Button title={typed ? "Писать ответ" : "Начать говорить"} onPress={() => { hush(); setSpeaking(false); void startRec(); }} icon={<SGlyph name={typed ? "keyboard" : "mic"} size={19} color={t.onCta} />} />
          </View>
        ) : typed && (stage === "asking" || stage === "recording") ? (
          <View style={{ alignSelf: "stretch" }}>
            <Button title="Дальше" disabled={!text.trim()} onPress={() => onTyped(text.trim())} icon={<Glyph name="arrow" size={18} color={t.onCta} />} />
          </View>
        ) : recordingNow ? (
          <>
            <MicButton on onPress={stopRec} label="Закончить ответ" />
            <Txt v="small" color="muted">Закончить ответ</Txt>
          </>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Полоска вопросов, разделённая на части. */
function Steps({ steps, index }: { steps: SpeakingQuestion[]; index: number }) {
  const { t } = useTheme();
  return (
    <View style={styles.steps}>
      {steps.map((s, i) => (
        <View key={s.id} style={[styles.step, { flex: s.part === 2 ? 3 : 1, backgroundColor: i < index ? t.blue : i === index ? t.acc : t.line2 }, i > 0 && steps[i - 1].part !== s.part && { marginLeft: 6 }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rec: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, height: 32 },
  recDot: { width: 8, height: 8, borderRadius: 4 },
  steps: { flexDirection: "row", gap: 3 },
  step: { height: 5, borderRadius: 3 },
  askRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  bubble: { flex: 1, borderRadius: 22, borderTopLeftRadius: 6, borderWidth: 1, padding: 14, gap: 4 },
  qText: { fontFamily: FONT.bold, fontSize: 20, lineHeight: 27 },
  card: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 8 },
  bullet: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 8 },
  again: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 2 },
  notes: { alignSelf: "stretch", flexDirection: "row", gap: 10, borderRadius: 18, borderWidth: 1, padding: 12, alignItems: "flex-start" },
  notesInput: { flex: 1, minHeight: 90, fontFamily: FONT.regular, fontSize: 15, lineHeight: 21, textAlignVertical: "top", padding: 0 },
  noteShow: { alignSelf: "stretch", borderRadius: 14, padding: 12 },
  typed: { minHeight: 150, borderRadius: 18, borderWidth: 1, padding: 14, fontFamily: FONT.regular, fontSize: 16, lineHeight: 23 },
});
