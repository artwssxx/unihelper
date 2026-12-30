import { setAudioModeAsync } from "expo-audio";
import * as Haptics from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  MAX_FOLLOWUPS, buildInterview, interviewTarget, suggestKind,
  type InterviewItem, type InterviewKind, type InterviewLang, type InterviewResult, type InterviewVars,
} from "@/lib/interview";
import { KIND_LABEL, KIND_LANGS } from "@/lib/interviewBank";
import { compareInterview, interviewAttemptFrom, type InterviewAttempt } from "@/lib/interviewHistory";
import type { Program } from "@/lib/types";
import { track } from "~/lib/analytics";
import { useData, type UserData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { Busy } from "~/features/mocks/screens";
import { Dialog } from "~/features/mocks/Sheet";
import { RoundButton, goBack } from "~/features/mocks/ui";
import { discard, micAllowed, sweepRecordings, useRecorder, type Take } from "~/features/speaking/audio";
import { Examiner } from "~/features/speaking/kit";
import {
  InterviewError, evaluateInterview, flushInterview, followUpFor, interviewHistory, pendingInterview, saveInterview, seenOf, transcribeAnswer,
  type Ans,
} from "~/features/interview/api";
import { InterviewIntro } from "~/features/interview/Intro";
import { QuestionStep } from "~/features/interview/Question";
import { InterviewProgress, InterviewResultView } from "~/features/interview/Result";
import { InterviewReview } from "~/features/interview/Review";
import { hasVoice, hushInterview } from "~/features/interview/voice";

// Симулятор интервью — как /interview у сайта: интервьюер (голос телефона) задаёт 7 вопросов по типу интервью и
// профилю (сначала невиданные), ответ записывается и уходит на распознавание (общий путь с IELTS Speaking, аудио
// не хранится), после ответа может прозвучать один уточняющий вопрос (не больше 3 за интервью). Без микрофона —
// ответы текстом. В конце — оценка по 5 критериям; в историю (store.interview) — только баллы.

type Phase = "intro" | "run" | "review" | "result";

export default function InterviewScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me, content } = useData();
  const rec = useRecorder();
  const data = me?.data as (UserData & { customUnis?: Program[] }) | undefined;
  const pool = [...(content?.programs ?? []), ...(Array.isArray(data?.customUnis) ? data.customUnis : [])];
  const mine = (data?.myPrograms ?? []).map((id) => pool.find((p) => p.id === id)).filter((p): p is Program => Boolean(p));
  const suggested = suggestKind(mine);
  const [picked, setPicked] = useState<InterviewKind | null>(null);
  const kind = picked ?? suggested;
  const [pickedLang, setLang] = useState<InterviewLang>("ru");
  const lang: InterviewLang = KIND_LANGS[kind].includes(pickedLang) ? pickedLang : KIND_LANGS[kind][0];
  const vars = interviewTarget({ profile: data?.profile, mine, kind, lang });

  const [phase, setPhase] = useState<Phase>("intro");
  const [items, setItems] = useState<InterviewItem[]>([]);
  const [step, setStep] = useState(0);
  const [typedMode, setTypedMode] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceOk, setVoiceOk] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Ans>>({});
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<{ r: InterviewResult; compare: ReturnType<typeof compareInterview>; limited: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [pending, setPending] = useState<InterviewAttempt[]>([]);
  const asked = useRef(0);
  // Параметры текущего интервью (тип, язык, подстановки) — фиксируются на старте.
  const [run, setRun] = useState<{ kind: InterviewKind; lang: InterviewLang; vars: InterviewVars }>({ kind, lang, vars });
  const history = interviewHistory(me, pending);

  // Неотправленные попытки — в аккаунт при открытии экрана.
  useEffect(() => {
    let off = false;
    pendingInterview().then((p) => !off && setPending(p));
    flushInterview().then(() => pendingInterview()).then((p) => !off && setPending(p));
    return () => { off = true; };
  }, []);

  // Есть ли в телефоне голос для языка интервью (для русского и узбекского — только свой голос).
  useEffect(() => {
    let off = false;
    hasVoice(lang).then((ok) => { if (!off) setVoiceOk(ok); });
    return () => { off = true; };
  }, [lang]);

  // Экран не гаснет, пока идёт интервью. Остатки записей — удаляем; ушли с экрана — тишина и тоже удаляем.
  useEffect(() => {
    if (phase !== "run") return;
    activateKeepAwakeAsync("interview").catch(() => {});
    return () => { deactivateKeepAwake("interview").catch(() => {}); };
  }, [phase]);
  useEffect(() => {
    sweepRecordings();
    return () => {
      hushInterview();
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      setTimeout(sweepRecordings, 1500);
    };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase === "run" || phase === "review") { setAsk(true); return true; }
      return busy;
    });
    return () => sub.remove();
  }, [phase, busy]);

  async function start(typed: boolean) {
    setMicError(null);
    if (!typed && !(await micAllowed())) {
      setMicError("Нет доступа к микрофону. Разреши его в настройках телефона или отвечай текстом.");
      return;
    }
    setRun({ kind, lang, vars });
    setTypedMode(typed);
    setItems(buildInterview(kind, lang, vars, Math.random, seenOf(me)));
    asked.current = 0;
    setStep(0);
    setAnswers({});
    setResult(null);
    setEvalError(null);
    setPhase("run");
    void track("interview_start", { kind, typed });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }

  /** Следующий вопрос; уточняющий встаёт сразу после текущего. Пока интервьюер «думает», список не меняется. */
  function advance(extra: InterviewItem | null) {
    const next = extra ? [...items.slice(0, step + 1), extra, ...items.slice(step + 1)] : items;
    if (extra) setItems(next);
    if (step + 1 >= next.length) setPhase("review");
    else setStep(step + 1);
  }

  /** Ответ готов: голосом — распознаём; если ещё можно уточнить — ждём текст и спрашиваем интервьюера. */
  async function onAnswer(q: InterviewItem, input: { take: Take | null } | { text: string; sec: number }) {
    const canAsk = !q.followUp && asked.current < MAX_FOLLOWUPS;
    const { kind: k, lang: l, vars: v } = run;
    if ("text" in input) {
      setAnswers((a) => ({ ...a, [q.id]: { status: "done", transcript: input.text, durationSec: input.sec, confidence: null, longPauses: null, typed: true } }));
      if (!canAsk) return advance(null);
      setThinking(true);
      const fu = await followUpFor({ kind: k, lang: l, vars: v, q, answer: input.text, asked: asked.current });
      setThinking(false);
      if (fu) asked.current++;
      return advance(fu ? { id: `${q.id}~f`, topic: q.topic, text: fu, followUp: true } : null);
    }
    const take = input.take;
    setAnswers((a) => ({ ...a, [q.id]: { status: "processing", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false } }));
    const job = (take ? transcribeAnswer(q, take, l) : Promise.resolve<Ans>({ status: "error", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false }))
      .then((ans) => {
        setAnswers((a) => ({ ...a, [q.id]: ans }));
        return ans;
      })
      .finally(() => discard(take?.uri));
    // Уточнять уже нельзя — распознаём в фоне и сразу дальше.
    if (!canAsk) return advance(null);
    setThinking(true);
    const ans = await job;
    const fu = ans.status === "done" ? await followUpFor({ kind: k, lang: l, vars: v, q, answer: ans.transcript, asked: asked.current }) : null;
    setThinking(false);
    if (fu) asked.current++;
    advance(fu ? { id: `${q.id}~f`, topic: q.topic, text: fu, followUp: true } : null);
  }

  async function evaluate() {
    if (busy) return;
    setBusy(true);
    setEvalError(null);
    const { kind: k, lang: l, vars: v } = run;
    try {
      const ev = await evaluateInterview({ kind: k, lang: l, vars: v, items, answers, typedMode });
      const attempt = interviewAttemptFrom(ev.result, k, l, ev.attemptId);
      setResult({ r: ev.result, compare: compareInterview(history, attempt.overall), limited: ev.limited });
      setPhase("result");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      void track("interview_done", { kind: k, score: ev.result.overall, source: ev.result.source, typed: ev.result.metrics.spoken === 0 });
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      // В историю — только баллы (без записей и текста ответов); виденные вопросы — чтобы в следующий раз дать новые.
      setPending((p) => [...p, attempt]);
      saveInterview(attempt, items.filter((x) => !x.followUp).map((x) => x.id)).finally(() => { pendingInterview().then(setPending); });
    } catch (e) {
      setEvalError(e instanceof InterviewError ? e.message : "Не удалось получить оценку. Нажми ещё раз — ответы сохранены.");
    } finally {
      setBusy(false);
    }
  }

  const exit = async () => {
    setAsk(false);
    hushInterview();
    await rec.cancel();
    setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    goBack("/");
  };

  const q = items[step];
  const main = items.filter((x) => !x.followUp).length;
  const target = [vars.major, vars.country, vars.uni ?? vars.scholarship].filter((x): x is string => Boolean(x));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {phase === "intro" ? (
        <InterviewIntro
          kind={kind} suggested={suggested} hasList={mine.length > 0} onKind={setPicked}
          lang={lang} onLang={setLang} target={target}
          voiceOn={voiceOn} voiceOk={voiceOk} setVoiceOn={setVoiceOn}
          micError={micError} history={history}
          onStart={start} onBack={() => goBack("/")} onList={() => router.push("/programs")}
        />
      ) : phase === "run" && thinking ? (
        <View style={{ flex: 1 }}>
          <Sky />
          <View style={[styles.center, { paddingTop: ins.top }]}>
            <Examiner speaking size={72} />
            <Animated.View entering={FadeIn.duration(300)}><Txt v="h3" style={{ textAlign: "center" }}>Интервьюер слушает ответ…</Txt></Animated.View>
          </View>
        </View>
      ) : phase === "run" && q ? (
        <QuestionStep
          key={q.id}
          q={q}
          num={items.slice(0, step + 1).filter((x) => !x.followUp).length}
          total={main}
          lang={run.lang}
          typedMode={typedMode}
          voiceOn={voiceOn && voiceOk}
          rec={rec}
          onRecorded={(take) => { void onAnswer(q, { take }); }}
          onTyped={(text, sec) => { void onAnswer(q, { text, sec }); }}
          onExit={() => setAsk(true)}
        />
      ) : phase === "review" ? (
        <InterviewReview
          items={items}
          answers={answers}
          busy={busy}
          error={evalError}
          onFix={(qid, text) => setAnswers((all) => ({ ...all, [qid]: { ...(all[qid] ?? { durationSec: 0, confidence: null, longPauses: null }), status: "done", transcript: text, typed: true } }))}
          onEvaluate={evaluate}
          onExit={() => setAsk(true)}
        />
      ) : phase === "result" && result ? (
        <View style={{ flex: 1 }}>
          <Sky />
          <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
            <RoundButton glyph="close" label="Закрыть" onPress={() => goBack("/")} />
            <InterviewResultView
              r={result.r}
              items={items}
              answers={Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, a.transcript]))}
              compare={result.compare}
              kindLabel={KIND_LABEL[run.kind]}
              fresh
              limited={result.limited}
            />
            <View style={{ gap: 10 }}>
              <Button title="Пройти ещё раз" onPress={() => { setResult(null); setPhase("intro"); }} icon={<Glyph name="retry" size={18} color={t.onCta} />} />
              <Button title="Мой список вузов" kind="ghost" onPress={() => router.push("/programs")} />
            </View>
            <InterviewProgress list={history} />
          </ScrollView>
        </View>
      ) : null}

      {busy ? <Busy text="ИИ слушает и оценивает…" /> : null}
      <Dialog
        open={ask}
        onClose={() => setAsk(false)}
        title="Выйти из интервью?"
        text="Ответы этой попытки не сохранятся, а запись сразу удалится с телефона."
        icon="pause"
        tone="warn"
        actions={[
          { label: "Продолжить интервью", kind: "primary", onPress: () => setAsk(false) },
          { label: "Выйти", kind: "danger", onPress: exit },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18, paddingHorizontal: 28 },
});
