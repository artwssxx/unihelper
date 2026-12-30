"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import InterviewProgress from "@/components/interview/InterviewProgress";
import InterviewResultView from "@/components/interview/InterviewResultView";
import PageHeader from "@/components/ui/PageHeader";
import { track } from "@/lib/analytics";
import { toWav16k } from "@/lib/audio";
import { apiFetch } from "@/lib/auth";
import { update, useStore } from "@/lib/clientStore";
import { fmtOf } from "@/lib/format";
import {
  ANSWER_SEC, buildInterview, fallbackFollowUp, interviewTarget, MAX_FOLLOWUPS, suggestKind,
  type InterviewItem, type InterviewKind, type InterviewLang, type InterviewResult,
} from "@/lib/interview";
import { KIND_LABEL, KIND_LANGS, LANG_LABEL, TOPIC_LABEL } from "@/lib/interviewBank";
import { cleanInterview, compareInterview, interviewAttemptFrom } from "@/lib/interviewHistory";
import { useContent } from "@/lib/useContent";

// Симулятор интервью: интервьюер (синтез речи браузера) задаёт 7 вопросов по типу интервью и профилю ученика,
// ответ записывается и переводится в текст на сервере (общий путь с IELTS Speaking, аудио не хранится), после
// ответа может прозвучать один уточняющий вопрос. Без микрофона — ответы текстом. В конце — оценка по критериям.

type Ans = { status: "processing" | "done" | "error"; transcript: string; durationSec: number; confidence: number | null; longPauses: number | null; typed: boolean };
type Phase = "intro" | "run" | "review" | "result";

const KIND_SUB: Record<InterviewKind, string> = {
  uni: "Разговор с выпускником или приёмной комиссией: о тебе, интересах и выборе вуза.",
  gks: "Мотивация, план учёбы, корейский язык и вклад после учёбы.",
  scholarship: "Комиссия: мотивация, достижения, планы и польза для Узбекистана.",
  local: "Собеседование в вуз Узбекистана — на русском, узбекском или английском.",
};
const SPEECH_LANG: Record<InterviewLang, string> = { en: "en-GB", ru: "ru-RU", uz: "uz-UZ" };
const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Голос для языка интервью; для узбекского и русского — только свой голос (чужой исказит вопрос). */
function voiceFor(lang: InterviewLang): SpeechSynthesisVoice | null {
  const vs = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
  if (lang === "en") return vs.find((v) => v.lang === "en-GB") ?? vs.find((v) => v.lang.startsWith("en")) ?? null;
  return vs.find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
}

export default function InterviewPage() {
  const store = useStore();
  const { programs } = useContent();
  const mine = useMemo(() => {
    const pool = [...programs, ...(store?.customUnis ?? [])];
    return (store?.myPrograms ?? []).map((id) => pool.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [programs, store?.customUnis, store?.myPrograms]);
  const suggested = suggestKind(mine);
  const [picked, setPicked] = useState<InterviewKind | null>(null);
  const kind = picked ?? suggested;
  const [pickedLang, setLang] = useState<InterviewLang>("ru");
  const lang: InterviewLang = KIND_LANGS[kind].includes(pickedLang) ? pickedLang : KIND_LANGS[kind][0];
  const vars = useMemo(() => interviewTarget({ profile: store?.profile, mine, kind, lang }), [store?.profile, mine, kind, lang]);

  const [phase, setPhase] = useState<Phase>("intro");
  const [items, setItems] = useState<InterviewItem[]>([]);
  const [step, setStep] = useState(0);
  const [typedMode, setTypedMode] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceOk, setVoiceOk] = useState(true);
  // Сайт внутри приложения или мини-приложения Telegram (флаги data-app / data-tg): микрофон там может быть недоступен.
  const [inApp] = useState(() => typeof document !== "undefined" && (document.documentElement.hasAttribute("data-app") || document.documentElement.hasAttribute("data-tg")));
  const [micError, setMicError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Ans>>({});
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<InterviewResult | null>(null);
  const [compare, setCompare] = useState<ReturnType<typeof compareInterview> | null>(null);
  const [busy, setBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [limited, setLimited] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const asked = useRef(0);
  // Параметры текущего интервью (тип, язык, подстановки) — фиксируются на старте.
  const run = useRef<{ kind: InterviewKind; lang: InterviewLang; vars: typeof vars }>({ kind, lang, vars });

  // Есть ли в браузере голос для языка интервью (список голосов приходит не сразу).
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return setVoiceOk(false);
    const check = () => setVoiceOk(lang === "en" || Boolean(voiceFor(lang)));
    check();
    speechSynthesis.addEventListener?.("voiceschanged", check);
    return () => speechSynthesis.removeEventListener?.("voiceschanged", check);
  }, [lang]);
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);

  async function start(typed: boolean) {
    setMicError(null);
    if (!typed) {
      try {
        streamRef.current ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        setMicError(inApp
          ? "Приложение не получило доступ к микрофону. Отвечай текстом или открой unihelper.net в браузере."
          : "Нет доступа к микрофону. Разреши его в браузере или отвечай текстом.");
        return;
      }
    }
    run.current = { kind, lang, vars };
    setTypedMode(typed);
    setItems(buildInterview(kind, lang, vars, Math.random, store?.seenQuestions ?? []));
    asked.current = 0;
    setStep(0);
    setAnswers({});
    setResult(null);
    setCompare(null);
    setLimited(false);
    setPhase("run");
    track("interview_start", { kind, typed });
  }

  const transcribe = useCallback(async (q: InterviewItem, blob: Blob): Promise<Ans> => {
    try {
      const { wav, durationSec } = await toWav16k(blob);
      const form = new FormData();
      form.append("qid", q.id);
      form.append("lang", run.current.lang);
      form.append("audio", wav, "answer.wav");
      const res = await apiFetch("/api/mocks/speaking/transcribe", { method: "POST", body: form });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "stt");
      // Служебные метки распознавания («<noise>») — не речь ученика.
      const text = String(j.text ?? "").replace(/<[^<>]{1,20}>/g, " ").replace(/\s+/g, " ").trim();
      return { status: "done", transcript: text, durationSec: j.durationSec ?? durationSec, confidence: j.confidence ?? null, longPauses: j.longPauses ?? null, typed: false };
    } catch {
      return { status: "error", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false };
    }
  }, []);

  /** Уточняющий вопрос: ИИ по ответу или из банка; сеть упала — из банка прямо здесь. */
  async function followUpFor(q: InterviewItem, answer: string): Promise<string | null> {
    const { kind: k, lang: l, vars: v } = run.current;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15_000);
    try {
      const res = await apiFetch("/api/interview/followup", {
        method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ kind: k, lang: l, qid: q.id, answer, asked: asked.current, vars: v }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "fu");
      return typeof j.question === "string" ? j.question : null;
    } catch {
      return fallbackFollowUp(q.id, l, answer, asked.current);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Следующий вопрос; уточняющий встаёт сразу после текущего. Пока интервьюер «думает», список не меняется. */
  function advance(extra: InterviewItem | null) {
    const next = extra ? [...items.slice(0, step + 1), extra, ...items.slice(step + 1)] : items;
    if (extra) setItems(next);
    if (step + 1 >= next.length) setPhase("review");
    else setStep(step + 1);
  }

  /** Ответ готов: голосом — распознаём; если ещё можно уточнить — ждём текст и спрашиваем интервьюера. */
  async function onAnswer(q: InterviewItem, input: { blob: Blob } | { text: string; sec: number }) {
    const canAsk = !q.followUp && asked.current < MAX_FOLLOWUPS;
    if ("text" in input) {
      setAnswers((a) => ({ ...a, [q.id]: { status: "done", transcript: input.text, durationSec: input.sec, confidence: null, longPauses: null, typed: true } }));
      if (!canAsk) return advance(null);
      setThinking(true);
      const fu = await followUpFor(q, input.text);
      setThinking(false);
      if (fu) asked.current++;
      return advance(fu ? { id: `${q.id}~f`, topic: q.topic, text: fu, followUp: true } : null);
    }
    setAnswers((a) => ({ ...a, [q.id]: { status: "processing", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false } }));
    const job = transcribe(q, input.blob).then((ans) => {
      setAnswers((a) => ({ ...a, [q.id]: ans }));
      return ans;
    });
    // Уточнять уже нельзя — распознаём в фоне и сразу дальше.
    if (!canAsk) return advance(null);
    setThinking(true);
    const ans = await job;
    const fu = ans.status === "done" ? await followUpFor(q, ans.transcript) : null;
    setThinking(false);
    if (fu) asked.current++;
    advance(fu ? { id: `${q.id}~f`, topic: q.topic, text: fu, followUp: true } : null);
  }

  async function evaluate() {
    setBusy(true);
    setEvalError(null);
    const { kind: k, lang: l, vars: v } = run.current;
    const list = items.map((q) => {
      const a = answers[q.id];
      return { qid: q.id, question: q.followUp ? q.text : null, transcript: a?.transcript ?? "", durationSec: Math.min(200, a?.durationSec ?? 0), typed: a?.typed ?? typedMode, confidence: a?.confidence ?? null, longPauses: a?.longPauses ?? null };
    });
    const res = await apiFetch("/api/interview/evaluate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: k, lang: l, vars: v, answers: list }) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!j?.result) {
      setEvalError(res?.status === 401 ? "Оценка и история — после входа в аккаунт." : "Не удалось получить оценку. Проверь интернет и нажми ещё раз, не закрывая страницу.");
      return;
    }
    const r = j.result as InterviewResult;
    const attempt = interviewAttemptFrom(r, k, l, typeof j.attemptId === "string" ? j.attemptId : `iv${Date.now().toString(36)}`);
    setCompare(compareInterview(store?.interview, attempt.overall));
    setResult(r);
    setLimited(Boolean(j.limited));
    setPhase("result");
    track("interview_done", { kind: k, score: r.overall, source: r.source, typed: r.metrics.spoken === 0 });
    // В историю — только баллы (без записей и текста ответов); виденные вопросы — чтобы в следующий раз дать новые.
    update((s) => ({
      interview: cleanInterview([...(Array.isArray(s.interview) ? s.interview : []), attempt]),
      seenQuestions: [...new Set([...(s.seenQuestions ?? []), ...items.filter((q) => !q.followUp).map((q) => q.id)])].slice(-3000),
    }));
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  if (!store) return null;
  const q = items[step];
  const main = items.filter((x) => !x.followUp).length;
  const pending = items.filter((x) => answers[x.id]?.status === "processing").length;
  const failed = items.filter((x) => answers[x.id]?.status === "error").length;
  const target = [vars.major, vars.country, vars.uni ?? vars.scholarship].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      {phase === "intro" && (
        <>
          <PageHeader
            eyebrow={<span className="uppercase">Голосом или текстом · 15–20 минут</span>}
            title="Симулятор интервью"
            lead="Тренировка собеседования с вузом или стипендией: 7 вопросов, после ответа интервьюер может задать уточняющий. В конце — оценка по критериям и план, как построить ответы сильнее."
          />

          <section className="card space-y-4">
            <h2 className="m-0 text-lg font-extrabold">Какое интервью</h2>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Тип интервью">
              {(Object.keys(KIND_LABEL) as InterviewKind[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} data-on={kind === k} className="chip flex-col items-start gap-1" onClick={() => setPicked(k)}>
                  <span className="flex w-full flex-wrap items-center justify-between gap-2">
                    <b className="font-extrabold">{KIND_LABEL[k]}</b>
                    {k === suggested && mine.length > 0 && <span className="pill bg-primary-soft text-primary-ink">по твоему списку</span>}
                  </span>
                  <span className="text-sm font-normal text-body">{KIND_SUB[k]}</span>
                </button>
              ))}
            </div>
            {KIND_LANGS[kind].length > 1 && (
              <div>
                <div className="lbl uppercase">Язык интервью</div>
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Язык интервью">
                  {KIND_LANGS[kind].map((l) => (
                    <button key={l} type="button" role="radio" aria-checked={lang === l} data-on={lang === l} className="chip min-h-10 px-4 py-2 text-sm" onClick={() => setLang(l)}>
                      <span translate="no">{LANG_LABEL[l]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {target.length ? (
              <p className="text-sm text-body">Вопросы подстроены под тебя: <b translate="no">{target.join(" · ")}</b></p>
            ) : (
              <p className="text-sm text-body">Добавь направление в анкете и вузы в <Link href="/programs" className="font-bold text-primary">«Мой список»</Link> — вопросы будут про твой выбор.</p>
            )}
          </section>

          <section className="card space-y-3 text-sm text-body">
            <p className="flex gap-2"><I.Timer size={18} className="mt-0.5 flex-none text-primary" /> На ответ — до 2 минут. Отвечай как на настоящем собеседовании: прямой ответ, пример из жизни, вывод.</p>
            <p className="flex gap-2"><I.Lock size={18} className="mt-0.5 flex-none text-primary" /> Запись уходит только на распознавание речи и нигде не сохраняется. В истории остаются только баллы.</p>
            <p className="flex gap-2"><I.Spark size={18} className="mt-0.5 flex-none text-primary" /> ИИ не пишет ответы за тебя: он отмечает, что уже получилось, и даёт план, как построить ответ сильнее.</p>
            {inApp && <p className="flex gap-2"><I.Mic size={18} className="mt-0.5 flex-none text-primary" /> В приложении микрофон может не сработать — тогда отвечай текстом.</p>}
            <label className="flex items-center gap-3 font-semibold text-ink">
              <input type="checkbox" className="h-5 w-5 accent-[var(--pri)]" checked={voiceOn && voiceOk} disabled={!voiceOk} onChange={(e) => setVoiceOn(e.target.checked)} />
              Интервьюер читает вопросы вслух
            </label>
            {!voiceOk && <p className="text-xs text-muted">В этом браузере нет голоса для выбранного языка — вопросы будут только текстом.</p>}
          </section>
          {micError && <p className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red" role="alert">{micError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => start(false)}><I.Mic size={18} /> Начать голосом</button>
            <button type="button" className="btn-secondary" onClick={() => start(true)}><I.Keyboard size={18} /> Отвечать текстом</button>
          </div>
          <InterviewProgress />
        </>
      )}

      {phase === "run" && thinking && (
        <section className="card flex items-center gap-3" aria-live="polite">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-primary-soft text-primary" aria-hidden><I.Chat size={20} /></span>
          <p className="animate-pulse font-semibold text-muted">Интервьюер слушает ответ…</p>
        </section>
      )}

      {phase === "run" && !thinking && q && (
        <QuestionStep
          key={q.id}
          q={q}
          num={items.slice(0, step + 1).filter((x) => !x.followUp).length}
          total={main}
          lang={run.current.lang}
          typedMode={typedMode}
          voiceOn={voiceOn && voiceOk}
          stream={streamRef.current}
          onDone={(input) => onAnswer(q, input)}
        />
      )}

      {phase === "review" && (
        <>
          <PageHeader title="Твои ответы" lead={pending ? `Распознаём речь: осталось ${pending}.` : "Проверь, что ответы распознаны, и получи оценку."} />
          <ol className="space-y-2">
            {items.map((x) => {
              const a = answers[x.id];
              return (
                <li key={x.id} className="card space-y-1 py-4">
                  <div className="lbl uppercase">{x.followUp ? "Уточняющий вопрос" : TOPIC_LABEL[x.topic]}</div>
                  <p className="font-semibold" translate="no">{x.text}</p>
                  {!a ? <p className="text-sm text-muted">Нет ответа</p>
                    : a.status === "processing" ? <p className="animate-pulse text-sm text-muted">Распознаём…</p>
                    : a.status === "error" || !a.transcript.trim() ? <TypeInstead failed={a.status === "error"} onSave={(t) => setAnswers((all) => ({ ...all, [x.id]: { ...a, status: "done", transcript: t, typed: true } }))} />
                    : <p className="whitespace-pre-line text-sm text-body" translate="no">{a.transcript || "(тишина)"}{!a.typed && a.durationSec ? <span className="text-muted"> · {fmtSec(a.durationSec)}</span> : null}</p>}
                </li>
              );
            })}
          </ol>
          {failed > 0 && <p className="text-sm text-body">Не все ответы удалось распознать — впиши их текстом или оцени остальные.</p>}
          {evalError && <p className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red" role="alert">{evalError}</p>}
          <button type="button" className="btn-primary" disabled={busy || pending > 0} onClick={evaluate}>{busy ? "Оцениваем…" : "Получить оценку"}</button>
        </>
      )}

      {phase === "result" && result && (
        <>
          <PageHeader eyebrow={<span className="uppercase">Результат интервью</span>} title={KIND_LABEL[run.current.kind]} />
          {limited && <p className="rounded-2xl bg-orange-soft px-4 py-3 text-sm font-semibold text-orange-ink-2">Оценки ИИ на сегодня закончились (5 в день) — разбор по правилам. Завтра снова будет разбор ИИ.</p>}
          <InterviewResultView r={result} items={items} answers={Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, a.transcript]))} compare={compare} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => { setResult(null); setPhase("intro"); }}>Пройти ещё раз</button>
            <Link href="/programs" className="btn-secondary">Мой список вузов</Link>
          </div>
          <InterviewProgress />
        </>
      )}
    </div>
  );
}

/** Один вопрос: интервьюер читает его, идёт запись с таймером (или ответ текстом). */
function QuestionStep({ q, num, total, lang, typedMode, voiceOn, stream, onDone }: {
  q: InterviewItem; num: number; total: number; lang: InterviewLang; typedMode: boolean; voiceOn: boolean; stream: MediaStream | null;
  onDone: (input: { blob: Blob } | { text: string; sec: number }) => void;
}) {
  const [stage, setStage] = useState<"asking" | "answering">("asking");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [text, setText] = useState("");
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const t0 = useRef(0);
  // Колбэк родителя меняется при каждом его обновлении — держим в ref, чтобы таймер записи не сбрасывался.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const say = useCallback((t: string) => new Promise<void>((resolve) => {
    if (!voiceOn || typeof speechSynthesis === "undefined") return resolve();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = SPEECH_LANG[lang];
    u.voice = voiceFor(lang);
    u.rate = 0.95;
    const end = () => resolve();
    u.onend = end;
    u.onerror = end;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setTimeout(end, 1500 + t.split(" ").length * 450);
  }), [voiceOn, lang]);

  const startAnswer = useCallback(() => {
    t0.current = Date.now();
    setElapsed(0);
    setStage("answering");
    if (typedMode || !stream || recRef.current) return;
    const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = () => done.current({ blob: new Blob(chunks.current, { type: rec.mimeType || "audio/webm" }) });
    rec.start(1000);
    recRef.current = rec;
  }, [typedMode, stream]);

  const stopRec = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  }, []);

  // Интервьюер задаёт вопрос, потом сразу ответ.
  useEffect(() => {
    let alive = true;
    say(q.text).then(() => alive && startAnswer());
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Таймер ответа: голосом — жёсткий предел, текстом — только подсказка.
  useEffect(() => {
    if (stage !== "answering") return;
    const id = setInterval(() => {
      const s = (Date.now() - t0.current) / 1000;
      setElapsed(s);
      if (!typedMode && s >= ANSWER_SEC.max) {
        clearInterval(id);
        stopRec();
      }
    }, 250);
    return () => clearInterval(id);
  }, [stage, typedMode, stopRec]);

  // Уровень сигнала микрофона: видно, что запись идёт.
  useEffect(() => {
    if (stage !== "answering" || !stream || typedMode) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const id = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
    }, 120);
    return () => {
      clearInterval(id);
      ctx.close().catch(() => {});
    };
  }, [stage, stream, typedMode]);

  const enough = elapsed >= ANSWER_SEC.target;
  const over = typedMode && elapsed > ANSWER_SEC.max;

  return (
    <section className="card space-y-5">
      <div className="flex items-center justify-between gap-3 text-xs font-extrabold tracking-[0.12em] text-muted">
        <span className="uppercase">{q.followUp ? "Уточняющий вопрос" : TOPIC_LABEL[q.topic]}</span>
        <span className="whitespace-nowrap">{`Вопрос ${fmtOf(num, total)}`}</span>
      </div>
      <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${(num / total) * 100}%` }} /></div>

      <div className="flex gap-3">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-primary-soft text-primary" aria-hidden><I.Chat size={20} /></span>
        <div className="min-w-0 space-y-2">
          <div className="lbl uppercase">Интервьюер</div>
          <p className="text-xl font-extrabold leading-snug" translate="no" lang={lang}>{q.text}</p>
          {voiceOn && <button type="button" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-primary" onClick={() => say(q.text)}><I.Undo size={16} /> Повторить вопрос вслух</button>}
        </div>
      </div>

      {stage === "asking" && <p className="animate-pulse text-sm font-semibold text-muted">Интервьюер задаёт вопрос…</p>}

      {stage === "answering" && !typedMode && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 flex-none items-center justify-center rounded-full bg-red text-white" aria-hidden>
              <I.Mic size={20} />
              <span className="absolute inset-0 rounded-full border-2 border-red" style={{ transform: `scale(${1 + level * 0.6})`, opacity: 0.5 }} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold tabular-nums" role="timer">Ответ {fmtSec(elapsed)} <span className="font-semibold text-muted">из {fmtSec(ANSWER_SEC.max)}</span></p>
              <p className="text-xs text-muted">{enough ? "Хороший объём — можно заканчивать." : "Прямой ответ, пример из жизни, вывод."}</p>
            </div>
          </div>
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={stopRec}>Закончить ответ</button>
        </div>
      )}

      {stage === "answering" && typedMode && (
        <div className="space-y-3">
          <textarea className="input min-h-36" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={lang === "en" ? "Ответ по-английски" : lang === "uz" ? "Ответ по-узбекски" : "Ответ по-русски"} aria-label="Ответ текстом" lang={lang} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={`text-sm tabular-nums ${over ? "font-semibold text-orange-ink-2" : "text-muted"}`} role="timer">
              {over ? `Время ${fmtSec(elapsed)} — на интервью столько не говорят, сокращай` : `Время ${fmtSec(elapsed)} · лучше уложиться в ${fmtSec(ANSWER_SEC.max)}`}
            </span>
            <button type="button" className="btn-primary" disabled={!text.trim()} onClick={() => done.current({ text: text.trim(), sec: Math.round(elapsed) })}>Дальше</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Запись не распозналась или в ней тишина — можно вписать ответ текстом. */
function TypeInstead({ failed, onSave }: { failed: boolean; onSave: (t: string) => void }) {
  const [t, setT] = useState("");
  return (
    <div className="space-y-2">
      <p className={`text-sm font-semibold ${failed ? "text-red" : "text-muted"}`}>{failed ? "Не удалось распознать запись." : "В записи не слышно речи. Если ты отвечал — впиши ответ текстом."}</p>
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-0 flex-1 py-2" value={t} onChange={(e) => setT(e.target.value)} placeholder="Впиши, что ты ответил" aria-label="Ответ текстом" />
        <button type="button" className="btn-secondary py-2 text-sm" disabled={!t.trim()} onClick={() => onSave(t.trim())}>Сохранить</button>
      </div>
    </div>
  );
}
