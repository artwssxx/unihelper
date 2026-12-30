"use client";

import { track } from "@/lib/analytics";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import { load } from "@/lib/clientStore";
import {
  SECTION_TITLE, deviceInfo, getFull, hardModeAvailable, loadActive, pushHistory, recordFullStep, saveActive, saveResult, seenQuestions,
  type ActiveAttempt, type AttemptPayload, type ListenState, type WritingResult,
} from "@/lib/mocks/client";
import { isPartial, scopeLabel, scopeQuery, type MockScope } from "@/lib/mocks/scope";
import type { Exam, Mode, MockResult, Section } from "@/lib/mocks/types";
import { clearMarks } from "./PassageMarker";
import ExamBar from "./ExamBar";
import ListeningView from "./ListeningView";
import ReadingView from "./ReadingView";
import ReviewScreen from "./ReviewScreen";
import SatView from "./SatView";
import WritingView from "./WritingView";
import { crossedAlert, moduleStats, wordCount, writingShortfall } from "@/lib/mocks/runnerUi";
import { writingHistoryFields } from "@/lib/writingRules";
import { FULL_TITLE, STEP_TITLE } from "@/lib/mocks/fullMock";
import { apiFetch } from "@/lib/auth";
import { CoinUnlockButton } from "@/components/ProLock";
import { BackLink } from "@/components/ui/PageHeader";

type Phase = "rules" | "starting" | "running" | "submitting" | "interrupted" | "error";
type Violation = "fullscreen_exit" | "tab_hidden" | "blur" | "unload";

const VIOLATION_TEXT: Record<Violation, string> = {
  fullscreen_exit: "Ты вышел из полноэкранного режима.",
  tab_hidden: "Ты перешёл в другую вкладку или свернул окно.",
  blur: "Окно теста потеряло фокус.",
  unload: "Страница была закрыта или перезагружена.",
};

/** full — ID полного мока (lib/mocks/fullMock.ts): секция идёт в его составе, после сдачи — назад к полному моку. */
export default function MockRunner({ exam, section, mode, scope = { kind: "full" }, full }: { exam: Exam; section: Section; mode: Mode; scope?: MockScope; full?: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("rules");
  const [a, setA] = useState<ActiveAttempt | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [paused, setPaused] = useState(false);
  const [violation, setViolation] = useState<Violation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coinOffer, setCoinOffer] = useState<"hard_mock" | "writing_ai" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canHard, setCanHard] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [hideTimer, setHideTimer] = useState(false);
  const [timeAlert, setTimeAlert] = useState<string | null>(null);
  const [violationAt, setViolationAt] = useState<Date | null>(null);
  const prevRemaining = useRef<number | null>(null);
  const aRef = useRef<ActiveAttempt | null>(null);
  const phaseRef = useRef<Phase>("rules");
  const qStart = useRef<number>(Date.now());
  const finishing = useRef(false);

  aRef.current = a;
  phaseRef.current = phase;

  const persist = useCallback((next: ActiveAttempt) => {
    // Сразу — в ref: несколько правок подряд (вопрос и часть записи) не затирают друг друга.
    aRef.current = next;
    setA(next);
    saveActive(next);
  }, []);

  // Восстановление: лёгкий режим продолжается; хард-попытка после перезагрузки уже прервана.
  useEffect(() => {
    setCanHard(hardModeAvailable());
    const act = loadActive();
    if (!act || act.exam !== exam || act.section !== section || act.mode !== mode || scopeQuery(act.scope ?? { kind: "full" }) !== scopeQuery(scope) || act.full?.id !== full) return;
    if (mode === "hard") {
      setA(act);
      setViolation("unload");
      setPhase("interrupted");
      pushHistory({ attemptId: act.att.attemptId, exam, section, mode, status: "interrupted", finishedAt: new Date().toISOString(), ...(full ? { fullId: full } : {}) });
      if (full) recordFullStep(full, section, { status: "interrupted", attemptId: act.att.attemptId });
      return;
    }
    setA(act);
    setPhase("running");
    qStart.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam, section, mode]);

  // Тик таймера.
  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [phase]);

  // Мягкий таймер лёгкого режима.
  useEffect(() => {
    if (phase !== "running" || mode !== "light" || paused) return;
    const t = setInterval(() => {
      const cur = aRef.current;
      if (!cur) return;
      persist({ ...cur, lightRemaining: Math.max(0, cur.lightRemaining - 1) });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, mode, paused, persist]);

  const remaining = (() => {
    if (!a) return 0;
    if (mode === "light") return a.lightRemaining;
    const skew = a.att.serverNow - a.receivedAt;
    return a.att.deadlineAt ? (a.att.deadlineAt - (now + skew)) / 1000 : 0;
  })();

  const trackTime = useCallback((cur: ActiveAttempt): ActiveAttempt => {
    const q = cur.att.questions[cur.cur];
    if (!q) return cur;
    const spent = (Date.now() - qStart.current) / 1000;
    qStart.current = Date.now();
    return { ...cur, times: { ...cur.times, [q.id]: (cur.times[q.id] ?? 0) + spent } };
  }, []);

  // ───── Хард-режим: нарушение правил сразу завершает попытку ─────
  const interrupt = useCallback((type: Violation) => {
    const cur = aRef.current;
    if (!cur || phaseRef.current !== "running" || finishing.current || cur.mode !== "hard") return;
    finishing.current = true;
    const payload = JSON.stringify({ token: cur.att.token, type });
    try {
      navigator.sendBeacon("/api/mocks/event", new Blob([payload], { type: "text/plain" }));
    } catch {
      fetch("/api/mocks/event", { method: "POST", body: payload, keepalive: true }).catch(() => {});
    }
    setViolation(type);
    setViolationAt(new Date());
    setPhase("interrupted");
    pushHistory({ attemptId: cur.att.attemptId, exam: cur.exam, section: cur.section, mode: "hard", status: "interrupted", finishedAt: new Date().toISOString(), ...(cur.full ? { fullId: cur.full.id } : {}) });
    if (cur.full) recordFullStep(cur.full.id, cur.section, { status: "interrupted", attemptId: cur.att.attemptId });
    if (type !== "unload" && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    if (mode !== "hard" || phase !== "running") return;
    const onFs = () => { if (!document.fullscreenElement) interrupt("fullscreen_exit"); };
    const onVis = () => { if (document.visibilityState === "hidden") interrupt("tab_hidden"); };
    const onBlur = () => interrupt("blur");
    const onHide = () => interrupt("unload");
    const block = (e: Event) => {
      const t = e.target as HTMLElement | null;
      // В IELTS Writing печатать можно, вставлять — нет.
      if (e.type !== "paste" && t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT") && e.type !== "copy" && e.type !== "cut") return;
      e.preventDefault();
    };
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pagehide", onHide);
    for (const ev of ["copy", "cut", "paste", "contextmenu"]) document.addEventListener(ev, block);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pagehide", onHide);
      for (const ev of ["copy", "cut", "paste", "contextmenu"]) document.removeEventListener(ev, block);
    };
  }, [mode, phase, interrupt]);

  // ───── Старт ─────
  async function start() {
    setError(null);
    if (mode === "hard") {
      if (!hardModeAvailable()) return setError("Хард-режим доступен только в браузере на компьютере.");
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        return setError("Не удалось включить полноэкранный режим. Разреши его в браузере и попробуй снова.");
      }
    }
    setPhase("starting");
    try {
      const res = await apiFetch("/api/mocks/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          exam, section, mode, seen: seenQuestions(), device: deviceInfo(), profileId: load().profileId ?? null,
          scope: scope.kind === "full" ? null : { part: scope.kind, topic: scope.kind === "topic" ? scope.topic : null, n: scope.kind === "passage" || scope.kind === "task" || scope.kind === "lpart" ? scope.n : null },
          ...(full ? { full } : {}),
        }),
      });
      const json = await res.json();
      if (res.status === 402 && (json.coins === "hard_mock" || json.coins === "writing_ai")) setCoinOffer(json.coins);
      if (!res.ok) throw new Error(
        json.error === "hard_desktop_only" ? "Хард-режим доступен только в браузере на компьютере."
          : json.error === "pro_required" ? "Этот режим доступен в Pro — или открой одну попытку за UniCoins."
          : json.error === "listening_audio_missing" ? "Записи для хард-режима Listening ещё готовятся. Пройди тест в лёгком режиме: его прочитает голос браузера."
          : "Не удалось начать мок.",
      );
      setCoinOffer(null);
      const att = json as AttemptPayload;
      const act: ActiveAttempt = {
        exam, section, mode, att, receivedAt: Date.now(), answers: {}, times: {}, flags: [], cur: 0,
        lightRemaining: att.durationSec, essays: section === "writing" ? { task1: "", task2: "" } : undefined,
        ...(section === "listening" ? { listen: { part: 0, pos: {} } } : {}),
        ...(full ? { full: { id: full, step: getFull(full)?.steps.findIndex((x) => x.section === section) ?? 0 } } : {}),
        ...(isPartial(scope) ? { scope } : {}),
      };
      persist(act);
      track("mock_start", { exam, section, mode, part: scope.kind });
      qStart.current = Date.now();
      finishing.current = false;
      setPhase("running");
    } catch (e) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setError(e instanceof Error ? e.message : "Ошибка");
      setPhase("rules");
    }
  }

  // ───── Сдача модуля ─────
  const submitModule = useCallback(async () => {
    const cur0 = aRef.current;
    if (!cur0 || phaseRef.current !== "running") return;
    const cur = trackTime(cur0);
    setPhase("submitting");
    try {
      if (cur.section === "writing") {
        finishing.current = true;
        const res = await apiFetch("/api/mocks/writing", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: cur.att.token, ...cur.essays }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error === "interrupted" ? "Попытка уже прервана." : "Не удалось отправить работу.");
        const w = cur.att.writing;
        const wr: WritingResult = { ...json, texts: cur.essays, ...(w ? { prompts: { task1: w.task1.prompt, task2: w.task2.prompt } } : {}) };
        saveResult(cur.att.attemptId, { kind: "writing", result: wr, finishedAt: new Date().toISOString(), mode: cur.mode });
        const fields = writingHistoryFields([wr.task1, wr.task2], isPartial(cur.scope) ? scopeLabel(cur.scope) : null);
        pushHistory({
          attemptId: cur.att.attemptId, exam: "ielts", section: "writing", mode: cur.mode, status: "completed", finishedAt: new Date().toISOString(),
          // Полный Writing — band (Task 2 весит вдвое больше), одно задание — часть и уровень (как в приложении).
          ...fields, ...(cur.full ? { fullId: cur.full.id } : {}),
        }, cur.att.taskIds ?? []);
        // Без оценки ИИ (Free) band нет — Overall полного IELTS посчитается по остальным секциям.
        if (cur.full) recordFullStep(cur.full.id, "writing", { status: "done", attemptId: cur.att.attemptId, band: fields.band ?? null });
        return done(cur.att.attemptId);
      }
      const res = await apiFetch("/api/mocks/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: cur.att.token, answers: cur.answers, times: cur.times, seen: seenQuestions() }),
      });
      const json = await res.json();
      if (res.status === 409 && json.error === "interrupted") {
        setViolation("unload");
        setPhase("interrupted");
        return;
      }
      if (!res.ok) throw new Error("Не удалось отправить ответы. Проверь интернет — ответы сохранены.");
      if (json.next) {
        const next: ActiveAttempt = {
          ...cur, att: { ...cur.att, ...json.next }, receivedAt: Date.now(), answers: {}, times: {}, flags: [], cur: 0,
          lightRemaining: json.next.durationSec,
        };
        persist(next);
        qStart.current = Date.now();
        setReviewing(false);
        setNotice(`Модуль ${cur.att.module} сдан. Модуль ${json.next.module} начался — время пошло.`);
        setTimeout(() => setNotice(null), 6000);
        setPhase("running");
        return;
      }
      finishing.current = true;
      const r = json.result as MockResult;
      saveResult(r.attemptId, { kind: "test", result: r, finishedAt: new Date().toISOString() });
      pushHistory(
        {
          attemptId: r.attemptId, exam: r.exam, section: r.section as "math" | "rw" | "reading" | "listening", mode: r.mode, status: "completed",
          finishedAt: new Date().toISOString(), scoreLow: r.scoreLow, scoreHigh: r.scoreHigh, band: r.band, weakDomains: r.weakDomains,
          ...(r.scope && isPartial(r.scope) ? { part: scopeLabel(r.scope), raw: r.raw, level: r.level } : {}),
          ...(cur.full ? { fullId: cur.full.id } : {}),
        },
        r.review.map((x) => x.id),
      );
      if (cur.full) recordFullStep(cur.full.id, r.section as "rw" | "math" | "listening" | "reading", { status: "done", attemptId: r.attemptId, low: r.scoreLow, high: r.scoreHigh, band: r.band ?? null });
      done(r.attemptId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
      setPhase("running");
      finishing.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist, trackTime]);

  function done(id: string) {
    if (a) track("mock_complete", { exam: a.exam, section: a.section, mode: a.mode });
    saveActive(null);
    clearMarks(id);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    // Секция полного мока — назад к полному моку (там следующая секция, перерыв или итог).
    router.push(full ? `/mocks/full?id=${full}` : `/mocks/result/${id}`);
  }

  // Напоминания о времени: один раз на 5 минутах и на последней минуте (видны, даже если таймер скрыт).
  useEffect(() => {
    if (phase !== "running" || !a) { prevRemaining.current = null; return; }
    const prev = prevRemaining.current;
    prevRemaining.current = remaining;
    if (prev == null) return;
    const hit = crossedAlert(prev, remaining);
    if (!hit) return;
    setTimeAlert(hit === 300 ? "Осталось 5 минут" : "Осталась последняя минута");
    const t = setTimeout(() => setTimeAlert(null), 5000);
    return () => clearTimeout(t);
  }, [phase, a, remaining]);

  // Время вышло → модуль завершается автоматически.
  useEffect(() => {
    if (phase === "running" && a && remaining <= 0) submitModule();
  }, [phase, a, remaining, submitModule]);

  async function reviewInterrupted() {
    const cur = aRef.current;
    if (!cur) return;
    saveActive(null);
    let review: MockResult["review"] | undefined;
    let transcripts: MockResult["transcripts"] | undefined;
    if (cur.section !== "writing") {
      const res = await fetch("/api/mocks/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: cur.att.token, answers: cur.answers }),
      }).catch(() => null);
      if (res?.ok) ({ review, transcripts } = await res.json());
    }
    saveResult(cur.att.attemptId, { kind: "interrupted", attemptId: cur.att.attemptId, exam: cur.exam, section: cur.section, review, transcripts, finishedAt: new Date().toISOString() });
    router.push(`/mocks/result/${cur.att.attemptId}`);
  }

  function newAttempt() {
    saveActive(null);
    setA(null);
    setViolation(null);
    finishing.current = false;
    setPhase("rules");
  }

  // ───── Обновление ответов ─────
  const setAnswer = (qid: string, v: string) => {
    const cur = aRef.current;
    if (cur) persist({ ...cur, answers: { ...cur.answers, [qid]: v } });
  };
  const goTo = (i: number) => {
    const cur = aRef.current;
    if (!cur) return;
    persist({ ...trackTime(cur), cur: Math.max(0, Math.min(cur.att.questions.length - 1, i)) });
    setReviewing(false);
  };
  const toggleFlag = (qid: string) => {
    const cur = aRef.current;
    if (!cur) return;
    persist({ ...cur, flags: cur.flags.includes(qid) ? cur.flags.filter((f) => f !== qid) : [...cur.flags, qid] });
  };
  const setStruck = (qid: string, letters: string[], answer?: string) => {
    const cur = aRef.current;
    if (!cur) return;
    persist({
      ...cur,
      struck: { ...(cur.struck ?? {}), [qid]: letters },
      ...(answer !== undefined ? { answers: { ...cur.answers, [qid]: answer } } : {}),
    });
  };
  const openReview = () => {
    const cur = aRef.current;
    if (cur) persist(trackTime(cur));
    setReviewing(true);
    window.scrollTo({ top: 0 });
  };
  const setListen = (l: ListenState) => {
    const cur = aRef.current;
    if (cur) persist({ ...cur, listen: l });
  };
  const setEssay = (task: "task1" | "task2", text: string) => {
    const cur = aRef.current;
    if (cur) persist({ ...cur, essays: { ...(cur.essays ?? { task1: "", task2: "" }), [task]: text } });
  };

  // ───── Экраны ─────
  if (phase === "rules" || phase === "starting") {
    return <Rules exam={exam} section={section} mode={mode} scope={scope} canHard={canHard} error={error} busy={phase === "starting"} onStart={start} coinOffer={coinOffer} full={full} />;
  }

  if (phase === "interrupted") {
    return <Interrupted a={a} violation={violation} at={violationAt} onNew={newAttempt} onReview={reviewInterrupted} full={full} />;
  }

  if (!a) return null;
  const isWriting = section === "writing";
  const qids = a.att.questions.map((q) => q.id);
  const stats = moduleStats(qids, a.answers, a.flags);
  const moreModules = exam === "sat" && a.att.module < a.att.totalModules;
  const counts = { task1: wordCount(a.essays?.task1 ?? ""), task2: wordCount(a.essays?.task2 ?? "") };
  const onlyTask = a.scope?.kind === "task" ? (a.scope.n === 1 ? "task1" : "task2") : undefined;
  const short = isWriting && a.att.writing ? writingShortfall(counts, { task1: a.att.writing.task1.minWords, task2: a.att.writing.task2.minWords }, onlyTask) : [];
  const finishLabel = isWriting ? "Сдать работу" : moreModules ? "Завершить модуль" : "Сдать тест";

  return (
    <div className={mode === "hard" ? "no-select min-h-screen bg-bg" : "min-h-screen bg-bg"}>
      <ExamBar
        title={SECTION_TITLE[section]}
        module={exam === "sat" ? { n: a.att.module, of: a.att.totalModules } : undefined}
        hard={mode === "hard"}
        remaining={remaining}
        hideTimer={hideTimer}
        onToggleTimer={() => setHideTimer((x) => !x)}
        paused={paused}
        onPause={mode === "light" ? () => setPaused(!paused) : undefined}
        progress={isWriting ? undefined : { done: stats.answered, total: stats.total, label: "Отвечено" }}
        submitLabel={reviewing ? "К вопросам" : isWriting ? "Сдать работу" : "Проверить и сдать"}
        submitting={phase === "submitting"}
        submittingLabel={isWriting ? "ИИ оценивает… до минуты" : "Отправляем…"}
        onSubmit={() => (reviewing ? setReviewing(false) : openReview())}
      />

      {notice && (
        <div role="status" className="border-b border-primary-soft-2 bg-primary-soft">
          <p className="mx-auto flex max-w-[1400px] items-center gap-2 px-4 py-2.5 text-sm font-semibold text-primary-ink sm:px-6"><I.Check size={16} />{notice}</p>
        </div>
      )}
      {error && <div className="bg-red-soft px-4 py-2.5 text-sm font-semibold text-red sm:px-7">{error}</div>}
      {timeAlert && (
        <div role="status" className="fixed left-1/2 top-[84px] z-50 -translate-x-1/2 rounded-2xl bg-orange-strong px-5 py-3 text-[15px] font-extrabold text-white shadow-2xl">
          <span className="flex items-center gap-2"><I.Timer size={18} />{timeAlert}</span>
        </div>
      )}

      {paused ? (
        <div className="mx-auto mt-16 max-w-md p-6 text-center">
          <div className="card space-y-4">
            <h2 className="text-xl font-extrabold">Пауза</h2>
            <p className="text-body">Таймер остановлен. Вопросы скрыты, пока пауза включена.</p>
            <button className="btn-primary" onClick={() => setPaused(false)}>Продолжить</button>
          </div>
        </div>
      ) : reviewing && isWriting ? (
        <WritingReview
          counts={counts}
          writing={a.att.writing!}
          only={onlyTask}
          short={short}
          busy={phase === "submitting"}
          onBack={() => setReviewing(false)}
          onFinish={submitModule}
        />
      ) : reviewing ? (
        <ReviewScreen
          title={`${SECTION_TITLE[section]}${exam === "sat" ? ` · модуль ${a.att.module} из ${a.att.totalModules}` : ""}`}
          list={stats.list}
          cur={a.cur}
          unanswered={stats.unanswered}
          flagged={stats.flagged}
          firstOpen={stats.firstOpen}
          groups={
            section === "reading" ? (a.att.passages ?? []).map((p, i) => ({ label: `Часть ${i + 1}`, from: a.att.questions.findIndex((q) => q.passageId === p.id) }))
              : section === "listening" ? (a.att.listening?.parts ?? []).map((p) => ({ label: `Part ${p.n}`, from: a.att.questions.findIndex((q) => q.passageId === p.id) }))
              : undefined
          }
          note={moreModules ? "После завершения к этому модулю вернуться нельзя: модуль 2 начнётся сразу, со своим временем." : "После сдачи ответы изменить нельзя — откроется результат и разбор."}
          finishLabel={finishLabel}
          busy={phase === "submitting"}
          onGo={goTo}
          onBack={() => setReviewing(false)}
          onFinish={submitModule}
        />
      ) : section === "listening" && a.att.listening ? (
        <ListeningView a={a} hard={mode === "hard"} setAnswer={setAnswer} goTo={goTo} toggleFlag={toggleFlag} onReview={openReview} setListen={setListen} onAutoFinish={submitModule} />
      ) : section === "reading" ? (
        <ReadingView a={a} setAnswer={setAnswer} goTo={goTo} toggleFlag={toggleFlag} onReview={openReview} light={mode === "light"} />
      ) : isWriting ? (
        <WritingView a={a} setEssay={setEssay} hard={mode === "hard"} only={onlyTask} />
      ) : (
        <SatView a={a} setAnswer={setAnswer} setStruck={setStruck} goTo={goTo} toggleFlag={toggleFlag} onReview={openReview} />
      )}
    </div>
  );
}

function WritingReview(props: {
  counts: { task1: number; task2: number };
  writing: NonNullable<ActiveAttempt["att"]["writing"]>;
  only?: "task1" | "task2";
  short: { task: string; words: number; min: number }[];
  busy: boolean;
  onBack: () => void;
  onFinish: () => void;
}) {
  const tasks = props.only ? [props.only] : (["task1", "task2"] as const);
  return (
    <main className="mx-auto max-w-[760px] px-4 pb-16 pt-8 sm:px-6">
      <div className="rounded-[28px] border border-line bg-surface p-6 sm:p-9">
        <div className="eyebrow">Проверка перед сдачей</div>
        <h1 className="mt-2 text-[28px] font-extrabold tracking-tight">Сдать работу на оценку?</h1>
        <ul className="mt-6 space-y-3">
          {tasks.map((k) => {
            const ok = props.counts[k] >= props.writing[k].minWords;
            return (
              <li key={k} className={`flex items-center justify-between gap-3 rounded-2xl border-[1.5px] px-4 py-3 ${ok ? "border-green/40 bg-green-soft" : "border-orange/50 bg-orange-soft"}`}>
                <span className="flex items-center gap-2 font-bold">{ok ? <I.Check size={18} className="text-green" /> : <I.Warn size={18} className="text-orange-ink" />}{props.writing[k].title}</span>
                <span className="text-sm font-semibold tabular-nums">{`${props.counts[k]} слов · минимум ${props.writing[k].minWords}`}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-sm leading-relaxed text-body">
          {props.short.length
            ? "Работа короче минимума — на экзамене за это снижают балл по критерию Task Achievement / Response. Если есть время, лучше дописать."
            : "Оценка займёт до минуты: ИИ проверит по 4 критериям IELTS и покажет цитаты из твоего текста."}
        </p>
        <div className="mt-7 flex flex-wrap gap-2.5">
          <button className="btn-secondary" onClick={props.onBack} disabled={props.busy}><I.ChevronLeft size={18} /> Вернуться к тексту</button>
          <button className="btn-primary sm:ml-auto" onClick={props.onFinish} disabled={props.busy}>{props.busy ? "ИИ оценивает… до минуты" : "Сдать работу"}</button>
        </div>
      </div>
    </main>
  );
}

function Interrupted({ a, violation, at, onNew, onReview, full }: { a: ActiveAttempt | null; violation: Violation | null; at: Date | null; onNew: () => void; onReview: () => void; full?: string }) {
  const answered = a ? Object.values(a.answers).filter((v) => (v ?? "").trim() !== "").length : 0;
  const essay = a?.section === "writing";
  return (
    <div className="flex min-h-screen items-center justify-center bg-[rgba(14,26,58,.72)] p-6">
      <div role="alertdialog" aria-labelledby="stopT" className="w-full max-w-[520px] rounded-[28px] bg-surface p-8 sm:p-10">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-soft">
          <I.Shield size={28} className="text-orange-ink" />
        </div>
        <h2 id="stopT" className="mt-5 text-[28px] font-extrabold tracking-tight">Попытка прервана</h2>
        <p className="mt-2 text-base leading-relaxed text-body">
          {violation ? VIOLATION_TEXT[violation] : ""}
          {at ? ` Это случилось в ${at.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}.` : ""} В хард-режиме это завершает попытку — балл не засчитан.
        </p>
        <div className="mt-5 rounded-2xl bg-line-3 px-4 py-3 text-sm leading-relaxed text-body">
          <b className="text-ink">Что сохранилось:</b>{" "}
          {essay ? "текст работы на этом устройстве — его можно посмотреть в разборе." : answered ? `ответы на ${answered} ${answered % 10 === 1 && answered % 100 !== 11 ? "вопрос" : answered % 10 >= 2 && answered % 10 <= 4 && (answered % 100 < 12 || answered % 100 > 14) ? "вопроса" : "вопросов"} — в разборе видно, где ошибся.` : "ответов не было — разбор покажет вопросы с решениями."}
        </div>
        <div className="mt-4 text-sm leading-relaxed text-body">
          <b className="text-ink">Чтобы в следующий раз дойти до конца:</b>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>включи «Не беспокоить» — всплывающее уведомление тоже уводит фокус с окна;</li>
            <li>закрой мессенджеры и лишние вкладки до старта;</li>
            <li>подключи зарядку и не сворачивай окно до конца модуля.</li>
          </ul>
        </div>
        <div className="mt-7 flex flex-wrap gap-2.5">
          <button className="btn-primary" onClick={onReview}>Разбор ответов</button>
          {full ? (
            <Link href={`/mocks/full?id=${full}`} className="btn-secondary">К полному моку</Link>
          ) : (
            <button className="btn-secondary" onClick={onNew}>Новая попытка</button>
          )}
          <Link href="/mocks" className="btn-secondary">К мокам</Link>
        </div>
      </div>
    </div>
  );
}

const PREP = [
  "Закрой мессенджеры и лишние вкладки",
  "Включи «Не беспокоить» на компьютере и телефоне",
  "Подключи зарядку, положи рядом бумагу и ручку",
];

function Rules(props: { exam: Exam; section: Section; mode: Mode; scope: MockScope; canHard: boolean; error: string | null; busy: boolean; onStart: () => void; coinOffer: "hard_mock" | "writing_ai" | null; full?: string }) {
  const { section, mode, scope } = props;
  const hard = mode === "hard";
  const [agree, setAgree] = useState(false);
  const partSpec =
    scope.kind === "module" ? "Только первый модуль: 35 минут на Math, 32 — на Reading & Writing." :
    scope.kind === "topic" ? (section === "reading" ? "Вопросы одного типа из разных текстов, около 20 минут." : "10 вопросов одной темы — от простых к сложным.") :
    scope.kind === "passage" ? "Один текст и его вопросы (около 13), 20 минут." :
    scope.kind === "task" ? (scope.n === 1 ? "Только Task 1: описание диаграммы, от 150 слов, 20 минут." : "Только Task 2: эссе, от 250 слов, 40 минут.") :
    scope.kind === "lpart" ? `Только Part ${scope.n}: 10 вопросов, запись 4–8 минут.` : null;
  // Скобки обязательны: без них «partSpec ?? section === …» превращалось в условие, и у любой части показывался текст про Math.
  const spec = partSpec ?? (
    section === "math" ? "2 адаптивных модуля по 22 вопроса, 35 минут на модуль." :
    section === "rw" ? "2 адаптивных модуля по 27 вопросов, 32 минуты на модуль." :
    section === "reading" ? "3 текста, 40 вопросов, 60 минут." :
    section === "listening" ? "4 части записи, 40 вопросов, около 30 минут и 2 минуты на проверку." :
    "Task 1 (от 150 слов) и Task 2 (от 250 слов), 60 минут на обе части.");
  const facts: [string, string][] = scope.kind !== "full" ? [] :
    section === "math" ? [["2", "модуля"], ["44", "вопроса"], ["70", "минут"]] :
    section === "rw" ? [["2", "модуля"], ["54", "вопроса"], ["64", "минуты"]] :
    section === "reading" ? [["3", "текста"], ["40", "вопросов"], ["60", "минут"]] :
    section === "listening" ? [["4", "части"], ["40", "вопросов"], ["≈30", "минут"]] :
    [["2", "задания"], ["400+", "слов"], ["60", "минут"]];
  const rules: { icon: React.ReactNode; text: React.ReactNode }[] = hard
    ? [
        { icon: <I.Timer size={18} />, text: "Жёсткий таймер на сервере: перезагрузка не сбрасывает время, паузы нет." },
        ...(section === "listening" ? [{ icon: <I.Headphones size={18} />, text: "Запись звучит один раз, все части подряд, без паузы и перемотки — как на экзамене. В конце 2 минуты на проверку (как на компьютерном IELTS)." }] : []),
        { icon: <I.Expand size={18} />, text: "Тест идёт в полном экране." },
        { icon: <I.Shield size={18} />, text: <b className="text-ink">Выход из полного экрана, другая вкладка, сворачивание или закрытие окна сразу завершают попытку без балла.</b> },
        { icon: <I.Copy size={18} />, text: "Копирование, вставка и правый клик отключены." },
        { icon: <I.Chart size={18} />, text: "Разбор — после сдачи. Результат идёт в силу профиля с пометкой «по моку»." },
      ]
    : [
        { icon: <I.Timer size={18} />, text: "Мягкий таймер: можно поставить паузу." },
        section === "listening"
          ? { icon: <I.Headphones size={18} />, text: "Запись можно ставить на паузу, перематывать и переслушивать любую часть." }
          : { icon: <I.Spark size={18} />, text: "Подсказка и проверка ответа — прямо во время мока." },
        { icon: <I.Globe size={18} />, text: "Работает на телефоне и в Telegram." },
        { icon: <I.Chart size={18} />, text: "Балл тренировочный и в профиль не идёт." },
      ];
  const blocked = props.busy || (hard && (!props.canHard || !agree));
  return (
    <div className="min-h-screen bg-bg px-4 py-6 sm:py-8">
      <div className="mx-auto max-w-[920px] space-y-4">
        <BackLink href={props.full ? `/mocks/full?id=${props.full}` : "/mocks"} label={props.full ? "К полному моку" : "К мокам"} />
        {props.full && <FullStepNote id={props.full} section={section} />}
        <div className="rounded-[28px] border border-line bg-surface">
          <div className={`rounded-t-[27px] px-6 py-6 sm:px-9 ${hard ? "bg-inv text-white" : "bg-primary-soft"}`}>
            <div className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-extrabold uppercase tracking-[0.1em] ${hard ? "bg-orange-strong text-white" : "bg-surface text-primary-ink"}`}>
              {hard && <I.Lock size={13} />}{hard ? "Хард-режим" : "Лёгкий режим"}
            </div>
            <h1 className="mt-3 text-[28px] font-extrabold tracking-tight sm:text-[34px]">{SECTION_TITLE[section]}{isPartial(scope) ? ` · ${scopeLabel(scope)}` : ""}</h1>
            <p className={`mt-2 text-[16px] ${hard ? "text-navy-text" : "text-body"}`}>{spec}</p>
            {facts.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2.5">
                {facts.map(([v, l]) => (
                  <span key={l} className={`inline-flex items-baseline gap-1.5 rounded-xl px-3.5 py-2 ${hard ? "bg-white/10" : "bg-surface"}`}>
                    <b className="text-[20px] font-extrabold tabular-nums">{v}</b><span className="text-sm font-semibold opacity-80">{l}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className={`grid gap-7 px-6 py-6 sm:px-9 ${hard ? "lg:grid-cols-[1.25fr_1fr]" : ""}`}>
            <div className="space-y-4">
              {isPartial(scope) && <p className="rounded-xl bg-line-3 px-4 py-3 text-sm text-body">Это часть мока: в результате — уровень 1–9 по этой части, сколько верно и разбор по темам. Это ориентир, а не балл экзамена; в профиль и графики не идёт.</p>}
              {props.exam === "sat" && scope.kind === "full" && (
                <p className="text-[15px] leading-relaxed text-body">Второй модуль собирается по результату первого: лёгкая или сложная ветка. Внутри модуля можно возвращаться к вопросам, ставить флажок и зачёркивать варианты; к прошлому модулю — нельзя.</p>
              )}
              <ul className="space-y-2.5">
                {rules.map((r, i) => (
                  <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-body">
                    <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-line-3 text-ink">{r.icon}</span>
                    <span className="pt-1">{r.text}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted">Балл мока — примерная оценка диапазоном, а не официальный результат.</p>
            </div>

            {hard && (
              <div className="space-y-4 rounded-2xl border border-line bg-line-3/60 p-5">
                <div className="font-extrabold">Перед стартом</div>
                <ul className="space-y-2.5">
                  {PREP.map((t) => (
                    <li key={t} className="flex gap-2.5 text-sm leading-relaxed text-body"><I.Check size={17} className="mt-0.5 flex-none text-green" />{t}</li>
                  ))}
                </ul>
                <p className="text-[13px] leading-relaxed text-muted">Честно: хард-режим не видит телефон в руках, второе устройство и скриншоты. Это тренировка самодисциплины, а не прокторинг.</p>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border-[1.5px] border-line bg-surface p-3.5 text-sm font-semibold">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[var(--primary)]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                  Понимаю: выход из полного экрана или из окна завершит попытку без балла
                </label>
              </div>
            )}
          </div>

          {/* Кнопки прилипают к низу окна: «Начать» видно сразу, даже если правила не влезли в экран. */}
          <div className="sticky bottom-0 z-10 rounded-b-[27px] border-t border-line bg-surface/95 px-6 py-4 sm:px-9">
            {hard && !props.canHard && (
              <p className="mb-4 rounded-xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange-ink-2">Хард-режим доступен только в браузере на компьютере. На телефоне и в Telegram пройди мок в лёгком режиме.</p>
            )}
            {props.error && <p className="mb-4 rounded-xl bg-red-soft px-4 py-3 text-sm font-semibold text-red">{props.error}</p>}
            {props.coinOffer && <div className="mb-4 flex justify-center"><CoinUnlockButton item={props.coinOffer} onUnlocked={props.onStart} /></div>}
            <div className="flex flex-wrap items-center gap-2.5">
              <button className="btn-primary" disabled={blocked} onClick={props.onStart}>
                {props.busy ? "Готовим вопросы…" : hard ? <><I.Expand size={18} /> Войти в полный экран и начать</> : "Начать мок"}
              </button>
              <Link href={props.full ? `/mocks/full?id=${props.full}` : "/mocks"} className="btn-secondary">Отмена</Link>
              {hard && !agree && props.canHard && <span className="text-[13px] text-muted">Отметь, что правила понятны</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Секция полного мока: какая по счёту и что дальше. */
function FullStepNote({ id, section }: { id: string; section: Section }) {
  const [f, setF] = useState<ReturnType<typeof getFull>>(null);
  useEffect(() => setF(getFull(id)), [id]);
  if (!f) return null;
  const i = f.steps.findIndex((s) => s.section === section);
  const next = f.steps[i + 1];
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm font-semibold text-primary-ink">
      <I.Grid size={16} />
      {`${FULL_TITLE[f.kind]}: секция ${i + 1} из ${f.steps.length}.${next ? ` Дальше — ${STEP_TITLE[next.section]}${f.kind === "sat" && section === "rw" ? " после перерыва 10 минут" : ""}.` : " Это последняя секция."}`}
    </p>
  );
}
