import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isPartial, scopeLabel, type MockScope } from "@/lib/mocks/scope";
import { countWords } from "@/lib/writingRules";
import { refreshCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Sky } from "~/ui/Sky";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { historyOf, profileIdOf, scopeFromParams, scopeId, scoreText, seenOf, shortDate } from "~/features/mocks/catalog";
import { Glyph } from "~/features/mocks/glyphs";
import { nav } from "~/features/mocks/nav";
import { Busy, Closed, Loading, Toast } from "~/features/mocks/screens";
import { Dialog } from "~/features/mocks/Sheet";
import { RoundButton } from "~/features/mocks/ui";
import {
  MAX_CHARS, WritingError, evaluateWriting, goWriting, historyFields, loadWriting, loadWritingActive, recordHistory, saveWriting, saveWritingActive, startWriting, writingParams,
} from "~/features/writing/api";
import { FULL_TITLE } from "@/lib/mocks/fullMock";
import { recordFullStep, useFullMocks } from "~/features/mocks/full";
import { EssayBox, PauseCover, PromptCard, TaskTabs, TopBar, WordMeter } from "~/features/writing/Editor";
import { WritingIntro } from "~/features/writing/Intro";
import { useWritingAi } from "~/features/writing/Offer";
import { WritingResultView } from "~/features/writing/Result";
import type { StoredWriting, TaskKey, WritingActive } from "~/features/writing/types";

// IELTS Writing в приложении — лёгкий режим, как у сайта (components/mock/MockRunner.tsx + WritingView.tsx):
// /api/mocks/start → задания → тексты на телефоне (сохраняются сразу) → /api/mocks/writing → результат.
// Free — тренировка без ИИ с разбором по правилам; оценку ИИ можно открыть за UniCoins и проверить эту же работу.
// ?id=<attemptId> — результат прошлой попытки (с этого телефона). ?full=<id> — секция полного IELTS: после сдачи —
// назад к полному моку (там итог и «Разбор»).

type Phase = "loading" | "intro" | "starting" | "running" | "submitting" | "result" | "closed" | "missing";

const only = (scope: MockScope): TaskKey[] => (scope.kind === "task" ? [scope.n === 1 ? "task1" : "task2"] : ["task1", "task2"]);

export default function WritingScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { me } = useData();
  const params = useLocalSearchParams<{ part?: string; n?: string; id?: string; fresh?: string; full?: string }>();
  const scope = scopeFromParams("ielts", "writing", params);
  const sid = scopeId(scope);
  const fullId = typeof params.full === "string" && /^[0-9a-f-]{36}$/i.test(params.full) && scope.kind === "full" ? params.full : null;
  const fullMock = useFullMocks().find((f) => f.id === fullId) ?? null;
  const ai = useWritingAi(me?.plan);
  useEffect(() => { void refreshCoins(); }, []);

  const [phase, setPhase] = useState<Phase>("loading");
  const [a, setA] = useState<WritingActive | null>(null);
  const [other, setOther] = useState(false);
  const [paused, setPaused] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [appActive, setAppActive] = useState(true);
  const [rem, setRem] = useState(0);
  const [promptOpen, setPromptOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [ask, setAsk] = useState<"finish" | "exit" | null>(null);
  const [stored, setStored] = useState<StoredWriting | null>(null);
  const [fresh, setFresh] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const latest = useRef<WritingActive | null>(null);
  const remRef = useRef(0);
  const expired = useRef(false);

  // Результат по id или незаконченная попытка этого же задания.
  useEffect(() => {
    let off = false;
    if (params.id) {
      loadWriting(params.id).then((s) => {
        if (off) return;
        setStored(s);
        setFresh(params.fresh === "1");
        setPhase(s ? "result" : "missing");
      });
      return () => { off = true; };
    }
    loadWritingActive().then((act) => {
      if (off) return;
      if (act && scopeId(act.scope) === sid && (act.full ?? null) === fullId) {
        setA(act);
        setRem(act.remaining);
        remRef.current = act.remaining;
        setPaused(true);
        setResumed(true);
        setPromptOpen(false);
        setPhase("running");
      } else {
        setOther(Boolean(act));
        setPhase("intro");
      }
    });
    return () => { off = true; };
  }, [params.id, params.fresh, sid, fullId]);

  const phaseRef = useRef<Phase>("loading");
  useEffect(() => { latest.current = a; }, [a]);
  useEffect(() => { remRef.current = rem; }, [rem]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  // Сохраняем только идущую попытку: сданная не должна «воскреснуть» от отложенного сохранения.
  const persist = useCallback(() => {
    const cur = latest.current;
    if (cur && phaseRef.current === "running") saveWritingActive({ ...cur, remaining: remRef.current });
  }, []);
  // Текст — на телефон через полсекунды после правки; таймер — раз в 10 секунд.
  useEffect(() => {
    if (!a || phase !== "running") return;
    const id = setTimeout(persist, 500);
    return () => clearTimeout(id);
  }, [a, phase, persist]);
  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(persist, 10_000);
    return () => clearInterval(id);
  }, [phase, persist]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      setAppActive(s === "active");
      if (s !== "active") persist();
    });
    return () => sub.remove();
  }, [persist]);

  // Мягкий таймер: идёт, пока мок открыт и не на паузе.
  const running = phase === "running" && !paused && appActive;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setRem((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);

  // Пока пишешь — задание сворачивается, чтобы поле было больше.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => setPromptOpen(false));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase === "running") { setAsk("exit"); return true; }
      return phase === "submitting" || phase === "starting";
    });
    return () => sub.remove();
  }, [phase]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  async function start() {
    setError(null);
    setPhase("starting");
    try {
      const att = await startWriting(scope, seenOf(me), profileIdOf(me), fullId);
      const act: WritingActive = { v: 1, scope, att, essays: { task1: "", task2: "" }, remaining: att.durationSec, tab: only(scope)[0], ...(fullId ? { full: fullId } : {}) };
      await saveWritingActive(act);
      expired.current = false;
      setA(act);
      setRem(att.durationSec);
      remRef.current = att.durationSec;
      setOther(false);
      setPaused(false);
      setResumed(false);
      setPromptOpen(true);
      setPhase("running");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (e) {
      setError(e instanceof WritingError ? e.message : "Не удалось начать. Попробуй ещё раз.");
      setPhase("intro");
    }
  }

  async function submit() {
    const cur = latest.current;
    if (!cur || phase === "submitting") return;
    Keyboard.dismiss();
    setAsk(null);
    setPhase("submitting");
    await saveWritingActive({ ...cur, remaining: remRef.current });
    const keys = only(cur.scope);
    const texts = { task1: keys.includes("task1") ? cur.essays.task1 : "", task2: keys.includes("task2") ? cur.essays.task2 : "" };
    try {
      const result = await evaluateWriting(cur.att.token, texts);
      const s: StoredWriting = { v: 1, result, texts, tasks: cur.att.writing, scope: cur.scope, token: cur.att.token, taskIds: cur.att.taskIds, finishedAt: new Date().toISOString(), ...(cur.full ? { full: cur.full } : {}) };
      await saveWriting(s);
      await saveWritingActive(null);
      // История — в аккаунт (как pushHistory у сайта); нет сети — уйдёт при следующем открытии моков.
      recordHistory(s, s.full).finally(() => refreshCoins());
      // Секция полного IELTS: band (без оценки ИИ — нет) в полный мок и назад к нему.
      if (cur.full) {
        await recordFullStep(cur.full, "writing", { status: "done", attemptId: result.attemptId, band: historyFields(s).band ?? null });
        nav.backToFull(cur.full);
        return;
      }
      setA(null);
      setStored(s);
      setFresh(true);
      setPhase("result");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      if (e instanceof WritingError && e.code === "closed") {
        await saveWritingActive(null);
        setPhase("closed");
        return;
      }
      setPhase("running");
      setToast(e instanceof WritingError ? e.message : "Не удалось отправить работу. Тексты сохранены — попробуй ещё раз.");
    }
  }

  // Время вышло → работа сдаётся сама (как у сайта), один раз.
  useEffect(() => {
    if (running && rem <= 0 && a && !expired.current) {
      expired.current = true;
      submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- сдача по таймеру — внешнее событие
  }, [rem, running]);

  /** Проверить эту же работу ещё раз: после покупки оценки за UniCoins или когда прошёл дневной лимит. */
  async function recheck() {
    if (!stored || rechecking) return;
    setRechecking(true);
    try {
      const result = await evaluateWriting(stored.token, stored.texts);
      const s = { ...stored, result };
      await saveWriting(s);
      setStored(s);
      if (result.ai) {
        setFresh(true);
        recordHistory(s, s.full).finally(() => refreshCoins());
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } else setToast(result.pro ? "Оценка ИИ пока закрыта — попробуй открыть её ещё раз." : result.limit ? "Лимит проверок на сегодня ещё не прошёл." : "ИИ сейчас недоступен. Попробуй позже.");
    } catch (e) {
      setToast(e instanceof WritingError ? e.message : "Не удалось проверить. Попробуй позже.");
    } finally {
      setRechecking(false);
      void refreshCoins();
    }
  }

  const setEssay = (k: TaskKey, v: string) => setA((cur) => (cur ? { ...cur, essays: { ...cur.essays, [k]: v } } : cur));
  const setTab = (k: TaskKey) => setA((cur) => (cur ? { ...cur, tab: k } : cur));
  const leave = () => { persist(); setAsk(null); nav.hub(); };
  const abandon = async () => { setAsk(null); await saveWritingActive(null); nav.hub(); };
  const resume = () => { setPaused(false); setResumed(false); };
  const togglePause = () => {
    if (paused) return resume();
    Keyboard.dismiss();
    persist();
    setPaused(true);
  };

  // ───── Экраны ─────
  if (phase === "loading") return params.id ? <ResultSkeleton /> : <Loading />;
  if (phase === "intro" || phase === "starting") {
    return (
      <WritingIntro
        scope={scope} busy={phase === "starting"} error={error} other={other} ai={{ ...ai, pro: me?.plan === "pro" }}
        note={fullMock ? `${FULL_TITLE[fullMock.kind]}: секция ${fullMock.steps.findIndex((x) => x.section === "writing") + 1} из ${fullMock.steps.length}.${fullMock.speaking ? " Дальше — Speaking." : " Это последняя секция."}${fullMock.mode === "hard" ? " В приложении Writing проходится в лёгком режиме." : ""}` : null}
        onStart={start} onClose={nav.hub} onUnlocked={() => void refreshCoins()}
      />
    );
  }
  if (phase === "closed") return <Closed onNew={() => { setA(null); setPhase("intro"); }} onBack={nav.hub} />;
  if (phase === "result" || phase === "missing") {
    const item = params.id ? historyOf(me).find((h) => h.attemptId === params.id) ?? null : null;
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingHorizontal: 18, paddingBottom: ins.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
          <View style={styles.bar}>
            <RoundButton glyph="close" label="Закрыть" onPress={nav.hub} />
            <RoundButton glyph="history" label="История попыток" onPress={() => nav.history()} />
          </View>
          {stored ? <WritingResultView s={stored} fresh={fresh} busy={rechecking} onRecheck={recheck} /> : <NotHere item={item} />}
          <View style={{ gap: 10, marginTop: 4 }}>
            <Button title="Ещё один Writing" onPress={() => goWriting(writingParams(stored?.scope ?? scope), true)} icon={<Glyph name="retry" size={18} color={t.onCta} />} />
            <Button title="К мокам" kind="ghost" onPress={nav.hub} />
          </View>
        </ScrollView>
        {toast ? <Toast text={toast} top={ins.top + 64} /> : null}
      </View>
    );
  }
  if (!a) return <Loading />;

  const keys = only(a.scope);
  const tab = keys.includes(a.tab) ? a.tab : keys[0];
  const task = a.att.writing[tab];
  const text = a.essays[tab];
  const short = keys.map((k) => ({ k, n: countWords(a.essays[k]), min: a.att.writing[k].minWords })).filter((x) => x.n < x.min);
  const sub = isPartial(a.scope) ? scopeLabel(a.scope) : "Task 1 + Task 2 · лёгкий режим";

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <TopBar title="IELTS Writing" sub={sub} rem={rem} paused={paused} share={countWords(text) / Math.max(1, task.minWords)} onClose={() => setAsk("exit")} onTimer={togglePause} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {keys.length > 1 ? <TaskTabs tasks={a.att.writing} essays={a.essays} tab={tab} onTab={setTab} /> : <View style={{ height: 12 }} />}
        <ScrollView style={{ flexGrow: 0, maxHeight: promptOpen ? height * 0.42 : undefined }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 10 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <PromptCard key={tab} task={task} k={tab} open={promptOpen} onToggle={() => { if (!promptOpen) Keyboard.dismiss(); setPromptOpen(!promptOpen); }} />
        </ScrollView>
        <EssayBox key={`essay-${tab}`} value={text} onChange={(v) => setEssay(tab, v)} maxLength={MAX_CHARS[tab]} />
        <WordMeter text={text} min={task.minWords} onSubmit={() => { Keyboard.dismiss(); setAsk("finish"); }} submitLabel="Сдать" />
      </KeyboardAvoidingView>

      {paused ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: ins.top + 60 }}>
          <PauseCover resumed={resumed} rem={rem} words={keys.reduce((n, k) => n + countWords(a.essays[k]), 0)} onResume={resume} />
        </View>
      ) : null}

      <Dialog
        open={ask === "finish"}
        onClose={() => setAsk(null)}
        title={short.length ? "Меньше минимума слов" : "Сдать работу?"}
        text={[
          ...short.map((x) => `${x.k === "task1" ? "Task 1" : "Task 2"}: ${x.n} из ${x.min} слов.`),
          short.length ? "На экзамене короткий текст снижает оценку." : "",
          ai.ok ? "ИИ оценит работу по 4 критериям — до минуты." : "Покажем подсчёт слов и разбор по правилам. Оценку ИИ можно открыть после сдачи.",
        ].filter(Boolean).join(" ")}
        tone={short.length ? "warn" : "info"}
        icon={short.length ? "flag" : "checkCircle"}
        actions={[
          { label: "Вернуться к тексту", onPress: () => setAsk(null) },
          { label: "Сдать работу", kind: "primary", onPress: submit },
        ]}
      />
      <Dialog
        open={ask === "exit"}
        onClose={() => setAsk(null)}
        title="Выйти из Writing?"
        text="Тексты и время сохранятся на телефоне — продолжишь с того же места из раздела «Моки»."
        icon="pause"
        actions={[
          { label: "Продолжить писать", kind: "primary", onPress: () => setAsk(null) },
          { label: "Выйти, продолжу позже", onPress: leave },
          { label: "Бросить попытку", kind: "danger", onPress: abandon },
        ]}
      />
      {toast ? <Toast text={toast} top={ins.top + 64} /> : null}
      {phase === "submitting" ? <Busy text={ai.ok ? "ИИ оценивает… до минуты" : "Считаем слова…"} /> : null}
    </View>
  );
}

function ResultSkeleton() {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={{ paddingTop: ins.top + 70, paddingHorizontal: 18, gap: 14 }}>
        <Skeleton h={18} w="40%" />
        <Skeleton h={30} w="70%" />
        <Skeleton h={300} r={26} />
        <Skeleton h={180} r={24} />
      </View>
    </View>
  );
}

/** Результата нет на этом телефоне (писал на сайте или на другом телефоне) — балл из истории аккаунта. */
function NotHere({ item }: { item: ReturnType<typeof historyOf>[number] | null }) {
  const { t } = useTheme();
  const sc = item ? scoreText(item) : null;
  return (
    <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Txt v="eyebrow">Результат Writing</Txt>
        <Txt v="h1">{item ? "IELTS Writing" : "Результат не найден"}</Txt>
        {item ? <Txt v="small" color="faint">{shortDate(item.finishedAt)}</Txt> : null}
      </View>
      {item && sc ? (
        <Card enamel="navy">
          <View style={{ gap: 6, alignItems: "center", paddingVertical: 10 }}>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{item.part ?? "Примерная оценка"}</Txt>
            <Txt v="h1" color="white">{sc.main}</Txt>
          </View>
        </Card>
      ) : null}
      <Card style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <Glyph name="doc" size={22} color={t.accent} />
        <Txt color="muted" style={{ flex: 1 }}>Тексты и разбор хранятся на устройстве, где ты писал. Балл есть в истории попыток.</Txt>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
