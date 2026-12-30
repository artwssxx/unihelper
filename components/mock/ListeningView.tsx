"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import { fmtTime, type ActiveAttempt, type ListenState } from "@/lib/mocks/client";
import { strategyFor } from "@/lib/mocks/hints";
import { questionNumbers, type PublicListeningPart } from "@/lib/mocks/listening";
import { LETTERS, moduleStats } from "@/lib/mocks/runnerUi";
import type { PublicQuestion } from "@/lib/mocks/types";
import ListeningMap from "./ListeningMap";
import { FlagDot } from "./ReviewScreen";

// IELTS Listening как на компьютерном экзамене: запись идёт частями 1–4, вопросы видны во время записи, ответы
// вводятся сразу. Хард-режим: запись звучит один раз подряд, без паузы и перемотки (можно менять громкость); после
// последней части — 2 минуты на проверку, потом работа сдаётся сама. Лёгкий режим: у каждой части свой плеер —
// пауза, перемотка, повтор. Нет записи — реплики читает голос браузера (только лёгкий режим).

type Props = {
  a: ActiveAttempt;
  hard: boolean;
  setAnswer: (qid: string, v: string) => void;
  goTo: (i: number) => void;
  toggleFlag: (qid: string) => void;
  onReview: () => void;
  setListen: (l: ListenState) => void;
  /** Хард-режим: время на проверку после записи вышло — сдать. */
  onAutoFinish: () => void;
};

export default function ListeningView(props: Props) {
  const { a, hard } = props;
  const L = a.att.listening!;
  const parts = L.parts;
  const listen: ListenState = a.listen ?? { part: 0, pos: {} };
  const nums = useMemo(() => questionNumbers(a.att.questions), [a.att.questions]);
  const curQ = a.att.questions[a.cur];
  const viewIdx = Math.max(0, parts.findIndex((p) => p.id === curQ?.passageId));
  const view = parts[viewIdx];
  const qs = a.att.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.passageId === view?.id);
  const stats = moduleStats(a.att.questions.map((q) => q.id), a.answers, a.flags);
  const firstOf = (pi: number) => a.att.questions.findIndex((q) => q.passageId === parts[pi]?.id);

  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    listRef.current?.querySelector(`[data-q="${a.cur}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [a.cur]);

  // В лёгком режиме вкладка части переключает и вопросы, и запись; в хард-режиме запись идёт сама.
  const choosePart = (pi: number) => {
    props.goTo(firstOf(pi));
    if (!hard) props.setListen({ ...listen, part: pi });
  };
  // Часть закончилась — следующая часть и её вопросы (в лёгком режиме запись следующей части — по кнопке).
  const onPartEnded = useCallback((pi: number) => {
    const cur = { ...listen, pos: { ...listen.pos, [parts[pi].id]: 0 } };
    if (pi < parts.length - 1) {
      props.setListen({ ...cur, part: pi + 1 });
      props.goTo(firstOf(pi + 1));
    } else props.setListen({ ...cur, doneAt: cur.doneAt ?? Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listen, parts.length, hard]);

  return (
    <main className="mx-auto max-w-[1100px] px-4 pb-28 pt-5 sm:px-6">
      {L.voice === "browser" ? (
        <BrowserVoice part={parts[listen.part] ?? parts[0]} index={listen.part} total={parts.length} onEnded={() => onPartEnded(listen.part)} />
      ) : (
        <AudioPlayer
          parts={parts}
          hard={hard}
          listen={listen}
          setListen={props.setListen}
          onEnded={onPartEnded}
          checkSec={L.checkSec}
          onAutoFinish={props.onAutoFinish}
        />
      )}

      <div className="mb-4 mt-5 tabs-row" role="tablist" aria-label="Части записи">
        {parts.map((p, pi) => {
          const on = pi === viewIdx;
          const own = a.att.questions.filter((q) => q.passageId === p.id);
          const ans = own.filter((q) => (a.answers[q.id] ?? "") !== "").length;
          return (
            <button key={p.id} role="tab" aria-selected={on} onClick={() => choosePart(pi)}
              className={`min-h-10 rounded-xl px-4 text-sm font-bold ${on ? "bg-primary text-white" : "border border-line bg-surface text-ink hover:border-primary-mid"}`}>
              {`Part ${p.n}`} <span className={`ml-1 tabular-nums ${on ? "text-white/80" : "text-muted"}`}>{`${ans}/${own.length}`}</span>
              {hard && listen.started && pi === listen.part && !listen.doneAt && <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-extrabold uppercase"><I.Volume size={13} />звучит</span>}
            </button>
          );
        })}
      </div>

      <section ref={listRef} className="space-y-5" aria-label={view ? `Questions ${view.from}–${view.to}` : undefined}>
        {blocks(qs).map((blk) => {
          const head = blk[0].q;
          const compact = head.answerType === "text" || head.skill === "Map labelling" || head.skill === "Matching";
          const item = ({ q, i }: { q: PublicQuestion; i: number }) => (
            <QuestionRow key={q.id} q={q} i={i} num={nums[q.id]} cur={a.cur === i} compact={compact} given={a.answers[q.id] ?? ""} flagged={a.flags.includes(q.id)}
              onFocus={() => i !== a.cur && props.goTo(i)} setAnswer={(v) => props.setAnswer(q.id, v)} toggleFlag={() => props.toggleFlag(q.id)} />
          );
          return (
            <div key={head.id} className="space-y-3">
              {head.group && <GroupHeader text={head.group} light={!hard} q={head} />}
              {head.skill === "Map labelling" && view?.map && <ListeningMap map={view.map} className="rounded-2xl border border-line bg-surface p-3" />}
              {/* Форма, заметки, карта и Matching — одним листом, как в бланке экзамена; выбор ответа — карточками. */}
              {compact ? <div className="divide-y divide-line-3 rounded-2xl border-[1.5px] border-line bg-surface">{blk.map(item)}</div> : <div className="space-y-3">{blk.map(item)}</div>}
            </div>
          );
        })}
      </section>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-solid/95 shadow-[0_-10px_30px_-20px_rgba(14,26,58,.5)]" aria-label="Навигация по вопросам">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-2.5 sm:px-6">
          <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line bg-surface disabled:opacity-40" disabled={a.cur === 0} onClick={() => props.goTo(a.cur - 1)} aria-label="Предыдущий вопрос">
            <I.ChevronLeft size={18} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto py-1.5">
            {parts.map((p) => (
              <div key={p.id} className="flex flex-none items-center gap-1">
                <span className="mr-1 text-[12px] font-extrabold uppercase tracking-[0.06em] text-muted">{`P${p.n}`}</span>
                {stats.list.filter((s) => a.att.questions[s.index].passageId === p.id).map((s) => (
                  <button key={s.id} onClick={() => props.goTo(s.index)}
                    aria-label={`Вопрос ${nums[s.id]}${s.answered ? ", отвечено" : ""}${s.flagged ? ", с флажком" : ""}`}
                    aria-current={s.index === a.cur ? "step" : undefined}
                    className={`relative h-8 min-w-8 rounded-lg border px-1 text-[12px] font-bold tabular-nums ${s.index === a.cur ? "border-primary bg-primary text-white" : s.answered ? "border-primary-soft-2 bg-primary-soft text-primary-ink" : "border-line bg-surface"}`}>
                    {nums[s.id]}
                    {s.flagged && <FlagDot small />}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line bg-surface disabled:opacity-40" disabled={a.cur >= a.att.questions.length - 1} onClick={() => props.goTo(a.cur + 1)} aria-label="Следующий вопрос">
            <I.ChevronRight size={18} />
          </button>
          <button className="btn-primary hidden flex-none py-2.5 text-sm sm:inline-flex" onClick={props.onReview}>Проверить ответы</button>
        </div>
      </nav>
    </main>
  );
}

// ───────── Вопросы ─────────

/** Инструкция блока: первая строка — задание, дальше заголовок формы или варианты в рамке («A  …»). */
function GroupHeader({ text, light, q }: { text: string; light: boolean; q: PublicQuestion }) {
  const [head, ...rest] = text.split("\n");
  const box = rest.filter((l) => /^[A-J] {2}/.test(l));
  const title = rest.filter((l) => !/^[A-J] {2}/.test(l)).join(" ");
  const strategy = light ? strategyFor(q) : null;
  return (
    <div className="space-y-3">
      <p className="rounded-xl bg-primary-soft px-4 py-3 text-[15px] font-semibold leading-relaxed text-primary-ink">{head}</p>
      {strategy && (
        <details className="rounded-xl border border-line px-4 py-2.5 text-[14px] leading-relaxed text-body">
          <summary className="cursor-pointer font-bold text-ink">Как решать такие задания</summary>
          <p className="mt-1.5">{strategy}</p>
        </details>
      )}
      {title && <p className="text-center text-[15px] font-extrabold uppercase tracking-[0.04em]" translate="no">{title}</p>}
      {box.length > 0 && (
        <ul className="grid gap-1.5 rounded-2xl border-[1.5px] border-line-2 bg-surface p-4 sm:grid-cols-2" translate="no">
          {box.map((l) => (
            <li key={l} className="flex gap-3 text-[15px]"><b className="w-5 flex-none">{l[0]}</b><span>{l.slice(3)}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Вопросы части по блокам (у первого вопроса блока — инструкция). */
function blocks<T extends { q: PublicQuestion }>(qs: T[]): T[][] {
  const out: T[][] = [];
  for (const x of qs) {
    if (x.q.group || !out.length) out.push([x]);
    else out[out.length - 1].push(x);
  }
  return out;
}

function QuestionRow(props: {
  q: PublicQuestion; i: number; num: number; cur: boolean; compact: boolean; given: string; flagged: boolean;
  onFocus: () => void; setAnswer: (v: string) => void; toggleFlag: () => void;
}) {
  const { q, num, given } = props;
  const letters = q.skill === "Map labelling" || q.skill === "Matching";
  const flag = (
    <button onClick={(e) => { e.stopPropagation(); props.toggleFlag(); }} aria-pressed={props.flagged} aria-label={`Флажок на вопрос ${num}`} title="Флажок — вернуться позже"
      className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg border-[1.5px] ${props.flagged ? "border-orange bg-orange-soft text-orange-ink-2" : "border-line text-muted hover:text-ink"}`}>
      <I.Flag size={16} />
    </button>
  );
  const badge = <span className={`mr-2 inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 text-[13px] font-extrabold ${props.cur ? "bg-primary text-white" : "bg-inv text-white"}`}>{num}</span>;
  const [before, after] = q.stem.includes("______") ? q.stem.split("______") : [q.stem, ""];
  const box = props.compact
    ? `px-4 py-3 transition-colors first:rounded-t-[14px] last:rounded-b-[14px] ${props.cur ? "bg-primary-soft/50" : ""}`
    : `rounded-2xl border-[1.5px] bg-surface p-4 transition-colors ${props.cur ? "border-primary" : "border-line"}`;
  return (
    <div className={box} data-q={props.i} onFocus={props.onFocus} onClick={props.onFocus}>
      {q.answerType === "text" ? (
        <div className="flex items-center justify-between gap-3">
          <label className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-2 text-[16px] font-semibold leading-relaxed" translate="no">
            {badge}
            {before.trim() && <span>{before.trim()}</span>}
            <input className="input w-44 max-w-full py-2" autoComplete="off" spellCheck={false} aria-label={`Ответ на вопрос ${num}`} value={given} onChange={(e) => props.setAnswer(e.target.value.slice(0, 60))} />
            {after.trim() && <span>{after.trim()}</span>}
          </label>
          {flag}
        </div>
      ) : letters ? (
        // Телефон: место и флажок — строкой, буквы — строкой ниже; компьютер — всё в одну строку.
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[1fr_auto_auto]">
          <p className="min-w-0 font-semibold" translate="no">{badge}{q.stem}</p>
          <div className="col-span-2 row-start-2 flex gap-1 sm:col-span-1 sm:row-start-1 sm:gap-1.5" role="radiogroup" aria-label={`Ответ на вопрос ${num}`}>
            {(q.choices ?? []).map((_, ci) => {
              const on = given === LETTERS[ci];
              return (
                <button key={ci} role="radio" aria-checked={on} onClick={() => props.setAnswer(LETTERS[ci])}
                  className={`h-10 min-w-0 flex-1 rounded-lg border-[1.5px] text-[14px] font-extrabold sm:w-10 sm:flex-none ${on ? "border-primary bg-primary text-white" : "border-line bg-surface hover:border-primary-mid"}`}>{LETTERS[ci]}</button>
              );
            })}
          </div>
          {flag}
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold leading-relaxed" translate="no">{badge}{q.stem}</p>
            {flag}
          </div>
          <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label={`Ответ на вопрос ${num}`}>
            {(q.choices ?? []).map((c, ci) => {
              const on = given === LETTERS[ci];
              return (
                <button key={ci} role="radio" aria-checked={on} onClick={() => props.setAnswer(LETTERS[ci])}
                  className={`flex w-full items-center gap-3 rounded-xl border-[1.5px] px-3 py-2.5 text-left font-semibold transition-colors ${on ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface hover:border-primary-mid"}`}>
                  <b className={`flex h-7 w-7 flex-none items-center justify-center rounded-lg border-[1.5px] text-[13px] font-extrabold ${on ? "border-primary bg-primary text-white" : "border-line-2"}`}>{LETTERS[ci]}</b>
                  <span className="leading-snug" translate="no">{c}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ───────── Запись ─────────

/** Короткий сигнал для проверки звука (не часть записи: в хард-режиме запись звучит один раз). */
function beep(volume: number) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 660;
    g.gain.value = 0.2 * volume;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.7);
    o.onended = () => ctx.close();
  } catch {}
}

function AudioPlayer(props: {
  parts: PublicListeningPart[];
  hard: boolean;
  listen: ListenState;
  setListen: (l: ListenState) => void;
  onEnded: (pi: number) => void;
  checkSec: number;
  onAutoFinish: () => void;
}) {
  const { parts, hard, listen } = props;
  const audio = useRef<HTMLAudioElement>(null);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [failed, setFailed] = useState(false);
  const [blobs, setBlobs] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const part = parts[listen.part] ?? parts[0];
  const src = part.audio ? blobs[part.id] ?? part.audio.url : "";
  const savedAt = useRef(0);

  // Хард-режим: заранее скачиваем все части, чтобы запись не прерывалась (ошибка — играем по ссылке).
  useEffect(() => {
    if (!hard) return;
    let off = false;
    const made: string[] = [];
    (async () => {
      for (const p of parts) {
        if (!p.audio) continue;
        try {
          const r = await fetch(p.audio.url);
          if (!r.ok) throw new Error(String(r.status));
          const u = URL.createObjectURL(await r.blob());
          made.push(u);
          if (!off) setBlobs((b) => ({ ...b, [p.id]: u }));
        } catch {}
        if (!off) setLoaded((n) => n + 1);
      }
    })();
    return () => {
      off = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [hard, parts]);

  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  // Лёгкий режим: при смене части — продолжить с места, где остановились.
  useEffect(() => {
    const el = audio.current;
    if (!el || hard) return;
    const at = listen.pos[part.id] ?? 0;
    const apply = () => { if (Math.abs(el.currentTime - at) > 1) el.currentTime = at; };
    if (el.readyState >= 1) apply();
    else el.addEventListener("loadedmetadata", apply, { once: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [part.id, hard]);

  // Хард-режим: запись идёт сама — следующая часть начинается сразу после предыдущей.
  useEffect(() => {
    const el = audio.current;
    if (!el || !hard || !listen.started || listen.doneAt) return;
    el.play().then(() => setFailed(false)).catch(() => setFailed(true));
  }, [hard, listen.started, listen.doneAt, src]);

  // 2 минуты на проверку после записи (компьютерный IELTS) — потом работа сдаётся сама.
  const checkLeft = listen.doneAt ? Math.max(0, props.checkSec - (now - listen.doneAt) / 1000) : null;
  useEffect(() => {
    if (!hard || !listen.doneAt) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [hard, listen.doneAt]);
  const autoFinish = props.onAutoFinish;
  useEffect(() => {
    if (hard && checkLeft === 0) autoFinish();
  }, [hard, checkLeft, autoFinish]);

  const savePos = (sec: number, force = false) => {
    if (hard) return;
    if (!force && Date.now() - savedAt.current < 4000) return;
    savedAt.current = Date.now();
    props.setListen({ ...listen, pos: { ...listen.pos, [part.id]: Math.round(sec) } });
  };
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setFailed(true));
    else el.pause();
  };
  const seek = (sec: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || sec, sec));
    savePos(el.currentTime, true);
  };
  const total = dur || part.audio?.durationSec || 0;

  return (
    // Хард-режим: плеер прилипает под шапкой — видно, какая часть звучит и сколько времени на проверку.
    <div className={`rounded-3xl bg-inv p-5 text-white sm:p-6 ${hard && listen.started ? "sticky top-[100px] z-20 shadow-[0_18px_40px_-24px_rgba(14,26,58,.8)]" : ""}`}>
      <audio
        ref={audio}
        src={src || undefined}
        preload="auto"
        onTimeUpdate={(e) => { setT(e.currentTarget.currentTime); savePos(e.currentTarget.currentTime); }}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={(e) => { setPlaying(false); savePos(e.currentTarget.currentTime, true); }}
        onEnded={() => { setPlaying(false); setT(0); props.onEnded(listen.part); }}
        onError={() => setFailed(true)}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="hidden h-12 w-12 flex-none items-center justify-center rounded-2xl bg-white/10 sm:flex"><I.Headphones size={24} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold uppercase tracking-[0.08em] text-navy-text">{hard ? "Запись · звучит один раз" : "Запись · лёгкий режим"}</div>
          <div className="text-lg font-extrabold">
            {hard && listen.doneAt ? "Запись закончилась" : `Part ${part.n} · Questions ${part.from}–${part.to}`}
          </div>
        </div>
        {!hard && (
          <div className="flex items-center gap-1.5">
            <button onClick={() => seek(t - 10)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/15" aria-label="Назад на 10 секунд"><I.Rewind size={20} /></button>
            <button onClick={toggle} className="flex h-12 w-12 items-center justify-center rounded-full bg-peach text-inv" aria-label={playing ? "Пауза" : "Слушать"}>{playing ? <I.Pause size={20} /> : <I.PlayArrow size={20} />}</button>
            <button onClick={() => seek(t + 10)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/15" aria-label="Вперёд на 10 секунд"><I.Forward size={20} /></button>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold text-navy-text">
          <I.Volume size={18} />
          <span className="sr-only">Громкость</span>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-24 accent-[var(--acc)]" />
        </label>
      </div>

      {!(hard && listen.doneAt) && (
        <div className="mt-4 flex items-center gap-3">
          <span className="w-12 text-right text-sm tabular-nums text-navy-text">{fmtTime(t)}</span>
          {hard ? (
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Сколько записи прошло" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(t)}>
              <div className="h-full rounded-full bg-peach" style={{ width: `${total ? Math.min(100, (t / total) * 100) : 0}%` }} />
            </div>
          ) : (
            <input type="range" min={0} max={Math.max(1, Math.round(total))} step={1} value={Math.round(t)} onChange={(e) => seek(Number(e.target.value))} className="flex-1 accent-[var(--acc)]" aria-label="Перемотка записи" />
          )}
          <span className="w-12 text-sm tabular-nums text-navy-text">{fmtTime(total)}</span>
        </div>
      )}

      {hard && !listen.started && (
        <div className="mt-5 rounded-2xl bg-white/10 p-4">
          <p className="text-[15px] leading-relaxed">Как на экзамене: запись прозвучит один раз, все 4 части подряд. Паузы и перемотки нет; громкость можно менять. Пока диктор даёт время, читай вопросы. В конце — 2 минуты на проверку ответов.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button className="btn-secondary min-h-11 border-white/20 bg-white/10 text-white" onClick={() => beep(volume)}><I.Volume size={18} /> Проверить звук</button>
            <button className="btn-primary min-h-11" disabled={loaded < parts.length} onClick={() => props.setListen({ ...listen, started: true })}>
              {loaded < parts.length ? `Загружаем запись… ${loaded} из ${parts.length}` : <><I.PlayArrow size={18} /> Начать запись</>}
            </button>
          </div>
        </div>
      )}

      {failed && !(hard && listen.doneAt) && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-red/90 px-4 py-3 text-sm font-semibold">
          <I.Warn size={18} color="currentColor" />
          {hard ? "Запись не запустилась. Нажми, чтобы продолжить с того же места." : "Не удалось включить запись."}
          <button className="rounded-lg bg-white px-3 py-1.5 font-bold text-red" onClick={() => { setFailed(false); audio.current?.play().catch(() => setFailed(true)); }}>Продолжить</button>
        </div>
      )}

      {checkLeft != null && (
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-orange-strong px-4 py-3 text-[15px] font-extrabold" role="status">
          <I.Timer size={18} />{`Время на проверку ответов: ${fmtTime(checkLeft)}. Потом работа сдастся сама.`}
        </p>
      )}
      {!hard && listen.doneAt && <p className="mt-3 text-sm text-navy-text">Можно переслушать любую часть: выбери её во вкладках ниже. Когда закончишь — «Проверить и сдать».</p>}
    </div>
  );
}

// ───────── Голос браузера (нет записи; лёгкий режим) ─────────

const LANG: Record<string, string> = { british: "en-GB", australian: "en-AU", american: "en-US", canadian: "en-CA", newzealand: "en-NZ" };
const FEMALE = /female|woman|samantha|karen|moira|tessa|serena|kate|susan|hazel|libby|sonia|natasha|victoria|fiona|zira|aria|jenny|emma|amy|olivia|catherine|martha|ava|allison|nicky|siri.*female/i;
const MALE = /\bmale\b|daniel|arthur|george|ryan|thomas|oliver|alex|fred|rishi|david|mark|guy|william|james|brian|tom|lee|gordon|aaron/i;

function voiceFor(voices: SpeechSynthesisVoice[], gender: "f" | "m", accent: string, slot: number): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  if (!en.length) return null;
  const want = (LANG[accent] ?? "en-GB").toLowerCase();
  const byLang = (list: SpeechSynthesisVoice[]) => [...list.filter((v) => v.lang.toLowerCase().replace("_", "-") === want), ...list.filter((v) => v.lang.toLowerCase().replace("_", "-") !== want)];
  const sexed = en.filter((v) => (gender === "f" ? FEMALE.test(v.name) && !/\bmale\b/i.test(v.name.replace(/female/i, "")) : MALE.test(v.name) && !/female/i.test(v.name)));
  const pool = byLang(sexed.length ? sexed : en);
  return pool[slot % pool.length] ?? null;
}

function BrowserVoice({ part, index, total, onEnded }: { part: PublicListeningPart; index: number; total: number; onEnded: () => void }) {
  const lines = useMemo(() => part.speech ?? [], [part.speech]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [line, setLine] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [wait, setWait] = useState<number | null>(null);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const playingRef = useRef(false);
  playingRef.current = playing;

  useEffect(() => {
    if (!supported) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", load);
  }, [supported]);
  // Новая часть — с начала; уход со страницы — тишина.
  useEffect(() => {
    setLine(0);
    setPlaying(false);
    setWait(null);
    if (supported) window.speechSynthesis.cancel();
  }, [part.id, supported]);
  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); if (timer.current) clearInterval(timer.current); }, [supported]);

  // Голос на говорящего: по полу и акценту, разные голоса для разных людей (насколько есть в системе).
  const slots = useMemo(() => {
    const m = new Map<string, number>();
    let k = 0;
    for (const l of lines) { const key = `${l.gender}-${l.accent}`; if (!m.has(key)) m.set(key, k++); }
    return m;
  }, [lines]);

  const next = useCallback((i: number) => {
    if (!playingRef.current) return;
    if (i >= lines.length) {
      setPlaying(false);
      setLine(0);
      onEnded();
      return;
    }
    setLine(i);
    const l = lines[i];
    const u = new SpeechSynthesisUtterance(l.text);
    const v = voiceFor(voices, l.gender, l.accent, slots.get(`${l.gender}-${l.accent}`) ?? 0);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = LANG[l.accent] ?? "en-GB";
    u.rate = 0.95;
    u.onend = () => {
      if (!playingRef.current) return;
      if (l.pause) {
        let left = l.pause;
        setWait(left);
        timer.current = setInterval(() => {
          left -= 1;
          setWait(left);
          if (left <= 0) { clearInterval(timer.current!); setWait(null); next(i + 1); }
        }, 1000);
      } else next(i + 1);
    };
    window.speechSynthesis.speak(u);
  }, [lines, voices, slots, onEnded]);

  const play = () => {
    if (!supported) return;
    setPlaying(true);
    playingRef.current = true;
    window.speechSynthesis.cancel();
    next(line);
  };
  const stop = () => {
    setPlaying(false);
    playingRef.current = false;
    if (timer.current) clearInterval(timer.current);
    setWait(null);
    window.speechSynthesis.cancel();
  };
  const skipWait = () => {
    if (timer.current) clearInterval(timer.current);
    setWait(null);
    next(line + 1);
  };
  const back = () => {
    const was = playingRef.current;
    stop();
    setLine((x) => Math.max(0, x - 1));
    if (was) setTimeout(() => { setPlaying(true); playingRef.current = true; next(Math.max(0, line - 1)); }, 50);
  };

  return (
    <div className="rounded-3xl bg-inv p-5 text-white sm:p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="hidden h-12 w-12 flex-none items-center justify-center rounded-2xl bg-white/10 sm:flex"><I.Headphones size={24} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold uppercase tracking-[0.08em] text-navy-text">Голос браузера · лёгкий режим</div>
          <div className="text-lg font-extrabold">{`Part ${part.n} · Questions ${part.from}–${part.to}`}</div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={back} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/15" aria-label="Предыдущая реплика"><I.Rewind size={20} /></button>
          <button onClick={playing ? stop : play} disabled={!supported} className="flex h-12 w-12 items-center justify-center rounded-full bg-peach text-inv disabled:opacity-50" aria-label={playing ? "Пауза" : "Слушать"}>{playing ? <I.Pause size={20} /> : <I.PlayArrow size={20} />}</button>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-peach" style={{ width: `${lines.length ? (line / lines.length) * 100 : 0}%` }} /></div>
        <span className="text-sm tabular-nums text-navy-text">{`${Math.min(line + 1, lines.length)}/${lines.length}`}</span>
      </div>
      {wait != null && (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-sm font-semibold text-navy-text">
          {`Время прочитать вопросы: ${wait} с`}
          <button onClick={skipWait} className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-white">Дальше</button>
        </p>
      )}
      <p className="mt-3 text-[13px] leading-relaxed text-navy-text">
        {supported
          ? `Для этого теста ещё нет записи — его читает голос браузера, поэтому звучит проще и медленнее, чем на экзамене. Часть ${index + 1} из ${total}.`
          : "Этот браузер не умеет читать текст вслух. Открой мок в Chrome, Edge или Safari."}
      </p>
    </div>
  );
}
