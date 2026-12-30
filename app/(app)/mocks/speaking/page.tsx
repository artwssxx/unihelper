"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import SpeakingProgress from "@/components/speaking/SpeakingProgress";
import SpeakingResultView from "@/components/speaking/SpeakingResultView";
import PageHeader, { BackLink } from "@/components/ui/PageHeader";
import { fmtOf } from "@/lib/format";
import { track } from "@/lib/analytics";
import { toWav16k } from "@/lib/audio";
import { apiFetch } from "@/lib/auth";
import { update, useStore } from "@/lib/clientStore";
import { ANSWER_SEC, buildSpeakingTest, pickReadAloud, PREP_SEC, READ_ALOUD_SEC, type ReadAloud, type SpeakingQuestion, type SpeakingTest } from "@/lib/mocks/bank/ieltsSpeaking";
import type { SpeakingAnswer, SpeakingResult } from "@/lib/speaking";
import { cleanSpeaking, compareSpeaking, speakingAttemptFrom } from "@/lib/speakingHistory";
import { recordFullStep } from "@/lib/mocks/client";

// Мок IELTS Speaking голосом: вопросы читает «экзаменатор» (синтез речи браузера), ответ записывается,
// переводится в текст на сервере (аудио не хранится) и оценивается по 4 критериям. Без микрофона — ответы текстом.

type Ans = { status: "processing" | "done" | "error"; transcript: string; durationSec: number; confidence: number | null; longPauses: number | null; typed: boolean };
type Phase = "intro" | "run" | "read" | "review" | "result";

const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function pickVoice(): SpeechSynthesisVoice | null {
  const vs = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
  return vs.find((v) => v.lang === "en-GB") ?? vs.find((v) => v.lang.startsWith("en-")) ?? null;
}

export default function SpeakingMock() {
  const store = useStore();
  const [phase, setPhase] = useState<Phase>("intro");
  const [test, setTest] = useState<SpeakingTest | null>(null);
  const [step, setStep] = useState(0);
  const [typedMode, setTypedMode] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Ans>>({});
  const [result, setResult] = useState<SpeakingResult | null>(null);
  // Сравнение с историей до этой попытки: прошлый итог, прежний лучший, новый рекорд.
  const [compare, setCompare] = useState<ReturnType<typeof compareSpeaking> | null>(null);
  const [busy, setBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Запись Part 2 держим только в памяти браузера: ИИ прослушает её для оценки произношения.
  const part2Wav = useRef<Blob | null>(null);
  const [reading, setReading] = useState<ReadAloud | null>(null);
  const [readAns, setReadAns] = useState<{ status: "processing" | "done" | "error" | "skipped"; transcript: string; flagged?: { word: string; heard?: string | null; note?: string | null }[] } | null>(null);

  const steps: SpeakingQuestion[] = useMemo(() => (test ? [...test.part1, test.part2, ...test.part3] : []), [test]);
  // Последняя секция полного IELTS (?full=<id>): итог Speaking уходит в полный мок (lib/mocks/fullMock.ts).
  const [full, setFull] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("full");
    setFull(id && /^[0-9a-f-]{36}$/.test(id) ? id : null);
  }, []);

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
        setMicError("Нет доступа к микрофону. Разреши его в браузере или проходи с ответами текстом.");
        return;
      }
    }
    setTypedMode(typed);
    setTest(buildSpeakingTest(Math.random, new Set(store?.seenQuestions ?? [])));
    setReading(typed ? null : pickReadAloud(Math.random));
    setReadAns(null);
    part2Wav.current = null;
    setStep(0);
    setAnswers({});
    setPhase("run");
    track("speaking_start", { typed });
  }

  const upload = useCallback(async (q: SpeakingQuestion, blob: Blob) => {
    setAnswers((a) => ({ ...a, [q.id]: { status: "processing", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false } }));
    try {
      const { wav, durationSec } = await toWav16k(blob);
      if (q.part === 2 && wav.size <= 4_000_000) part2Wav.current = wav;
      const form = new FormData();
      form.append("qid", q.id);
      form.append("audio", wav, "answer.wav");
      const res = await apiFetch("/api/mocks/speaking/transcribe", { method: "POST", body: form });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "stt");
      setAnswers((a) => ({ ...a, [q.id]: { status: "done", transcript: j.text ?? "", durationSec: j.durationSec ?? durationSec, confidence: j.confidence ?? null, longPauses: j.longPauses ?? null, typed: false } }));
    } catch {
      setAnswers((a) => ({ ...a, [q.id]: { status: "error", transcript: "", durationSec: 0, confidence: null, longPauses: null, typed: false } }));
    }
  }, []);

  function next() {
    if (step + 1 < steps.length) setStep(step + 1);
    else setPhase(typedMode || !reading ? "review" : "read");
  }

  async function uploadReading(blob: Blob) {
    if (!reading) return;
    setReadAns({ status: "processing", transcript: "" });
    setPhase("review");
    try {
      const { wav } = await toWav16k(blob);
      const form = new FormData();
      form.append("qid", reading.id);
      form.append("audio", wav, "reading.wav");
      const res = await apiFetch("/api/mocks/speaking/transcribe", { method: "POST", body: form });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "stt");
      setReadAns({ status: "done", transcript: j.text ?? "", flagged: j.flagged ?? [] });
    } catch {
      setReadAns({ status: "error", transcript: "" });
    }
  }

  async function evaluate() {
    if (!test) return;
    setBusy(true);
    setEvalError(null);
    const list: SpeakingAnswer[] = steps.map((q) => {
      const a = answers[q.id];
      return { qid: q.id, part: q.part, transcript: a?.transcript ?? "", durationSec: a?.durationSec ?? 0, typed: a?.typed ?? typedMode, confidence: a?.confidence ?? null, longPauses: a?.longPauses ?? null };
    });
    const form = new FormData();
    form.append("data", JSON.stringify({ answers: list, read: reading && readAns?.status === "done" ? { qid: reading.id, transcript: readAns.transcript, flagged: readAns.flagged ?? [] } : null }));
    if (part2Wav.current && !typedMode) form.append("audio", part2Wav.current, "part2.wav");
    const res = await apiFetch("/api/mocks/speaking/evaluate", { method: "POST", body: form }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    // Нет результата — говорим об этом прямо: без оценки попытка в историю не попадает.
    if (!j?.result) {
      setEvalError(res?.status === 401 ? "Оценка и история попыток — после входа в аккаунт." : "Не удалось получить оценку. Проверь интернет и нажми ещё раз, не закрывая страницу.");
      return;
    }
    const r = j.result as SpeakingResult;
    const attempt = speakingAttemptFrom(r, test.part2.topic, typeof j.attemptId === "string" ? j.attemptId : `sp${Date.now().toString(36)}`);
    setCompare(compareSpeaking(store?.speaking, attempt.overall));
    setResult(r);
    setPhase("result");
    track("speaking_done", { band: r.overall, source: r.source });
    // В историю — только баллы (без расшифровок и аудио); синхронизация с аккаунтом — общая (lib/auth.tsx).
    update((s) => ({
      speaking: cleanSpeaking([...(Array.isArray(s.speaking) ? s.speaking : []), attempt]),
      seenQuestions: [...new Set([...(s.seenQuestions ?? []), ...steps.map((q) => q.id)])].slice(-3000),
    }));
    if (full) recordFullStep(full, "speaking", { status: "done", attemptId: attempt.id, band: attempt.overall });
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    part2Wav.current = null;
  }

  if (!store) return null;
  const q = steps[step];
  const pending = steps.filter((x) => answers[x.id]?.status === "processing").length + (readAns?.status === "processing" ? 1 : 0);
  const failed = steps.filter((x) => answers[x.id]?.status === "error");

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <BackLink href={full ? `/mocks/full?id=${full}` : "/mocks"} label={full ? "К полному моку" : "Моки"} />

      {phase === "intro" && (
        <>
          <PageHeader
            eyebrow={<span className="uppercase">Голосом · около 12 минут</span>}
            title="Мок IELTS Speaking"
            lead="Как на экзамене: Part 1 — вопросы о тебе, Part 2 — карточка (минута на подготовку и до двух минут речи), Part 3 — обсуждение. Экзаменатор читает вопросы вслух, ответы записываются и переводятся в текст."
          />
          <section className="card space-y-3 text-sm text-body">
            <p className="flex gap-2"><I.Mic size={18} className="mt-0.5 flex-none text-primary" /> Нужен микрофон и тихое место. Говори как с экзаменатором: развёрнуто, с примерами.</p>
            <p className="flex gap-2"><I.Lock size={18} className="mt-0.5 flex-none text-primary" /> Запись уходит только на распознавание речи и оценку произношения и нигде не сохраняется. В истории остаются только баллы.</p>
            <p className="flex gap-2"><I.Chart size={18} className="mt-0.5 flex-none text-primary" /> Оценка по 4 критериям IELTS — примерная. Произношение ИИ оценивает по звуку твоего ответа в Part 2, а в конце — 30 секунд чтения вслух: так видно, какие слова звучат непонятно.</p>
            <label className="flex items-center gap-3 font-semibold text-ink">
              <input type="checkbox" className="h-5 w-5 accent-[var(--pri)]" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} />
              Экзаменатор читает вопросы вслух
            </label>
          </section>
          {micError && <p className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red" role="alert">{micError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => start(false)}><I.Mic size={18} /> Начать голосом</button>
            <button type="button" className="btn-secondary" onClick={() => start(true)}>Отвечать текстом</button>
          </div>
          <SpeakingProgress />
        </>
      )}

      {phase === "run" && q && (
        <QuestionStep
          key={q.id}
          q={q}
          index={step}
          total={steps.length}
          typedMode={typedMode}
          voiceOn={voiceOn}
          stream={streamRef.current}
          onRecorded={(blob) => { upload(q, blob); next(); }}
          onTyped={(text) => { setAnswers((a) => ({ ...a, [q.id]: { status: "done", transcript: text, durationSec: 0, confidence: null, longPauses: null, typed: true } })); next(); }}
        />
      )}

      {phase === "read" && reading && (
        <ReadStep r={reading} stream={streamRef.current} onDone={uploadReading} onSkip={() => { setReadAns({ status: "skipped", transcript: "" }); setPhase("review"); }} />
      )}

      {phase === "review" && (
        <>
          <PageHeader title="Твои ответы" lead={pending ? `Распознаём речь: осталось ${pending}.` : "Проверь, что ответы распознаны, и получи оценку."} />
          <ol className="space-y-2">
            {steps.map((x) => {
              const a = answers[x.id];
              return (
                <li key={x.id} className="card space-y-1 py-4">
                  <div className="lbl uppercase">{`Part ${x.part}`}</div>
                  <p className="font-semibold" translate="no">{x.text}</p>
                  {!a ? <p className="text-sm text-muted">Нет ответа</p>
                    : a.status === "processing" ? <p className="animate-pulse text-sm text-muted">Распознаём…</p>
                    : a.status === "error" ? <TypeInstead onSave={(t) => setAnswers((all) => ({ ...all, [x.id]: { ...a, status: "done", transcript: t, typed: true } }))} />
                    : <p className="text-sm text-body" translate="no">{a.transcript || "(тишина)"}{!a.typed && a.durationSec ? <span className="text-muted"> · {fmtSec(a.durationSec)}</span> : null}</p>}
                </li>
              );
            })}
            {reading && readAns && readAns.status !== "skipped" && (
              <li className="card space-y-1 py-4">
                <div className="lbl uppercase">Чтение вслух</div>
                {readAns.status === "processing" ? <p className="animate-pulse text-sm text-muted">Распознаём…</p>
                  : readAns.status === "error" ? <p className="text-sm text-muted">Не удалось распознать — произношение оценим по записи Part 2.</p>
                  : <p className="text-sm text-body" translate="no">{readAns.transcript || "(тишина)"}</p>}
              </li>
            )}
          </ol>
          {failed.length > 0 && <p className="text-sm text-body">Не все ответы удалось распознать — впиши их текстом или оцени остальные.</p>}
          {evalError && <p className="rounded-2xl bg-red-soft px-4 py-3 text-sm font-semibold text-red" role="alert">{evalError}</p>}
          <button type="button" className="btn-primary" disabled={busy || pending > 0} onClick={evaluate}>{busy ? "Оцениваем…" : "Получить оценку"}</button>
        </>
      )}

      {phase === "result" && result && (
        <>
          <PageHeader eyebrow={<span className="uppercase">Результат IELTS Speaking</span>} title={<span translate="no">{test?.part2.topic}</span>} />
          <SpeakingResultView r={result} compare={compare} />
          <details className="group card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-extrabold [&::-webkit-details-marker]:hidden">
              Расшифровка ответов <I.ChevronDown size={18} className="text-muted transition-transform group-open:rotate-180" />
            </summary>
            <ol className="mt-3 space-y-3 text-sm">
              {steps.map((x) => (
                <li key={x.id}>
                  <b translate="no">{x.text}</b>
                  <p className="text-body" translate="no">{answers[x.id]?.transcript || "—"}</p>
                </li>
              ))}
            </ol>
          </details>
          <div className="flex flex-wrap gap-2">
            {full ? (
              <Link href={`/mocks/full?id=${full}`} className="btn-primary">Итог полного IELTS</Link>
            ) : (
              <button type="button" className="btn-primary" onClick={() => { setResult(null); setCompare(null); setPhase("intro"); }}>Пройти ещё раз</button>
            )}
            <Link href="/mocks" className="btn-secondary">К мокам</Link>
          </div>
          <SpeakingProgress />
        </>
      )}
    </div>
  );
}

/** Один вопрос: экзаменатор читает, идёт запись с таймером (или ввод текстом). Part 2 — минута подготовки с заметками. */
function QuestionStep({ q, index, total, typedMode, voiceOn, stream, onRecorded, onTyped }: {
  q: SpeakingQuestion; index: number; total: number; typedMode: boolean; voiceOn: boolean; stream: MediaStream | null;
  onRecorded: (b: Blob) => void; onTyped: (text: string) => void;
}) {
  const [stage, setStage] = useState<"asking" | "prep" | "ready" | "recording">(q.part === 2 ? "prep" : "asking");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  // Колбэк родителя меняется при каждом его обновлении — держим в ref, чтобы таймер записи не сбрасывался.
  const done = useRef(onRecorded);
  useEffect(() => {
    done.current = onRecorded;
  });
  const limits = ANSWER_SEC[q.part];

  const say = useCallback((t: string) => new Promise<void>((resolve) => {
    if (!voiceOn || typeof speechSynthesis === "undefined") return resolve();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "en-GB";
    u.voice = pickVoice();
    u.rate = 0.95;
    const end = () => resolve();
    u.onend = end;
    u.onerror = end;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setTimeout(end, 1500 + t.split(" ").length * 450);
  }), [voiceOn]);

  const startRec = useCallback(() => {
    if (typedMode || !stream || recRef.current) return setStage("recording");
    const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = () => done.current(new Blob(chunks.current, { type: rec.mimeType || "audio/webm" }));
    rec.start(1000);
    recRef.current = rec;
    setElapsed(0);
    setStage("recording");
  }, [typedMode, stream]);

  const stopRec = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  }, []);

  // Экзаменатор задаёт вопрос, потом сразу запись (Part 2 — после подготовки).
  useEffect(() => {
    let alive = true;
    if (q.part === 2) say(`Now I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. You have one minute to prepare. ${q.text}`);
    else say(q.text).then(() => alive && startRec());
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Таймер: подготовка Part 2 и запись ответа с жёстким пределом.
  useEffect(() => {
    if (stage !== "prep" && stage !== "recording") return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      setElapsed(s);
      if (stage === "prep" && s >= PREP_SEC) {
        clearInterval(id);
        say("All right? Remember you have one to two minutes for this. Please start speaking now.").then(startRec);
      }
      if (stage === "recording" && !typedMode && s >= limits.max) {
        clearInterval(id);
        stopRec();
      }
    }, 250);
    return () => clearInterval(id);
  }, [stage, limits.max, typedMode, say, startRec, stopRec]);

  // Уровень сигнала микрофона: видно, что запись идёт.
  useEffect(() => {
    if (stage !== "recording" || !stream || typedMode) return;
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
    return () => { clearInterval(id); ctx.close().catch(() => {}); };
  }, [stage, stream, typedMode]);

  const partTitle = q.part === 1 ? "Part 1 · Вопросы о тебе" : q.part === 2 ? "Part 2 · Карточка" : "Part 3 · Обсуждение";
  const enough = elapsed >= limits.target;

  return (
    <section className="card space-y-5">
      <div className="flex items-center justify-between gap-3 text-xs font-extrabold tracking-[0.12em] text-muted">
        <span className="uppercase">{partTitle}</span>
        <span className="whitespace-nowrap">{`Вопрос ${fmtOf(index + 1, total)}`}</span>
      </div>
      <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${((index + 1) / total) * 100}%` }} /></div>

      <div className="space-y-3">
        <p className="text-xl font-extrabold leading-snug" translate="no">{q.text}</p>
        {q.bullets && (
          <div className="rounded-2xl border border-line bg-line-3 p-4" translate="no">
            <p className="text-sm font-bold">You should say:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[15px]">{q.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        )}
        {voiceOn && <button type="button" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-primary" onClick={() => say(q.text)}><I.Undo size={16} /> Повторить вопрос вслух</button>}
      </div>

      {stage === "prep" && (
        <div className="space-y-3">
          <p className="text-sm font-semibold">Подготовка: <span className="tabular-nums">{fmtSec(Math.max(0, PREP_SEC - elapsed))}</span> — запиши ключевые слова.</p>
          <textarea className="input min-h-28" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Заметки (видны только тебе)" aria-label="Заметки к карточке" />
          <button type="button" className="btn-primary" onClick={() => startRec()}>{typedMode ? "Писать ответ" : "Начать говорить"}</button>
        </div>
      )}
      {stage === "asking" && !typedMode && <p className="animate-pulse text-sm font-semibold text-muted">Экзаменатор задаёт вопрос…</p>}
      {stage === "asking" && typedMode && null}

      {stage === "recording" && !typedMode && (
        <div className="space-y-3">
          {q.part === 2 && notes && <p className="whitespace-pre-line rounded-xl bg-line-3 px-3 py-2 text-sm text-body" translate="no">{notes}</p>}
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 flex-none items-center justify-center rounded-full bg-red text-white" aria-hidden>
              <I.Mic size={20} />
              <span className="absolute inset-0 rounded-full border-2 border-red" style={{ transform: `scale(${1 + level * 0.6})`, opacity: 0.5 }} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold tabular-nums" role="timer">Запись {fmtSec(elapsed)} <span className="font-semibold text-muted">из {fmtSec(limits.max)}</span></p>
              <p className="text-xs text-muted">{enough ? "Хороший объём — можно заканчивать." : q.part === 2 ? "Говори 1–2 минуты по всем пунктам карточки." : "Отвечай развёрнуто: мысль, причина, пример."}</p>
            </div>
          </div>
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={stopRec}>Закончить ответ</button>
        </div>
      )}

      {(typedMode && (stage === "asking" || stage === "recording")) && (
        <div className="space-y-3">
          <textarea className="input min-h-32" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Ответ по-английски" aria-label="Ответ текстом" />
          <button type="button" className="btn-primary" disabled={!text.trim()} onClick={() => onTyped(text.trim())}>Дальше</button>
        </div>
      )}
    </section>
  );
}

function TypeInstead({ onSave }: { onSave: (t: string) => void }) {
  const [t, setT] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-red">Не удалось распознать запись.</p>
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-0 flex-1 py-2" value={t} onChange={(e) => setT(e.target.value)} placeholder="Впиши, что ты ответил" aria-label="Ответ текстом" />
        <button type="button" className="btn-secondary py-2 text-sm" disabled={!t.trim()} onClick={() => onSave(t.trim())}>Сохранить</button>
      </div>
    </div>
  );
}

/** Чтение вслух: известный текст с трудными звуками — по распознанному видно, какие слова звучат непонятно. */
function ReadStep({ r, stream, onDone, onSkip }: { r: ReadAloud; stream: MediaStream | null; onDone: (b: Blob) => void; onSkip: () => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const chunks = useRef<Blob[]>([]);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!rec) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      setElapsed(s);
      if (s >= READ_ALOUD_SEC && rec.state !== "inactive") rec.stop();
    }, 250);
    return () => clearInterval(id);
  }, [rec]);
  function start() {
    if (!stream) return onSkip();
    const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const m = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    chunks.current = [];
    m.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    m.onstop = () => done.current(new Blob(chunks.current, { type: m.mimeType || "audio/webm" }));
    m.start(1000);
    setRec(m);
  }
  return (
    <section className="card space-y-4">
      <div className="lbl uppercase">Произношение · чтение вслух</div>
      <p className="text-body">Прочитай текст вслух в обычном темпе. Мы сравним распознанное с оригиналом и покажем слова, которые звучат непонятно. Это не часть IELTS — так оценка произношения точнее.</p>
      <p className="rounded-2xl border border-line bg-line-3 p-4 text-lg font-semibold leading-relaxed" translate="no">{r.text}</p>
      {rec ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red text-white" aria-hidden><I.Mic size={20} /></span>
          <b className="tabular-nums" role="timer">Запись {fmtSec(elapsed)} из {fmtSec(READ_ALOUD_SEC)}</b>
          <button type="button" className="btn-primary" onClick={() => rec.state !== "inactive" && rec.stop()}>Закончить чтение</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={start}><I.Mic size={18} /> Начать чтение</button>
          <button type="button" className="btn-secondary" onClick={onSkip}>Пропустить</button>
        </div>
      )}
    </section>
  );
}
