import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, BackHandler, KeyboardAvoidingView, Platform, View } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as ScreenCapture from "expo-screen-capture";
import { usePreventScreenCapture } from "expo-screen-capture";
import { APP_VIOLATION_TEXT, appGuard, appHardAllowed, hardRemaining, type AppEvent, type AppViolation, type GuardState } from "@/lib/mocks/hardApp";
import { buyItem } from "~/features/coins/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refreshCoins } from "~/lib/coins";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Txt } from "~/ui/Txt";
import { FULL_TITLE, STEP_TITLE } from "@/lib/mocks/fullMock";
import { questionNumbers } from "@/lib/mocks/listening";
import { MockError, checkAnswer, fetchHint, fetchReview, loadActive, pendingItems, pushHistory, reportViolation, saveActive, saveResult, startAttempt, submitAttempt } from "~/features/mocks/api";
import { SECTION_TITLE, fullMockLock, historyOf, isPartial, profileIdOf, runParams, scopeFromParams, scopeId, scopeLabel, seenOf } from "~/features/mocks/catalog";
import { recordFullStep, useFullMocks } from "~/features/mocks/full";
import { ListeningBottom, ListeningPane } from "~/features/mocks/listening";
import { ReadingBottom, ReadingPane, type ReadView } from "~/features/mocks/reading";
import { NavGrid, SatBottom, SatPane, TopBar } from "~/features/mocks/runner";
import { Between, Busy, Closed, Interrupted, Intro, Loading, PauseCover, Toast } from "~/features/mocks/screens";
import { nav } from "~/features/mocks/nav";
import { Dialog, Sheet } from "~/features/mocks/Sheet";
import type { Active, Exam, ListenState, MockHistoryItem, MockResult, NativeSection, PublicQuestion, ReviewItem } from "~/features/mocks/types";
import { CalcSheet } from "~/features/calc";

// Прохождение мока в приложении: лёгкий режим и хард (lib/mocks/hardApp.ts — ушёл из приложения = попытка прервана).
// Порядок как у сайта (components/mock/MockRunner.tsx): /api/mocks/start → ответы на телефоне → /api/mocks/submit
// (SAT: модуль 2 по результату модуля 1) → результат. Каждый ответ сразу сохраняется: можно выйти и продолжить.
// SAT Math и RW, IELTS Reading и Listening (запись — features/mocks/listening.tsx). ?full=<id> — секция полного мока:
// попытка идёт с ID полного мока, после сдачи — назад к нему (lib/mocks/fullMock.ts, features/mocks/full.ts).

type Phase = "loading" | "intro" | "starting" | "running" | "between" | "submitting" | "closed" | "interrupted";

export default function Run() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me } = useData();
  const params = useLocalSearchParams<{ exam?: string; section?: string; part?: string; topic?: string; n?: string; mode?: string; full?: string }>();
  const exam = params.exam as Exam;
  const section = params.section as NativeSection;
  const valid = (exam === "sat" && (section === "math" || section === "rw")) || (exam === "ielts" && (section === "reading" || section === "listening"));
  const scope = valid ? scopeFromParams(exam, section, params) : ({ kind: "full" } as const);
  const sid = scopeId(scope);
  // Секция полного мока: его ID и режим задаёт полный мок (переключателя режима нет).
  const fullId = typeof params.full === "string" && /^[0-9a-f-]{36}$/i.test(params.full) && scope.kind === "full" ? params.full : null;
  const fulls = useFullMocks();
  const fullMock = fullId ? fulls.find((f) => f.id === fullId) ?? null : null;
  const hardOk = valid && appHardAllowed(section, scope);
  const [mode, setMode] = useState<"light" | "hard">(params.mode === "hard" ? "hard" : "light");
  const [agree, setAgree] = useState(false);
  const [coinOffer, setCoinOffer] = useState(false);
  const [buying, setBuying] = useState(false);
  const [violation, setViolation] = useState<AppViolation | null>(null);
  const [review, setReview] = useState<ReviewItem[] | null>(null);
  const [transcripts, setTranscripts] = useState<MockResult["transcripts"] | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const guard = useRef<GuardState>({ awayAt: null });
  const ended = useRef(false);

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
  const [ask, setAsk] = useState<"finish" | "exit" | "quitHard" | null>(null);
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
      const same = act && act.exam === exam && act.section === section && scopeId(act.scope) === sid && (act.full ?? null) === fullId;
      if (act && same && act.mode === "hard") {
        // Хард-попытка пережила перезапуск приложения — как перезагрузка страницы на сайте: попытка прервана.
        setA(act);
        endHard(act, "unload");
      } else if (act && same) {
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
  }, [valid, exam, section, sid, fullId]);

  useEffect(() => { latest.current = a; }, [a]);
  const phaseRef = useRef<Phase>(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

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

  // ───── Хард-режим: ушёл из приложения — попытка прервана (lib/mocks/hardApp.ts) ─────
  function endHard(cur: Active, type: AppViolation) {
    if (ended.current) return;
    ended.current = true;
    reportViolation(cur.att.token, type);
    saveActive(null);
    pushHistory({ attemptId: cur.att.attemptId, exam: cur.exam, section: cur.section, mode: "hard", status: "interrupted", finishedAt: new Date().toISOString(), ...(cur.full ? { fullId: cur.full } : {}) }, []);
    // Прерванная секция заканчивает полный мок без итога (как у сайта).
    if (cur.full) void recordFullStep(cur.full, cur.section, { status: "interrupted", attemptId: cur.att.attemptId });
    setViolation(type);
    setAsk(null);
    setGrid(false);
    setCalcOpen(false);
    setPhase("interrupted");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }
  const hardLive = a?.mode === "hard" && (phase === "running" || phase === "submitting");
  useEffect(() => {
    if (!hardLive) return;
    guard.current = { awayAt: null };
    const on = (ev: AppEvent) => {
      const r = appGuard(guard.current, ev, Date.now());
      guard.current = r.state;
      const cur = latest.current;
      if (r.violation && cur && phaseRef.current === "running") endHard(cur, r.violation);
    };
    const subs = [
      AppState.addEventListener("change", (st) => on(st === "active" ? "active" : st === "background" ? "background" : "inactive")),
      // Android: шторка уведомлений и системные окна поверх приложения.
      ...(Platform.OS === "android" ? [AppState.addEventListener("blur", () => on("blur")), AppState.addEventListener("focus", () => on("focus"))] : []),
    ];
    return () => subs.forEach((x) => x.remove());
  }, [hardLive]);

  async function loadReview() {
    if (!a) return;
    setReviewBusy(true);
    const r = await fetchReview(a.att.token, a.answers);
    setReviewBusy(false);
    if (r) {
      setReview(r.review);
      setTranscripts(r.transcripts ?? null);
    } else setToast("Не удалось загрузить разбор — нет связи.");
  }

  // Неверный адрес (например, Writing — он проходится на сайте) — обратно к мокам.
  useEffect(() => { if (!valid) nav.hub(); }, [valid]);

  // Системная «Назад» во время мока — спросить, а не выкинуть.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase === "running" || phase === "between") { setAsk(a?.mode === "hard" ? "quitHard" : "exit"); return true; }
      return phase === "submitting" || phase === "starting";
    });
    return () => sub.remove();
  }, [phase, a?.mode]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const running = phase === "running" && ((!paused && appActive) || a?.mode === "hard");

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
      const hard = hardOk && mode === "hard";
      const att = await startAttempt({ exam, section, scope, seen: seenOf(me), profileId: profileIdOf(me), mode: hard ? "hard" : "light", full: fullId });
      const now = Date.now();
      const act: Active = {
        v: 1, exam, section, scope, att, receivedAt: now, answers: {}, times: {}, flags: [], crossed: {}, checks: {}, hints: {}, cur: 0,
        remaining: hard ? Math.ceil(hardRemaining(att.deadlineAt, att.serverNow, now, now)) : att.durationSec,
        ...(hard ? { mode: "hard" as const } : {}),
        ...(section === "listening" ? { listen: { part: 0, pos: {} } } : {}),
        ...(fullId ? { full: fullId } : {}),
      };
      ended.current = false;
      setCoinOffer(false);
      remRef.current = act.remaining;
      qStart.current = Date.now();
      setA(act);
      setOther(null);
      setPaused(false);
      setResumed(false);
      setView("text");
      setPhase("running");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (e) {
      if (e instanceof MockError && e.code === "pro") setCoinOffer(true);
      setError(e instanceof Error ? e.message : "Не удалось начать мок.");
      setPhase("intro");
    }
  }

  // Хард без Pro: одна попытка за UniCoins (как кнопка «за UniCoins» на сайте), потом сразу старт.
  async function buyHard() {
    setBuying(true);
    const r = await buyItem("hard_mock");
    setBuying(false);
    if (!r.ok) return setError(r.message ?? "Не получилось открыть хард-мок.");
    refreshCoins();
    setCoinOffer(false);
    setError(null);
    start();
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
        const hardNext = cur.mode === "hard";
        if (hardNext) next.remaining = Math.ceil(hardRemaining(out.next.deadlineAt, out.next.serverNow, next.receivedAt, Date.now()));
        remRef.current = next.remaining;
        setA(next);
        setDir(1);
        // Хард: время модуля 2 уже идёт на сервере — без экрана-паузы, сразу к вопросам.
        if (hardNext) {
          qStart.current = Date.now();
          setPhase("running");
          setToast(`Модуль ${cur.att.module} сдан. Модуль ${next.att.module} начался — время пошло.`);
        } else setPhase("between");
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
        ...(cur.full ? { fullId: cur.full } : {}),
      };
      // История — в аккаунт (как pushHistory у сайта), потом монеты: за мок и за рекорд их считает сервер.
      pushHistory(item, r.review.map((x) => x.id)).finally(() => refreshCoins());
      // Секция полного мока — баллы в полный мок и назад к нему (там следующая секция, перерыв или итог).
      if (cur.full) {
        await recordFullStep(cur.full, cur.section, { status: "done", attemptId: r.attemptId, low: r.scoreLow, high: r.scoreHigh, band: r.band ?? null });
        nav.backToFull(cur.full);
        return;
      }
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
    if (a?.mode === "hard") return setToast("В хард-режиме паузы нет — как на экзамене.");
    if (paused) return resume();
    if (a) setA({ ...withTime(a), remaining: remRef.current });
    setPaused(true);
  };
  const onTick = useCallback((rem: number) => { remRef.current = rem; }, []);

  // ───── Экраны ─────
  if (!valid || phase === "loading") return <Loading />;
  if (phase === "intro" || phase === "starting") {
    // Лимит Free на полный мок — как на сайте: вместо него предлагаем часть (она без лимита).
    // Секция полного мока — лимит уже проверен при старте полного мока.
    const lock = scope.kind === "full" && !fullId ? fullMockLock(section, me?.plan, historyOf(me, pending)) : null;
    const part = section === "reading" ? ({ kind: "passage", n: 1 } as const) : section === "listening" ? ({ kind: "lpart", n: 1 } as const) : ({ kind: "module" } as const);
    const stepIdx = fullMock ? fullMock.steps.findIndex((x) => x.section === section) : -1;
    const nextStep = fullMock && stepIdx >= 0 ? fullMock.steps[stepIdx + 1] : undefined;
    const fullNote = fullMock && stepIdx >= 0
      ? `${FULL_TITLE[fullMock.kind]}: секция ${stepIdx + 1} из ${fullMock.steps.length}.${nextStep ? ` Дальше — ${STEP_TITLE[nextStep.section]}${fullMock.kind === "sat" && section === "rw" ? " после перерыва 10 минут" : ""}.` : " Это последняя секция."}`
      : null;
    return (
      <Intro
        exam={exam} section={section} scope={scope} busy={phase === "starting"} error={error} other={other} onStart={start} onClose={nav.hub}
        lock={lock && !(hardOk && mode === "hard") ? { text: lock, label: section === "reading" ? "Пройти один текст" : section === "listening" ? "Пройти одну часть" : "Пройти один модуль", onPart: () => nav.run(runParams(exam, section, part), true) } : null}
        mode={hardOk ? mode : "light"}
        onMode={hardOk && !fullId ? (m) => { setMode(m); setError(null); setCoinOffer(false); } : undefined}
        note={fullNote}
        agree={agree}
        onAgree={setAgree}
        coin={hardOk && mode === "hard" && coinOffer ? { price: 40, busy: buying, onBuy: buyHard } : null}
      />
    );
  }
  if (phase === "interrupted" && a) {
    const answered = Object.values(a.answers).filter((v) => (v ?? "") !== "").length;
    return (
      <View style={{ flex: 1 }}>
        <Interrupted
          reason={APP_VIOLATION_TEXT[violation ?? "unload"]}
          answered={answered}
          review={review}
          transcripts={transcripts}
          reviewBusy={reviewBusy}
          onReview={loadReview}
          full={Boolean(a.full)}
          onNew={() => { setA(null); setReview(null); setTranscripts(null); setViolation(null); setAgree(false); setPhase("intro"); }}
          onBack={a.full ? () => nav.backToFull(a.full!) : nav.hub}
        />
        {toast ? <Toast text={toast} top={ins.top + 16} /> : null}
      </View>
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
  const isListening = section === "listening" && Boolean(a.att.listening);
  const total = a.att.questions.length;
  const unanswered = a.att.questions.filter((q) => (a.answers[q.id] ?? "") === "").length;
  const moreModules = exam === "sat" && a.att.module < a.att.totalModules;
  const finishLabel = moreModules ? "Завершить модуль" : "Завершить тест";
  const title = SECTION_TITLE[section].replace(" · ", " ");
  const hard = a.mode === "hard";
  const sub = isPartial(a.scope) ? scopeLabel(a.scope) : [a.att.totalModules > 1 ? `Модуль ${a.att.module} из ${a.att.totalModules}` : "", hard ? "Хард-режим" : a.att.totalModules > 1 ? "" : "Лёгкий режим"].filter(Boolean).join(" · ");
  const groups = isListening
    ? (a.att.listening?.parts ?? []).map((p) => ({ label: `Part ${p.n}`, idx: a.att.questions.map((q, i) => (q.passageId === p.id ? i : -1)).filter((i) => i >= 0) })).filter((g) => g.idx.length)
    : isReading
      ? (a.att.passages ?? []).map((p, pi) => ({ label: `Текст ${pi + 1} · ${p.title}`, idx: a.att.questions.map((q, i) => (q.passageId === p.id ? i : -1)).filter((i) => i >= 0) })).filter((g) => g.idx.length)
      : [{ idx: a.att.questions.map((_, i) => i) }];
  const lNums = isListening ? questionNumbers(a.att.questions) : null;
  const pickFromGrid = (i: number) => {
    setGrid(false);
    if (isListening) {
      const n = Math.max(0, Math.min(total - 1, i));
      setA({ ...withTime(a), cur: n });
      setJump({ qid: a.att.questions[n].id, n: Date.now() });
    } else if (isReading) {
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
  const setListen = (fn: (l: ListenState) => ListenState) => setA((cur) => (cur ? { ...cur, listen: fn(cur.listen ?? { part: 0, pos: {} }) } : cur));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {hard && phase === "running" ? <HardGuards /> : null}
      <TopBar a={a} title={title} sub={sub} running={running} paused={paused} onClose={() => setAsk(hard ? "quitHard" : "exit")} onTimer={togglePause} onTick={onTick} onExpire={submit} onCalc={section === "math" ? () => setCalcOpen(true) : undefined} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {isListening ? (
          <ListeningPane
            a={a} hard={hard} paused={(paused && !hard) || !appActive} jump={jump} focusQ={focusQ} setAnswer={setAnswer} toggleFlag={toggleFlag}
            setListen={setListen} onAutoFinish={submit} onFinish={() => setAsk("finish")}
          />
        ) : isReading ? (
          <ReadingPane a={a} view={view} jump={jump} focusQ={focusQ} goPassage={goPassage} setAnswer={setAnswer} toggleFlag={toggleFlag} onFinish={() => setAsk("finish")} />
        ) : (
          <SatPane a={a} dir={dir} busy={busy} setAnswer={setAnswer} toggleFlag={toggleFlag} toggleCross={toggleCross} onCheck={onCheck} onHint={onHint} />
        )}
        {isListening ? (
          <ListeningBottom a={a} onGrid={() => setGrid(true)} onFinish={() => setAsk("finish")} />
        ) : isReading ? (
          <ReadingBottom a={a} view={view} setView={setView} onGrid={() => setGrid(true)} />
        ) : (
          <SatBottom a={a} onPrev={() => goTo(a.cur - 1)} onNext={() => goTo(a.cur + 1)} onGrid={() => setGrid(true)} onFinish={() => setAsk("finish")} finishLabel={finishLabel} />
        )}
      </KeyboardAvoidingView>

      {paused && !hard ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: ins.top + 60 }}>
          <PauseCover a={a} resumed={resumed} onResume={resume} />
        </View>
      ) : null}

      <Sheet
        open={grid}
        onClose={() => setGrid(false)}
        title={isReading || isListening ? "Вопросы теста" : exam === "sat" ? `Вопросы модуля ${a.att.module}` : "Вопросы"}
        footer={<Button title={finishLabel} onPress={() => { setGrid(false); setAsk("finish"); }} />}
      >
        <NavGrid a={a} groups={groups} onPick={pickFromGrid} num={lNums ? (i) => lNums[a.att.questions[i].id] ?? i + 1 : undefined} />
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
      <Dialog
        open={ask === "quitHard"}
        onClose={() => setAsk(null)}
        title="Выйти из хард-мока?"
        text="В хард-режиме выход завершает попытку без балла. Ответы сохранятся для разбора."
        tone="warn"
        icon="lock"
        actions={[
          { label: "Продолжить мок", kind: "primary", onPress: () => setAsk(null) },
          { label: "Выйти и прервать попытку", kind: "danger", onPress: () => endHard(a, "unload") },
        ]}
      />
      <CalcSheet open={calcOpen} onClose={() => setCalcOpen(false)} />
      {toast ? <Toast text={toast} top={ins.top + 64} /> : null}
      {phase === "submitting" ? <Busy text={moreModules ? "Собираем модуль 2…" : "Считаем результат…"} /> : null}
    </View>
  );
}

/** Пока идёт хард-попытка: экран не гаснет, скриншоты и запись экрана запрещены (на Android скрыт и предпросмотр в «Недавних»). */
function HardGuards() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    let on = false;
    activateKeepAwakeAsync("uh-hard-mock").then(() => { on = true; }).catch(() => {});
    return () => { if (on) deactivateKeepAwake("uh-hard-mock").catch(() => {}); };
  }, []);
  return Platform.OS === "web" ? null : <NoCapture />;
}
function NoCapture() {
  usePreventScreenCapture("uh-hard-mock");
  // iOS: в переключателе приложений и при Пункте управления вопрос размыт (на Android это даёт FLAG_SECURE выше).
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => {});
    return () => { ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => {}); };
  }, []);
  return null;
}
