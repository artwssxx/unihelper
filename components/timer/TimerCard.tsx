"use client";

import { useCallback, useState } from "react";
import * as I from "@/components/icons";
import { tgHaptic } from "@/lib/telegramApp";
import {
  BREAK_RANGE, clock, elapsedMs, FOCUS_RANGE, isWaiting, phaseLength, POMODORO, remainingMs, SUBJECT_LABEL, SUBJECTS,
  type Subject, type TimerEvent, type TimerMode,
} from "@/lib/studyTimer";
import { useStudyTimer } from "@/lib/useStudyTimer";

// Таймер учёбы: секундомер или помидоро, предмет. Идёт и при закрытой вкладке — по моментам времени (lib/useStudyTimer).

const PRESETS = [
  { focus: 25, rest: 5 },
  { focus: 50, rest: 10 },
];

/** Короткий сигнал конца фазы: звук (если браузер разрешит) и вибрация. */
function signal() {
  tgHaptic("impact");
  try {
    navigator.vibrate?.([180, 80, 180]);
  } catch {}
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const ctx = new C();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.65);
    o.onended = () => void ctx.close();
  } catch {}
}

export default function TimerCard() {
  const [note, setNote] = useState("");
  const onEvent = useCallback((e: TimerEvent) => {
    signal();
    setNote(e === "focus_done" ? "Помидор готов — занятие записано. Перерыв!" : e === "break_done" ? "Перерыв закончился. Начнём следующий помидор?" : "Секундомер шёл 6 часов — остановили и записали 6 ч.");
  }, []);
  const { state, now, start, pause, resume, next, stop, setSubject } = useStudyTimer(onEvent);
  const [mode, setMode] = useState<TimerMode>("pomodoro");
  const [subject, setSubj] = useState<Subject>("sat-math");
  const [focusMin, setFocus] = useState(POMODORO.focusMin);
  const [breakMin, setBreak] = useState(POMODORO.breakMin);

  const active = Boolean(state);
  const cur = state ?? null;
  const t = now ?? 0;
  const waiting = isWaiting(cur);
  const shown = !cur ? (mode === "pomodoro" ? focusMin * 60_000 : 0) : cur.mode === "pomodoro" ? (waiting ? cur.focusMin * 60_000 : remainingMs(cur, t)) : elapsedMs(cur, t);
  const share = cur && cur.mode === "pomodoro" && !waiting ? Math.min(1, elapsedMs(cur, t) / phaseLength(cur)) : 0;
  const phase = !cur ? (mode === "pomodoro" ? "Помидоро" : "Секундомер") : cur.mode === "stopwatch" ? "Секундомер" : waiting ? "Перерыв закончился" : cur.phase === "break" ? "Перерыв" : `Фокус · помидор ${cur.rounds + 1}`;
  const subj = cur?.subject ?? subject;
  // После остановки форма показывает то, с чем занимался (после перезагрузки её состояние — по умолчанию).
  const remember = () => {
    if (!cur) return;
    setMode(cur.mode);
    setSubj(cur.subject);
    setFocus(cur.focusMin);
    setBreak(cur.breakMin);
  };

  return (
    <section className="card space-y-5" aria-label="Таймер">
      {!active && (
        <div className="flex h-12 items-center gap-1 rounded-2xl border border-line bg-surface p-1" role="radiogroup" aria-label="Режим">
          {(["pomodoro", "stopwatch"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
              className={`h-full flex-1 rounded-xl px-2 text-sm font-extrabold ${mode === m ? "bg-primary text-white" : "text-muted"}`}>
              {m === "pomodoro" ? "Помидоро" : "Секундомер"}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col items-center gap-2 py-2">
        <Ring share={share} brk={cur?.phase === "break"}>
          <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted">{phase}</span>
          <span className="text-[44px] font-extrabold leading-none tabular-nums sm:text-[52px]" role="timer" aria-live="off">{clock(shown)}</span>
          <span className="text-sm font-semibold text-body">{SUBJECT_LABEL[subj]}</span>
        </Ring>
        {note && <p className="text-center text-sm font-semibold text-primary-ink" role="status">{note}</p>}
      </div>

      <div className="space-y-2">
        <div className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted">Что учишь</div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Предмет">
          {SUBJECTS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={subj === s} data-on={subj === s} className="chip min-h-10 px-3.5 text-sm"
              onClick={() => (cur ? setSubject(s) : setSubj(s))}>
              {SUBJECT_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {!active && mode === "pomodoro" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.focus} type="button" className="chip min-h-10 px-3.5 text-sm" data-on={focusMin === p.focus && breakMin === p.rest}
                onClick={() => { setFocus(p.focus); setBreak(p.rest); }}>
                {`${p.focus} / ${p.rest} мин`}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Stepper label="Фокус, мин" value={focusMin} step={5} range={FOCUS_RANGE} onChange={setFocus} />
            <Stepper label="Перерыв, мин" value={breakMin} step={1} range={BREAK_RANGE} onChange={setBreak} />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        {!cur && <button type="button" className="btn-primary flex-1" onClick={() => { setNote(""); start(mode, subject, { focusMin, breakMin }); }}>Начать</button>}
        {cur && waiting && <button type="button" className="btn-primary flex-1" onClick={() => { setNote(""); next(); }}>Следующий помидор</button>}
        {cur && !waiting && cur.runningSince != null && <button type="button" className="btn-primary flex-1" onClick={pause}>Пауза</button>}
        {cur && !waiting && cur.runningSince == null && <button type="button" className="btn-primary flex-1" onClick={resume}>Продолжить</button>}
        {cur && cur.mode === "pomodoro" && cur.phase === "break" && !waiting && <button type="button" className="btn-secondary flex-1" onClick={() => { setNote(""); next(); }}>Пропустить перерыв</button>}
        {cur && <button type="button" className="btn-secondary flex-1" onClick={() => { remember(); setNote(""); stop(); }}>{cur.mode === "pomodoro" && (cur.phase === "break" || waiting) ? "Закончить" : "Стоп и сохранить"}</button>}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Таймер идёт, даже если закрыть страницу. Время записывается от одной минуты, перерывы не считаются. Монет за время нет — это статистика для тебя.
      </p>
    </section>
  );
}

function Ring({ share, brk, children }: { share: number; brk: boolean; children: React.ReactNode }) {
  const r = 108, c = 2 * Math.PI * r;
  return (
    <div className="relative flex h-[244px] w-[244px] items-center justify-center">
      <svg viewBox="0 0 244 244" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="122" cy="122" r={r} fill="none" stroke="var(--line-2)" strokeWidth="10" />
        <circle cx="122" cy="122" r={r} fill="none" stroke={brk ? "var(--green)" : "var(--pri)"} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - share)} style={share > 0 ? { transition: "stroke-dashoffset 1s linear" } : undefined} />
      </svg>
      <div className="relative flex flex-col items-center gap-1.5 text-center">{children}</div>
    </div>
  );
}

function Stepper({ label, value, step, range, onChange }: { label: string; value: number; step: number; range: readonly [number, number]; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.min(range[1], Math.max(range[0], n)));
  return (
    <div className="rounded-2xl border border-line p-2.5">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl bg-line-3" aria-label={`${label}: меньше`} disabled={value <= range[0]} onClick={() => set(value - step)}><I.Minus size={18} /></button>
        <span className="text-xl font-extrabold tabular-nums">{value}</span>
        <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl bg-line-3" aria-label={`${label}: больше`} disabled={value >= range[1]} onClick={() => set(value + step)}><I.Plus size={18} /></button>
      </div>
    </div>
  );
}
