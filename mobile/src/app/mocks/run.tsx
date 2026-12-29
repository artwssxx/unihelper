import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, BackHandler, KeyboardAvoidingView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refreshCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Txt } from "~/ui/Txt";
import { MockError, checkAnswer, fetchHint, loadActive, pendingItems, pushHistory, saveActive, saveResult, startAttempt, submitAttempt } from "~/features/mocks/api";
import { SECTION_TITLE, fullMockLock, historyOf, isPartial, profileIdOf, runParams, scopeFromParams, scopeId, scopeLabel, seenOf } from "~/features/mocks/catalog";
import { ReadingBottom, ReadingPane, type ReadView } from "~/features/mocks/reading";
import { NavGrid, SatBottom, SatPane, TopBar } from "~/features/mocks/runner";
import { Between, Busy, Closed, Intro, Loading, PauseCover, Toast } from "~/features/mocks/screens";
import { nav } from "~/features/mocks/nav";
import { Dialog, Sheet } from "~/features/mocks/Sheet";
import type { Active, Exam, MockHistoryItem, NativeSection, PublicQuestion } from "~/features/mocks/types";
import { CalcSheet } from "~/features/calc";

// Прохождение мока в приложении — только лёгкий режим (хард — в браузере на компьютере, как на сайте).
// Порядок как у сайта (components/mock/MockRunner.tsx): /api/mocks/start → ответы на телефоне → /api/mocks/submit
// (SAT: модуль 2 по результату модуля 1) → результат. Каждый ответ сразу сохраняется: можно выйти и продолжить.

type Phase = "loading" | "intro" | "starting" | "running" | "between" | "submitting" | "closed";

export default function Run() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me } = useData();
  const params = useLocalSearchParams<{ exam?: string; section?: string; part?: string; topic?: string; n?: string }>();
  const exam = params.exam as Exam;
  const section = params.section as NativeSection;
  const valid = (exam === "sat" && (section === "math" || section === "rw")) || (exam === "ielts" && section === "reading");
  const scope = valid ? scopeFromParams(exam, section, params) : ({ kind: "full" } as const);
  const sid = scopeId(scope);

  const [phase, setPhase] = useState<Phase>("loading");
  const [a, setA] = useState<Active | null>(null);
  const [other, setOther] = useState<Active | null>(null);
  const [paused, setPaused] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [appActive, setAppActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [ask, setAsk] = useState<"finish" | "exit" | null>(null);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<ReadView>("text");
  const [jump, setJump] = useState<{ qid: string; n: number } | null>(null);
  const [pending, setPending] = useState<MockHistoryItem[]>([]);
  const remRef = useRef(0);
  const qStart = useRef(0);
  useEffect(() => { qStart.current = Date.now(); }, []);
  const latest = useRef<Active | null>(null);

  // Незаконченная попытка этого же мока — продолжаем с паузы; другая — предупредим, что заменится.
  useEffect(() => {
    if (!valid) return;
    let off = false;
    pendingItems().then((p) => !off && setPending(p));
    loadActive().then((act) => {
      if (off) return;
      if (act && act.exam === exam && act.section === section && scopeId(act.scope) === sid) {
        remRef.current = act.remaining;
        setA(act);
        setPaused(true);
        setResumed(true);
        setPhase("running");
      } else {
        setOther(act);
        setPhase("intro");
      }
    });
    return () => { off = true; };
  }, [valid, exam, section, sid]);

  useEffect(() => { latest.current = a; }, [a]);

  // Сохраняем попытку на телефоне после каждого изменения и раз в 10 секунд (таймер).
  const persist = useCallback(() => {
    const cur = latest.current;
    if (cur) saveActive({ ...cur, remaining: remRef.current });
  }, []);
  useEffect(() => {
    if (a && (phase === "running" || phase === "between")) persist();
  }, [a, phase, persist]);
  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(persist, 10_000);
    return () => clearInterval(id);
  }, [phase, persist]);

  // Свернул приложение — таймер встаёт (лёгкий режим), попытка сохраняется; время в фоне не идёт в «время на вопрос».
  useEffect(() => {
    let bgAt = 0;
    const sub = AppState.addEventListener("change", (s) => {
      setAppActive(s === "active");
      if (s !== "active") {
        if (!bgAt) bgAt = Date.now();
        persist();
      } else if (bgAt) {
        qStart.current += Date.now() - bgAt;
        bgAt = 0;
      }
    });
    return () => sub.remove();
  }, [persist]);

  // Неверный адрес (например, Writing — он проходится на сайте) — обратно к мокам.
  useEffect(() => { if (!valid) nav.hub(); }, [valid]);

  // Системная «Назад» во время мока — спросить, а не выкинуть.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase === "running" || phase === "between") { setAsk("exit"); return true; }
      return phase === "submitting" || phase === "starting";
    });
    return () => sub.remove();
  }, [phase]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const running = phase === "running" && !paused && appActive;

  /** Время на текущем вопросе — как у сайта (times[qid] в секундах). */
  const withTime = (cur: Active): Active => {
    const q = cur.att.questions[cur.cur];
    const now = Date.now();
    const spent = (now - qStart.current) / 1000;
    qStart.current = now;
    if (!q || !running) return cur;
    return { ...cur, times: { ...cur.times, [q.id]: (cur.times[q.id] ?? 0) + spent } };
  };

  async function start() {
    if (!valid) return;
    setError(null);
    setPhase("starting");
    try {
      const att = await startAttempt({ exam, section, scope, seen: seenOf(me), profileId: profileIdOf(me) });
      const act: Active = {
        v: 1, exam, section, scope, att, receivedAt: Date.now(), answers: {}, times: {}, flags: [], crossed: {}, checks: {}, hints: {}, cur: 0,
        remaining: att.durationSec,
      };
      remRef.current = att.durationSec;
      qStart.current = Date.now();
      setA(act);
      setOther(null);
      setPaused(false);
      setResumed(false);
      setView("text");
      setPhase("running");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось начать мок.");
      setPhase("intro");
    }
  }

  const goTo = (i: number) => {
    if (!a) return;
    const n = Math.max(0, Math.min(a.att.questions.length - 1, i));
    if (n === a.cur) return;
    setDir(n > a.cur ? 1 : -1);
    setA({ ...withTime(a), cur: n });
  };
  const setAnswer = (qid: string, v: string) =>
    setA((cur) => (cur ? { ...cur, answers: { ...cur.answers, [qid]: v }, crossed: { ...cur.crossed, [qid]: (cur.crossed[qid] ?? []).filter((l) => l !== v) } } : cur));
  const toggleFlag = (qid: string) =>
    setA((cur) => (cur ? { ...cur, flags: cur.flags.includes(qid) ? cur.flags.filter((f) => f !== qid) : [...cur.flags, qid] } : cur));
  const toggleCross = (qid: string, letter: string) =>
    setA((cur) => {
      if (!cur) return cur;
      const list = cur.crossed[qid] ?? [];
      const crossed = { ...cur.crossed, [qid]: list.includes(letter) ? list.filter((l) => l !== letter) : [...list, letter] };
      // Зачеркнул выбранный вариант — выбор снимается.
      const answers = !list.includes(letter) && cur.answers[qid] === letter ? { ...cur.answers, [qid]: "" } : cur.answers;
      return { ...cur, crossed, answers };
    });

  async function onCheck(q: PublicQuestion) {
    if (!a) return;
    const given = a.answers[q.id] ?? "";
    if (!given) return;
    setBusy(q.id);
    const r = await checkAnswer(a.att.token, q.id, given);
    setBusy(null);
    if (!r) return setToast("Не удалось проверить ответ — нет связи.");
    setA((cur) => (cur ? { ...cur, checks: { ...cur.checks, [q.id]: r } } : cur));
    Haptics.notificationAsync(r.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  }
  async function onHint(q: PublicQuestion) {
    if (!a) return;
    setBusy(q.id);
    const h = await fetchHint(a.att.token, q.id);
    setBusy(null);
    if (!h) return setToast("Не удалось получить подсказку — нет связи.");
    setA((cur) => (cur ? { ...cur, hints: { ...cur.hints, [q.id]: h } } : cur));
  }

  async function submit() {
    if (!a || phase !== "running") return;
    const cur = withTime(a);
    setA(cur);
    setAsk(null);
    setGrid(false);
    setPhase("submitting");
    try {
      const out = await submitAttempt({ ...cur, remaining: remRef.current }, seenOf(me));
      if (out.kind === "closed") {
        await saveActive(null);
        setPhase("closed");
        return;
      }
      if (out.kind === "next") {
        const next: Active = {
          ...cur, att: { ...cur.att, ...out.next }, receivedAt: Date.now(), answers: {}, times: {}, flags: [], crossed: {}, checks: {}, hints: {}, cur: 0,
          remaining: out.next.durationSec,
        };
        remRef.current = out.next.durationSec;
        setA(next);
        setDir(1);
        setPhase("between");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        return;
      }
      const r = out.result;
      const finishedAt = new Date().toISOString();
      await saveResult({ kind: "test", result: r, finishedAt });
      await saveActive(null);
      const item: MockHistoryItem = {
        attemptId: r.attemptId, exam: r.exam, section: r.section, mode: r.mode, status: "completed", finishedAt,
        scoreLow: r.scoreLow, scoreHigh: r.scoreHigh, band: r.band, weakDomains: r.weakDomains,
        ...(r.scope && isPartial(r.scope) ? { part: scopeLabel(r.scope), raw: r.raw, level: r.level } : {}),
      };
      // История — в аккаунт (как pushHistory у сайта), потом монеты: за мок и за рекорд их считает сервер.
      pushHistory(item, r.review.map((x) => x.id)).finally(() => refreshCoins());
      nav.result(r.attemptId, { replace: true, fresh: true });
    } catch (e) {
      setPhase("running");
      setToast(e instanceof MockError ? e.message : "Не удалось отправить ответы. Ответы сохранены — попробуй ещё раз.");
    }
  }

  const leave = () => {
    persist();
    setAsk(null);
    nav.hub();
  };
  const abandon = async () => {
    setAsk(null);
    await saveActive(null);
    nav.hub();
  };
  const resume = () => {
    qStart.current = Date.now();
    setPaused(false);
    setResumed(false);
  };
  const togglePause = () => {
    if (paused) return resume();
    if (a) setA({ ...withTime(a), remaining: remRef.current });
    setPaused(true);
  };
  const onTick = useCallback((rem: number) => { remRef.current = rem; }, []);

  // ───── Экраны ─────
  if (!valid || phase === "loading") return <Loading />;
  if (phase === "intro" || phase === "starting") {
    // Лимит Free на полный мок — как на сайте: вместо него предлагаем часть (она без лимита).
    const lock = scope.kind === "full" ? fullMockLock(section, me?.plan, historyOf(me, pending)) : null;
    const part = section === "reading" ? ({ kind: "passage", n: 1 } as const) : ({ kind: "module" } as const);
    return (
      <Intro
        exam={exam} section={section} scope={scope} busy={phase === "starting"} error={error} other={other} onStart={start} onClose={nav.hub}
        lock={lock ? { text: lock, label: section === "reading" ? "Пройти один текст" : "Пройти один модуль", onPart: () => nav.run(runParams(exam, section, part), true) } : null}
      />
    );
  }
  if (phase === "closed" || !a) {
    return <Closed onNew={() => { setA(null); setPhase("intro"); }} onBack={nav.hub} />;
  }
  if (phase === "between") {
    return (
      <View style={{ flex: 1 }}>
        <Between a={a} onGo={() => { qStart.current = Date.now(); setPhase("running"); }} />
        <Dialog open={ask === "exit"} onClose={() => setAsk(null)} title="Выйти из мока?" text="Модуль 1 уже сдан. Второй модуль сохранится — продолжишь из раздела «Моки»." icon="pause" actions={[
          { label: "Остаться", kind: "primary", onPress: () => setAsk(null) },
          { label: "Выйти, продолжу позже", onPress: leave },
        ]} />
      </View>
    );
  }

  const isReading = section === "reading";
  const total = a.att.questions.length;
  const unanswered = a.att.questions.filter((q) => (a.answers[q.id] ?? "") === "").length;
  const moreModules = exam === "sat" && a.att.module < a.att.totalModules;
  const finishLabel = moreModules ? "Завершить модуль" : "Завершить тест";
  const title = SECTION_TITLE[section].replace(" · ", " ");
  const sub = isPartial(a.scope) ? scopeLabel(a.scope) : a.att.totalModules > 1 ? `Модуль ${a.att.module} из ${a.att.totalModules}` : "Лёгкий режим";
  const groups = isReading
    ? (a.att.passages ?? []).map((p, pi) => ({ label: `Текст ${pi + 1} · ${p.title}`, idx: a.att.questions.map((q, i) => (q.passageId === p.id ? i : -1)).filter((i) => i >= 0) })).filter((g) => g.idx.length)
    : [{ idx: a.att.questions.map((_, i) => i) }];
  const pickFromGrid = (i: number) => {
    setGrid(false);
    if (isReading) {
      const n = Math.max(0, Math.min(total - 1, i));
      setA({ ...withTime(a), cur: n });
      setView("questions");
      setJump({ qid: a.att.questions[n].id, n: Date.now() });
    } else goTo(i);
  };
  const goPassage = (pi: number) => {
    const p = (a.att.passages ?? [])[pi];
    const first = a.att.questions.findIndex((q) => q.passageId === p?.id);
    if (first < 0) return;
    setA({ ...withTime(a), cur: first });
    setView("text");
  };
  const focusQ = (i: number) => { if (i !== a.cur) setA({ ...withTime(a), cur: i }); };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <TopBar a={a} title={title} sub={sub} running={running} paused={paused} onClose={() => setAsk("exit")} onTimer={togglePause} onTick={onTick} onExpire={submit} onCalc={section === "math" ? () => setCalcOpen(true) : undefined} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {isReading ? (
          <ReadingPane a={a} view={view} jump={jump} focusQ={focusQ} goPassage={goPassage} setAnswer={setAnswer} toggleFlag={toggleFlag} onFinish={() => setAsk("finish")} />
        ) : (
          <SatPane a={a} dir={dir} busy={busy} setAnswer={setAnswer} toggleFlag={toggleFlag} toggleCross={toggleCross} onCheck={onCheck} onHint={onHint} />
        )}
        {isReading ? (
          <ReadingBottom a={a} view={view} setView={setView} onGrid={() => setGrid(true)} />
        ) : (
          <SatBottom a={a} onPrev={() => goTo(a.cur - 1)} onNext={() => goTo(a.cur + 1)} onGrid={() => setGrid(true)} onFinish={() => setAsk("finish")} finishLabel={finishLabel} />
        )}
      </KeyboardAvoidingView>

      {paused ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: ins.top + 60 }}>
          <PauseCover a={a} resumed={resumed} onResume={resume} />
        </View>
      ) : null}

      <Sheet
        open={grid}
        onClose={() => setGrid(false)}
        title={isReading ? "Вопросы теста" : exam === "sat" ? `Вопросы модуля ${a.att.module}` : "Вопросы"}
        footer={<Button title={finishLabel} onPress={() => { setGrid(false); setAsk("finish"); }} />}
      >
        <NavGrid a={a} groups={groups} onPick={pickFromGrid} />
        <Txt v="small" color="faint">
          {exam === "sat"
            ? `Внутри модуля можно вернуться к любому вопросу.${a.att.module > 1 ? " К модулю 1 вернуться нельзя." : ""}`
            : "Не оставляй вопросы пустыми: за неверный ответ баллы не снимаются."}
        </Txt>
      </Sheet>

      <Dialog
        open={ask === "finish"}
        onClose={() => setAsk(null)}
        title={unanswered > 0 ? `Без ответа: ${unanswered}` : moreModules ? "Сдать модуль?" : "Завершить тест?"}
        text={[
          unanswered > 0 ? "За неверный ответ баллы не снимаются — лучше выбрать хоть что-то." : "",
          a.flags.length ? `Отмечено на проверку: ${a.flags.length}.` : "",
          moreModules ? "К этому модулю вернуться будет нельзя." : "",
        ].filter(Boolean).join(" ") || "Ответы уйдут на проверку, и ты увидишь результат."}
        tone={unanswered > 0 ? "warn" : "info"}
        icon={unanswered > 0 ? "flag" : "checkCircle"}
        actions={[
          { label: "Вернуться к вопросам", onPress: () => setAsk(null) },
          { label: moreModules ? "Да, сдать модуль" : "Да, завершить", kind: "primary", onPress: submit },
        ]}
      />
      <Dialog
        open={ask === "exit"}
        onClose={() => setAsk(null)}
        title="Выйти из мока?"
        text="Ответы и время сохранятся на телефоне — продолжишь с того же места из раздела «Моки»."
        icon="pause"
        actions={[
          { label: "Продолжить мок", kind: "primary", onPress: () => setAsk(null) },
          { label: "Выйти, продолжу позже", onPress: leave },
          { label: "Бросить попытку", kind: "danger", onPress: abandon },
        ]}
      />
      <CalcSheet open={calcOpen} onClose={() => setCalcOpen(false)} />
      {toast ? <Toast text={toast} top={ins.top + 64} /> : null}
      {phase === "submitting" ? <Busy text={moreModules ? "Собираем модуль 2…" : "Считаем результат…"} /> : null}
    </View>
  );
}
