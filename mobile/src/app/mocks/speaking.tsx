import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Haptics from "expo-haptics";
import { setAudioModeAsync } from "expo-audio";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { buildSpeakingTest, pickReadAloud, type ReadAloud, type SpeakingQuestion, type SpeakingTest } from "@/lib/mocks/bank/ieltsSpeaking";
import type { SpeakingAnswer, SpeakingResult } from "@/lib/speaking";
import { compareSpeaking, speakingAttemptFrom, type SpeakingAttempt } from "@/lib/speakingHistory";
import { FULL_TITLE } from "@/lib/mocks/fullMock";
import { recordFullStep, useFullMocks } from "~/features/mocks/full";
import { refreshCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Sky } from "~/ui/Sky";
import { Glyph } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { Busy } from "~/features/mocks/screens";
import { Dialog } from "~/features/mocks/Sheet";
import { RoundButton } from "~/features/mocks/ui";
import { MAX_PART2_BYTES, discard, hush, micAllowed, sweepRecordings, useRecorder, type Take } from "~/features/speaking/audio";
import { SpeakingError, evaluate, flushSpeaking, pendingSpeaking, saveSpeaking, seenSpeaking, speakingHistory, transcribe } from "~/features/speaking/api";
import { SpeakingIntro } from "~/features/speaking/Intro";
import { SpeakingProgress } from "~/features/speaking/Progress";
import { QuestionStep } from "~/features/speaking/Question";
import { ReadStep } from "~/features/speaking/ReadAloud";
import { SpeakingResultView } from "~/features/speaking/Result";
import { ReviewStep, type Ans, type ReadAns } from "~/features/speaking/Review";

// Мок IELTS Speaking голосом — как у сайта (app/(app)/mocks/speaking/page.tsx): экзаменатор читает вопросы
// (синтез речи телефона), ответ записывается в WAV 16 кГц и сразу уходит на распознавание; запись удаляется,
// а ответ Part 2 — после оценки произношения. Без микрофона — ответы текстом. В историю — только баллы.
// ?full=<id> — последняя секция полного IELTS: итог Speaking уходит в полный мок (lib/mocks/fullMock.ts).

type Phase = "intro" | "run" | "read" | "review" | "result";

export default function SpeakingScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me } = useData();
  const rec = useRecorder();
  const params = useLocalSearchParams<{ full?: string }>();
  const fullId = typeof params.full === "string" && /^[0-9a-f-]{36}$/i.test(params.full) ? params.full : null;
  const fullMock = useFullMocks().find((f) => f.id === fullId) ?? null;
  const [phase, setPhase] = useState<Phase>("intro");
  const [test, setTest] = useState<SpeakingTest | null>(null);
  const [step, setStep] = useState(0);
  const [typedMode, setTypedMode] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Ans>>({});
  const [reading, setReading] = useState<ReadAloud | null>(null);
  const [readAns, setReadAns] = useState<ReadAns | null>(null);
  const [result, setResult] = useState<{ r: SpeakingResult; compare: ReturnType<typeof compareSpeaking>; limited: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [pending, setPending] = useState<SpeakingAttempt[]>([]);
  // Запись Part 2 — только в кеше телефона до оценки произношения, потом удаляется.
  const part2 = useRef<Take | null>(null);
  const alive = useRef(true);

  const steps: SpeakingQuestion[] = useMemo(() => (test ? [...test.part1, test.part2, ...test.part3] : []), [test]);
  const history = speakingHistory(me, pending);

  // Неотправленные попытки — в аккаунт при открытии экрана.
  useEffect(() => {
    let off = false;
    pendingSpeaking().then((p) => !off && setPending(p));
    flushSpeaking().then(() => pendingSpeaking()).then((p) => !off && setPending(p));
    return () => { off = true; };
  }, []);

  // Экран не гаснет, пока идёт мок (подготовка Part 2 — минута, ответ — до двух).
  useEffect(() => {
    if (phase !== "run" && phase !== "read") return;
    activateKeepAwakeAsync("speaking").catch(() => {});
    return () => { deactivateKeepAwake("speaking").catch(() => {}); };
  }, [phase]);

  // Остатки записей (если приложение закрыли посреди мока) — удаляем сразу. Ушли с экрана — тишина и тоже удаляем.
  useEffect(() => {
    alive.current = true;
    sweepRecordings();
    return () => {
      alive.current = false;
      hush();
      discard(part2.current?.uri);
      part2.current = null;
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      setTimeout(sweepRecordings, 1500);
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase === "run" || phase === "read" || phase === "review") { setAsk(true); return true; }
      return false;
    });
    return () => sub.remove();
  }, [phase]);

  async function start(typed: boolean) {
    setMicError(null);
    if (!typed && !(await micAllowed())) {
      setMicError("Нет доступа к микрофону. Разреши его в настройках телефона или проходи с ответами текстом.");
      return;
    }
    discard(part2.current?.uri);
    part2.current = null;
    setTypedMode(typed);
    setTest(buildSpeakingTest(Math.random, seenSpeaking(me)));
    setReading(typed ? null : pickReadAloud(Math.random));
    setReadAns(null);
    setAnswers({});
    setResult(null);
    setEvalError(null);
    setStep(0);
    setPhase("run");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }

  const upload = useCallback(async (q: SpeakingQuestion, take: Take | null) => {
    const blank = { transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false };
    if (!take) {
      setAnswers((a) => ({ ...a, [q.id]: { status: "error", ...blank } }));
      return;
    }
    setAnswers((a) => ({ ...a, [q.id]: { status: "processing", ...blank } }));
    try {
      const tr = await transcribe(q.id, take);
      setAnswers((a) => ({ ...a, [q.id]: { status: "done", transcript: tr.text, durationSec: tr.durationSec ?? take.durationSec, confidence: tr.confidence, longPauses: tr.longPauses, typed: false } }));
    } catch {
      setAnswers((a) => ({ ...a, [q.id]: { status: "error", ...blank } }));
    } finally {
      // Ответ Part 2 ждёт оценки произношения (если влезает в лимит сервера), остальные записи — сразу удаляются.
      if (q.part === 2 && take.size <= MAX_PART2_BYTES && alive.current) {
        discard(part2.current?.uri);
        part2.current = take;
      } else discard(take.uri);
    }
  }, []);

  function next() {
    if (step + 1 < steps.length) setStep(step + 1);
    else setPhase(typedMode || !reading ? "review" : "read");
  }

  async function uploadReading(take: Take | null) {
    if (!reading) return;
    setPhase("review");
    if (!take) { setReadAns({ status: "error", transcript: "", flagged: [] }); return; }
    setReadAns({ status: "processing", transcript: "", flagged: [] });
    try {
      const tr = await transcribe(reading.id, take);
      setReadAns({ status: "done", transcript: tr.text, flagged: tr.flagged });
    } catch {
      setReadAns({ status: "error", transcript: "", flagged: [] });
    } finally {
      discard(take.uri);
    }
  }

  async function runEvaluate() {
    if (!test || busy) return;
    setBusy(true);
    setEvalError(null);
    const list: SpeakingAnswer[] = steps.map((q) => {
      const a = answers[q.id];
      return { qid: q.id, part: q.part, transcript: a?.transcript ?? "", durationSec: a?.durationSec ?? 0, typed: a?.typed ?? typedMode, confidence: a?.confidence ?? null, longPauses: a?.longPauses ?? null };
    });
    try {
      const read = reading && readAns?.status === "done" ? { qid: reading.id, transcript: readAns.transcript, flagged: readAns.flagged } : null;
      const ev = await evaluate(list, read, typedMode ? null : part2.current);
      const attempt = speakingAttemptFrom(ev.result, test.part2.topic, ev.attemptId);
      const compare = compareSpeaking(history, attempt.overall);
      setResult({ r: ev.result, compare, limited: ev.limited });
      setPhase("result");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      discard(part2.current?.uri);
      part2.current = null;
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      // В историю — только баллы; монеты за мок начисляет сервер при оценке.
      if (fullId) void recordFullStep(fullId, "speaking", { status: "done", attemptId: attempt.id, band: attempt.overall });
      setPending((p) => [...p, attempt]);
      saveSpeaking(attempt, steps.map((q) => q.id)).finally(() => {
        refreshCoins();
        pendingSpeaking().then(setPending);
      });
    } catch (e) {
      setEvalError(e instanceof SpeakingError ? e.message : "Не удалось получить оценку. Нажми ещё раз — ответы сохранены.");
    } finally {
      setBusy(false);
    }
  }

  const exit = async () => {
    setAsk(false);
    hush();
    await rec.cancel();
    discard(part2.current?.uri);
    part2.current = null;
    setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    nav.hub();
  };

  const q = steps[step];

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {phase === "intro" ? (
        <SpeakingIntro
          voiceOn={voiceOn} setVoiceOn={setVoiceOn} micError={micError} busy={false} history={history} onStart={start} onBack={nav.hub}
          note={fullMock ? `${FULL_TITLE[fullMock.kind]}: последняя секция. После оценки — Overall по четырём секциям.` : null}
        />
      ) : phase === "run" && q ? (
        <QuestionStep
          key={q.id}
          q={q}
          steps={steps}
          index={step}
          typedMode={typedMode}
          voiceOn={voiceOn}
          rec={rec}
          onRecorded={(take) => { upload(q, take); next(); }}
          onTyped={(text) => { setAnswers((a) => ({ ...a, [q.id]: { status: "done", transcript: text, durationSec: 0, confidence: null, longPauses: null, typed: true } })); next(); }}
          onExit={() => setAsk(true)}
        />
      ) : phase === "read" && reading ? (
        <ReadStep r={reading} rec={rec} onDone={uploadReading} onSkip={() => { setReadAns({ status: "skipped", transcript: "", flagged: [] }); setPhase("review"); }} onExit={() => setAsk(true)} />
      ) : phase === "review" ? (
        <ReviewStep
          steps={steps}
          answers={answers}
          read={readAns}
          busy={busy}
          error={evalError}
          onFix={(qid, text) => setAnswers((all) => ({ ...all, [qid]: { status: "done", transcript: text, durationSec: 0, confidence: null, longPauses: null, typed: true } }))}
          onEvaluate={runEvaluate}
          onExit={() => setAsk(true)}
        />
      ) : phase === "result" && result && test ? (
        <View style={{ flex: 1 }}>
          <Sky />
          <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <RoundButton glyph="close" label="Закрыть" onPress={nav.hub} />
              <RoundButton glyph="history" label="История попыток" onPress={() => nav.history()} />
            </View>
            <SpeakingResultView
              r={result.r}
              topic={test.part2.topic}
              compare={result.compare}
              limited={result.limited}
              fresh
              steps={steps}
              transcripts={Object.fromEntries(steps.map((x) => [x.id, answers[x.id]?.transcript ?? ""]))}
            />
            <View style={{ gap: 10 }}>
              {fullId ? (
                <Button title="Итог полного IELTS" onPress={() => nav.backToFull(fullId)} icon={<Glyph name="layers" size={18} color={t.onCta} />} />
              ) : (
                <Button title="Пройти ещё раз" onPress={() => { setResult(null); setPhase("intro"); }} icon={<Glyph name="retry" size={18} color={t.onCta} />} />
              )}
              <Button title="К мокам" kind="ghost" onPress={nav.hub} />
            </View>
            <SpeakingProgress list={history} />
          </ScrollView>
        </View>
      ) : null}

      {busy ? <Busy text="ИИ слушает и оценивает…" /> : null}
      <Dialog
        open={ask}
        onClose={() => setAsk(false)}
        title="Выйти из Speaking?"
        text="Ответы этой попытки не сохранятся, а запись сразу удалится с телефона."
        icon="pause"
        tone="warn"
        actions={[
          { label: "Продолжить мок", kind: "primary", onPress: () => setAsk(false) },
          { label: "Выйти", kind: "danger", onPress: exit },
        ]}
      />
    </View>
  );
}
