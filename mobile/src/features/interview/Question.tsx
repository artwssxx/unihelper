import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ANSWER_SEC, type InterviewItem, type InterviewLang } from "@/lib/interview";
import { TOPIC_LABEL } from "@/lib/interviewBank";
import { tr, useLang } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import type { Take, useRecorder } from "~/features/speaking/audio";
import { SGlyph } from "~/features/speaking/glyphs";
import { Examiner, MicButton, Wave, fmtSec } from "~/features/speaking/kit";
import { hushInterview, sayIn } from "./voice";

// Один вопрос интервью — как у сайта: интервьюер читает вопрос вслух, потом сразу запись с таймером (до 2 минут,
// предел жёсткий) или ответ текстом (время — только подсказка). Запись — тот же WAV 16 кГц, что у Speaking.

type Rec = ReturnType<typeof useRecorder>;
const TYPED_HINT: Record<InterviewLang, string> = { en: "Ответ по-английски", ru: "Ответ по-русски", uz: "Ответ по-узбекски" };

export function QuestionStep({ q, num, total, lang, typedMode, voiceOn, rec, onRecorded, onTyped, onExit }: {
  q: InterviewItem; num: number; total: number; lang: InterviewLang; typedMode: boolean; voiceOn: boolean; rec: Rec;
  onRecorded: (take: Take | null) => void; onTyped: (text: string, sec: number) => void; onExit: () => void;
}) {
  const { t } = useTheme();
  const ui = useLang();
  const ins = useSafeAreaInsets();
  const [stage, setStage] = useState<"asking" | "answering">("asking");
  const [speaking, setSpeaking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [text, setText] = useState("");
  const [micError, setMicError] = useState(false);
  const [typedHere, setTypedHere] = useState(typedMode);
  const t0 = useRef(0);
  const started = useRef(false);
  const stopping = useRef(false);
  const alive = useRef(true);
  const typed = typedMode || typedHere;

  useEffect(() => () => { alive.current = false; hushInterview(); }, []);

  const talk = useCallback(async (s: string) => {
    if (!voiceOn) return;
    setSpeaking(true);
    await sayIn(s, lang, true);
    if (alive.current) setSpeaking(false);
  }, [voiceOn, lang]);

  const startAnswer = useCallback(async () => {
    if (!alive.current || started.current) return;
    started.current = true;
    t0.current = Date.now();
    setElapsed(0);
    if (typed) { setStage("answering"); return; }
    try {
      await rec.start();
      if (!alive.current) { await rec.cancel(); return; }
      t0.current = Date.now();
      setStage("answering");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      setMicError(true);
      setTypedHere(true);
      setStage("answering");
    }
  }, [typed, rec]);

  const stopRec = useCallback(async () => {
    if (stopping.current || !rec.recording) return;
    stopping.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const take = await rec.stop();
    onRecorded(take);
  }, [rec, onRecorded]);

  // Интервьюер задаёт вопрос, потом сразу ответ.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- голос интервьюера — внешний процесс, состояние «говорит» ставится по нему
    talk(q.text).then(() => startAnswer());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- один раз на вопрос
  }, []);

  // Таймер ответа: голосом — жёсткий предел, текстом — только подсказка.
  useEffect(() => {
    if (stage !== "answering") return;
    const id = setInterval(() => {
      const s = (Date.now() - t0.current) / 1000;
      setElapsed(s);
      if (!typed && s >= ANSWER_SEC.max) {
        clearInterval(id);
        stopRec();
      }
    }, 250);
    return () => clearInterval(id);
  }, [stage, typed, stopRec]);

  // Свернул приложение во время записи — ответ заканчивается тем, что уже записано.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active" && stage === "answering" && !typed) stopRec(); });
    return () => sub.remove();
  }, [stage, typed, stopRec]);

  const enough = elapsed >= ANSWER_SEC.target;
  const over = typed && elapsed > ANSWER_SEC.max;
  const recordingNow = stage === "answering" && !typed && rec.recording;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={{ paddingTop: ins.top + 6, paddingHorizontal: 16, gap: 10 }}>
        <View style={styles.head}>
          <Press onPress={onExit} haptic="select" accessibilityLabel="Выйти из интервью" style={[styles.round, { backgroundColor: t.fill }]}>
            <Glyph name="close" size={19} color={t.muted} />
          </Press>
          <View style={{ flex: 1 }}>
            <Txt v="eyebrow" numberOfLines={1}>{q.followUp ? "Уточняющий вопрос" : TOPIC_LABEL[q.topic]}</Txt>
            <Txt v="tiny" color="faint">{`Вопрос ${num} из ${total}`}</Txt>
          </View>
          {recordingNow ? (
            <View style={[styles.rec, { backgroundColor: t.badBg }]}>
              <View style={[styles.recDot, { backgroundColor: t.bad }]} />
              <Txt v="small" style={{ color: t.bad, fontVariant: ["tabular-nums"] }}>{fmtSec(elapsed)}</Txt>
            </View>
          ) : null}
        </View>
        <View style={[styles.track, { backgroundColor: t.line2 }]}><View style={[styles.fill, { width: `${(num / total) * 100}%`, backgroundColor: t.blue }]} /></View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, gap: 16, flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(420)} style={styles.askRow}>
          <Examiner speaking={speaking} size={52} />
          <View style={[styles.bubble, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Txt v="tiny" color="faint">{speaking ? "Интервьюер говорит…" : "Интервьюер"}</Txt>
            <Txt noTranslate style={styles.qText}>{q.text}</Txt>
          </View>
        </Animated.View>

        {voiceOn ? (
          <Press onPress={() => talk(q.text)} haptic="select" style={styles.again} accessibilityRole="button">
            <SGlyph name="replay" size={16} color={t.accent} />
            <Txt v="small" color="accent">Повторить вопрос вслух</Txt>
          </Press>
        ) : null}

        {stage === "asking" ? <Txt v="small" color="faint" style={{ textAlign: "center" }}>{voiceOn ? "Интервьюер задаёт вопрос — запись начнётся сама." : "Готовим запись…"}</Txt> : null}

        {recordingNow ? (
          <Animated.View entering={FadeInUp.duration(320)} style={{ gap: 12, alignItems: "center", marginTop: 4 }}>
            <Wave levels={rec.levels} color={t.bad} />
            <Txt style={{ fontFamily: FONT.heavy, fontSize: 22, color: t.ink, fontVariant: ["tabular-nums"] }}>{`${fmtSec(elapsed)} из ${fmtSec(ANSWER_SEC.max)}`}</Txt>
            <Txt v="small" color={enough ? "accent" : "muted"} style={{ textAlign: "center" }}>{enough ? "Хороший объём — можно заканчивать." : "Прямой ответ, пример из жизни, вывод."}</Txt>
          </Animated.View>
        ) : null}

        {typed && stage === "answering" ? (
          <Animated.View entering={FadeIn.duration(260)} style={{ gap: 10 }}>
            {micError ? <Txt v="small" style={{ color: t.warn }}>Не удалось включить микрофон — ответь на этот вопрос текстом.</Txt> : null}
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              autoFocus={!micError}
              placeholder={tr(TYPED_HINT[lang], ui)}
              placeholderTextColor={t.faint}
              autoCorrect={false}
              maxLength={5000}
              textAlignVertical="top"
              style={[styles.typed, { color: t.ink, backgroundColor: t.surface, borderColor: t.line }]}
              accessibilityLabel={tr("Ответ текстом", ui)}
            />
            <Txt v="small" style={{ color: over ? t.warn : t.faint, fontVariant: ["tabular-nums"] }}>
              {over ? `Время ${fmtSec(elapsed)} — на интервью столько не говорят, сокращай` : `Время ${fmtSec(elapsed)} · лучше уложиться в ${fmtSec(ANSWER_SEC.max)}`}
            </Txt>
          </Animated.View>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 18, paddingBottom: Math.max(ins.bottom, 12) + 8, paddingTop: 6, alignItems: "center", gap: 8 }}>
        {typed && stage === "answering" ? (
          <View style={{ alignSelf: "stretch" }}>
            <Button title="Дальше" disabled={!text.trim()} onPress={() => onTyped(text.trim(), Math.round(elapsed))} icon={<Glyph name="arrow" size={18} color={t.onCta} />} />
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

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rec: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, height: 32 },
  recDot: { width: 8, height: 8, borderRadius: 4 },
  track: { height: 5, borderRadius: 3, overflow: "hidden" },
  fill: { height: 5, borderRadius: 3 },
  askRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  bubble: { flex: 1, borderRadius: 22, borderTopLeftRadius: 6, borderWidth: 1, padding: 14, gap: 4 },
  qText: { fontFamily: FONT.bold, fontSize: 20, lineHeight: 27 },
  again: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 2 },
  typed: { minHeight: 160, borderRadius: 18, borderWidth: 1, padding: 14, fontFamily: FONT.regular, fontSize: 16, lineHeight: 23 },
});
