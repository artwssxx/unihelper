"use client";

import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import type { ActiveAttempt } from "@/lib/mocks/client";
import { LETTERS, keyAction, pickAnswer, toggleStrike } from "@/lib/mocks/runnerUi";
import Calculator from "@/components/calc/Calculator";
import QuestionGrid from "./QuestionGrid";

type Check = { correct: boolean; answer: string; explanation: string; strategy?: string | null };

export default function SatView(props: {
  a: ActiveAttempt;
  setAnswer: (qid: string, v: string) => void;
  setStruck: (qid: string, letters: string[], answer?: string) => void;
  goTo: (i: number) => void;
  toggleFlag: (qid: string) => void;
  onReview: () => void;
}) {
  const { a } = props;
  const q = a.att.questions[a.cur];
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [hints, setHints] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [calc, setCalc] = useState(false);
  const [strikeMode, setStrikeMode] = useState(false);
  const given = q ? a.answers[q.id] ?? "" : "";
  const struck = q ? a.struck?.[q.id] ?? [] : [];
  const check = q ? checks[q.id] : undefined;
  const last = a.cur === a.att.questions.length - 1;
  const choices = q?.answerType === "mcq" ? q.choices?.length ?? 0 : 0;

  // Клавиши на компьютере: A–D — ответ, ← → — вопросы, F — флажок, X — зачёркивание.
  useEffect(() => {
    if (!q) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || !!t.closest("[data-calc]"));
      const act = keyAction({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, inField }, check ? 0 : choices);
      if (!act) return;
      e.preventDefault();
      if (act.type === "next" && !last) props.goTo(a.cur + 1);
      else if (act.type === "prev" && a.cur > 0) props.goTo(a.cur - 1);
      else if (act.type === "flag") props.toggleFlag(q.id);
      else if (act.type === "strike" && choices) setStrikeMode((x) => !x);
      else if (act.type === "answer") {
        const st = a.struck?.[q.id] ?? [];
        if (st.length) props.setStruck(q.id, pickAnswer(st, act.letter), act.letter);
        else props.setAnswer(q.id, act.letter);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, a.cur, a.struck, last, choices, check, props]);

  if (!q) return null;
  const flagged = a.flags.includes(q.id);
  const light = a.mode === "light";

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/mocks/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: a.att.token, qid: q!.id, ...body }),
      });
      return res.ok ? await res.json() : null;
    } finally {
      setBusy(false);
    }
  }

  const choose = (letter: string) => {
    if (check) return;
    if (struck.includes(letter)) props.setStruck(q.id, pickAnswer(struck, letter), letter);
    else props.setAnswer(q.id, letter);
  };
  const strike = (letter: string) => {
    const r = toggleStrike(struck, letter, given);
    props.setStruck(q.id, r.struck, r.given);
  };

  return (
    <main className="mx-auto flex max-w-[1240px] flex-wrap gap-7 px-4 pb-12 pt-7 sm:px-6">
      {calc && a.section === "math" && <Calculator onClose={() => setCalc(false)} />}
      <section className="min-w-0 flex-[999_1_560px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 min-w-11 items-center justify-center rounded-xl bg-inv px-2 text-lg font-extrabold text-white tabular-nums">{a.cur + 1}</span>
            <span className="text-sm font-bold text-muted">{`из ${a.att.questions.length}`}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {a.section === "math" && (
              <ToolBtn on={calc} onClick={() => setCalc((x) => !x)} icon={<I.Calc size={17} />} label="Калькулятор" />
            )}
            {choices > 0 && !check && (
              <ToolBtn on={strikeMode} onClick={() => setStrikeMode((x) => !x)} icon={<span className="text-[13px] font-extrabold line-through decoration-2">ABC</span>} label="Зачеркнуть" hint="X" />
            )}
            <ToolBtn on={flagged} tone="orange" onClick={() => props.toggleFlag(q.id)} icon={<I.Flag size={17} />} label={flagged ? "С флажком" : "Флажок"} hint="F" />
          </div>
        </div>

        <div className="mt-4 rounded-3xl border border-line bg-surface p-5 sm:p-8">
          {q.passage && <p className="mb-6 whitespace-pre-line border-b border-line-3 pb-6 text-[17px] leading-[1.75] text-ink">{q.passage}</p>}
          <p className="m-0 whitespace-pre-line text-[19px] font-semibold leading-[1.55] sm:text-[21px]">{q.stem}</p>

          {q.answerType === "mcq" ? (
            <div className="mt-7 flex flex-col gap-3" role="radiogroup" aria-label="Варианты ответа">
              {q.choices!.map((c, i) => {
                const letter = LETTERS[i];
                const state = check ? (letter === check.answer ? "correct" : letter === given ? "wrong" : undefined) : undefined;
                const off = struck.includes(letter);
                return (
                  <div key={letter} className="flex items-center gap-2.5">
                    <button
                      role="radio"
                      aria-checked={given === letter}
                      className={`opt transition-opacity ${off ? "opacity-45" : ""}`}
                      data-on={given === letter && !state}
                      data-state={state}
                      onClick={() => choose(letter)}
                    >
                      <b className={off ? "relative after:absolute after:left-[-3px] after:right-[-3px] after:top-1/2 after:h-[2px] after:-rotate-12 after:bg-current" : ""}>{letter}</b>
                      <span className={off ? "line-through decoration-2" : ""}>{c}</span>
                    </button>
                    {strikeMode && !check && (
                      <button
                        onClick={() => strike(letter)}
                        aria-pressed={off}
                        aria-label={off ? `Вернуть вариант ${letter}` : `Зачеркнуть вариант ${letter}`}
                        className={`flex h-10 w-10 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold ${off ? "border-ink bg-ink text-surface" : "border-line-2 bg-surface text-muted hover:border-ink hover:text-ink"}`}
                      >
                        {off ? <I.Undo size={15} /> : <span className="line-through decoration-2">{letter}</span>}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-7 max-w-xs">
              <label className="text-sm font-semibold text-muted" htmlFor={`spr-${q.id}`}>Впиши ответ (число)</label>
              <input
                id={`spr-${q.id}`}
                className="input mt-2 text-lg font-bold"
                inputMode="decimal"
                autoComplete="off"
                value={given}
                disabled={Boolean(check)}
                onChange={(e) => { const v = e.target.value.replace(/[^0-9.,\-−/]/g, ""); props.setAnswer(q.id, v.slice(0, /^[-−]/.test(v) ? 6 : 5)); }}
              />
              <p className="mt-2 text-[13px] text-muted">Дробью (3/4) или десятичной (0.75), до 5 символов, с минусом — до 6. Длинную десятичную обрежь или округли так, чтобы заполнить все символы (2/3 → .6666 или .6667).</p>
              {check && (
                <p className={`mt-2 text-sm font-bold ${check.correct ? "text-green" : "text-red"}`}>
                  {check.correct ? "Верно" : `Правильный ответ: ${check.answer}`}
                </p>
              )}
            </div>
          )}

          {light && (
            <div className="mt-6 flex flex-wrap gap-2.5">
              {!check && (
                <button className="btn-secondary py-2.5 text-sm" disabled={busy || hints[q.id] != null} onClick={async () => {
                  const r = await call({ hint: true });
                  if (r?.hint) setHints({ ...hints, [q.id]: r.hint });
                }}>
                  Подсказка
                </button>
              )}
              {!check && (
                <button className="btn-primary py-2.5 text-sm" disabled={busy || !given} onClick={async () => {
                  const r = await call({ answer: given });
                  if (r) setChecks({ ...checks, [q.id]: r });
                }}>
                  Проверить ответ
                </button>
              )}
            </div>
          )}
          {hints[q.id] && !check && <p className="mt-4 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-ink"><b>Подсказка:</b> {hints[q.id]}</p>}
          {check && (
            <div className={`mt-5 rounded-2xl px-5 py-4 text-[15px] leading-relaxed ${check.correct ? "bg-green-soft" : "bg-red-soft"}`}>
              <p className={`font-extrabold ${check.correct ? "text-green" : "text-red"}`}>{check.correct ? "Верно" : "Неверно"}</p>
              <p className="mt-1 text-ink">{check.explanation}</p>
              {check.strategy && <p className="mt-2 text-body"><b className="text-ink">Как решать такие задания.</b> {check.strategy}</p>}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button className="btn-secondary" disabled={a.cur === 0} onClick={() => props.goTo(a.cur - 1)}><I.ChevronLeft size={18} /> Назад</button>
          <span className="hidden text-center text-[12.5px] text-muted lg:block">
            <Kbd>A</Kbd>–<Kbd>D</Kbd> ответ · <Kbd>←</Kbd> <Kbd>→</Kbd> вопросы · <Kbd>F</Kbd> флажок · <Kbd>X</Kbd> зачеркнуть
          </span>
          {last ? (
            <button className="btn-primary" onClick={props.onReview}>Проверить ответы <I.ChevronRight size={18} /></button>
          ) : (
            <button className="btn-primary" onClick={() => props.goTo(a.cur + 1)}>Далее <I.ChevronRight size={18} /></button>
          )}
        </div>
      </section>

      <aside className="min-w-0 flex-[1_1_280px] space-y-4 lg:sticky lg:top-[120px] lg:self-start">
        <QuestionGrid a={a} goTo={props.goTo} onReview={props.onReview} />
        <p className="rounded-[18px] border border-dashed border-line-2 bg-line-3 p-4 text-[13px] leading-relaxed text-body">
          {a.exam === "sat" && a.att.module === 1 && a.att.totalModules > 1
            ? "Чем лучше ты решишь модуль 1, тем сложнее будет модуль 2 — и тем выше потолок балла."
            : "Не оставляй вопросы пустыми: за неверный ответ баллы не снимаются."}
        </p>
      </aside>
    </main>
  );
}

function ToolBtn({ on, onClick, icon, label, hint, tone = "primary" }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string; hint?: string; tone?: "primary" | "orange" }) {
  const active = tone === "orange" ? "border-orange bg-orange-soft text-orange-ink-2" : "border-primary bg-primary-soft text-primary-ink";
  return (
    <button onClick={onClick} aria-pressed={on} title={hint ? `${label} (${hint})` : label} className={`flex min-h-10 items-center gap-2 rounded-[10px] border-[1.5px] px-3.5 text-sm font-bold transition-colors ${on ? active : "border-line bg-surface text-ink hover:border-primary-mid"}`}>
      {icon}
      {label}
    </button>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex min-w-[22px] items-center justify-center rounded-md border border-line-2 bg-surface px-1.5 py-0.5 font-sans text-[11.5px] font-bold text-ink shadow-[0_1px_0_var(--line-2)]">{children}</kbd>;
}
