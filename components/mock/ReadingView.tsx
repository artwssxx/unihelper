"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";
import type { ActiveAttempt } from "@/lib/mocks/client";
import { LETTERS, moduleStats } from "@/lib/mocks/runnerUi";
import PassageMarker from "./PassageMarker";
import { FlagDot } from "./ReviewScreen";
import { strategyFor } from "@/lib/mocks/hints";

const SIZES = [15, 16, 18, 20];
const SIZE_KEY = "uh-reading-fs";

// Как на компьютерном IELTS: текст слева, вопросы справа, внизу — все вопросы по частям.
export default function ReadingView(props: {
  a: ActiveAttempt;
  setAnswer: (qid: string, v: string) => void;
  goTo: (i: number) => void;
  toggleFlag: (qid: string) => void;
  onReview: () => void;
  /** Лёгкий режим: у каждого блока вопросов — «Как решать такие задания». */
  light?: boolean;
}) {
  const { a } = props;
  const passages = a.att.passages ?? [];
  const curQ = a.att.questions[a.cur];
  const pid = curQ?.passageId ?? passages[0]?.id;
  const passage = passages.find((p) => p.id === pid) ?? passages[0];
  const qs = a.att.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.passageId === passage?.id);
  const stats = moduleStats(a.att.questions.map((q) => q.id), a.answers, a.flags);
  // Размер текста — как «Text size» на компьютерном экзамене; запоминается на этом устройстве.
  const [fs, setFs] = useState(1);
  useEffect(() => {
    const v = Number(localStorage.getItem(SIZE_KEY));
    if (v >= 0 && v < SIZES.length) setFs(v);
  }, []);
  const size = (d: number) => {
    const n = Math.max(0, Math.min(SIZES.length - 1, fs + d));
    setFs(n);
    try { localStorage.setItem(SIZE_KEY, String(n)); } catch {}
  };
  // Выбранный внизу вопрос прокручивается в колонке вопросов.
  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    listRef.current?.querySelector(`[data-q="${a.cur}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [a.cur]);

  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6" style={{ ["--passage-fs" as string]: `${SIZES[fs] + 1}px` }}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="tabs-row" role="tablist" aria-label="Тексты">
          {passages.map((p, idx) => {
            const first = a.att.questions.findIndex((q) => q.passageId === p.id);
            const on = p.id === passage?.id;
            const cnt = a.att.questions.filter((q) => q.passageId === p.id);
            const ans = cnt.filter((q) => (a.answers[q.id] ?? "") !== "").length;
            return (
              <button
                key={p.id}
                role="tab"
                aria-selected={on}
                onClick={() => props.goTo(first)}
                className={`min-h-10 rounded-xl px-4 text-sm font-bold ${on ? "bg-primary text-white" : "border border-line bg-surface text-ink hover:border-primary-mid"}`}
              >
                {`Часть ${idx + 1}`} <span className={`ml-1 tabular-nums ${on ? "text-white/80" : "text-muted"}`}>{`${ans}/${cnt.length}`}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="Размер текста">
          <span className="mr-1 text-[13px] font-semibold text-muted">Текст</span>
          <button onClick={() => size(-1)} disabled={fs === 0} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-[13px] font-extrabold disabled:opacity-40" aria-label="Мельче">A−</button>
          <button onClick={() => size(1)} disabled={fs === SIZES.length - 1} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-[16px] font-extrabold disabled:opacity-40" aria-label="Крупнее">A+</button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <article className="rounded-3xl border border-line bg-surface p-6 lg:max-h-[calc(100vh-260px)] lg:overflow-y-auto">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-extrabold">{passage?.title}</h2>
            <span className="text-xs text-muted">Выдели текст — подсветить, подчеркнуть или оставить заметку</span>
          </div>
          {passage && <PassageMarker attemptId={a.att.attemptId} passageId={passage.id} text={passage.text} />}
        </article>
        <section ref={listRef} className="space-y-4 lg:max-h-[calc(100vh-260px)] lg:overflow-y-auto lg:pr-1" style={{ fontSize: SIZES[fs] }}>
          {qs.map(({ q, i }) => {
            const given = a.answers[q.id] ?? "";
            const flagged = a.flags.includes(q.id);
            return (
              <div key={q.id} className="space-y-3" data-q={i}>
                {q.group && <p className="rounded-xl bg-primary-soft px-4 py-3 text-[0.9em] font-semibold leading-relaxed text-primary-ink">{q.group}</p>}
                {q.group && props.light && strategyFor(q) && (
                  <details className="rounded-xl border border-line px-4 py-2.5 text-[0.88em] leading-relaxed text-body">
                    <summary className="cursor-pointer font-bold text-ink">Как решать такие задания</summary>
                    <p className="mt-1.5">{strategyFor(q)}</p>
                  </details>
                )}
                <div
                  className={`rounded-2xl border-[1.5px] bg-surface p-4 transition-colors ${i === a.cur ? "border-primary" : "border-line"}`}
                  onFocus={() => i !== a.cur && props.goTo(i)}
                  onClick={() => i !== a.cur && props.goTo(i)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold leading-relaxed">
                      <span className="mr-2 inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-inv px-1.5 text-[13px] font-extrabold text-white">{i + 1}</span>
                      {q.stem}
                    </p>
                    <button
                      onClick={(e) => { e.stopPropagation(); props.toggleFlag(q.id); }}
                      aria-pressed={flagged}
                      aria-label={`Флажок на вопрос ${i + 1}`}
                      title="Флажок — вернуться позже"
                      className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg border-[1.5px] ${flagged ? "border-orange bg-orange-soft text-orange-ink-2" : "border-line text-muted hover:text-ink"}`}
                    >
                      <I.Flag size={16} />
                    </button>
                  </div>
                  {q.answerType === "mcq" ? (
                    <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label={`Ответ на вопрос ${i + 1}`}>
                      {q.choices!.map((c, ci) => {
                        const on = given === LETTERS[ci];
                        return (
                          <button
                            key={c}
                            role="radio"
                            aria-checked={on}
                            onClick={() => props.setAnswer(q.id, LETTERS[ci])}
                            className={`flex w-full items-center gap-3 rounded-xl border-[1.5px] px-3 py-2.5 text-left font-semibold transition-colors ${
                              on ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface hover:border-primary-mid"
                            }`}
                          >
                            <b className={`flex h-7 w-7 flex-none items-center justify-center rounded-lg border-[1.5px] text-[13px] font-extrabold ${on ? "border-primary bg-primary text-white" : "border-line-2"}`}>{LETTERS[ci]}</b>
                            <span className="leading-snug">{c}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      className="input mt-3"
                      style={{ fontSize: "inherit" }}
                      placeholder="Твой ответ"
                      autoComplete="off"
                      spellCheck={false}
                      aria-label={`Ответ на вопрос ${i + 1}`}
                      value={given}
                      onChange={(e) => props.setAnswer(q.id, e.target.value.slice(0, 60))}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>

      {/* Внизу — все вопросы по частям, как на компьютерном IELTS. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-solid/95 shadow-[0_-10px_30px_-20px_rgba(14,26,58,.5)]" aria-label="Навигация по вопросам">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-2.5 sm:px-6">
          <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line bg-surface disabled:opacity-40" disabled={a.cur === 0} onClick={() => props.goTo(a.cur - 1)} aria-label="Предыдущий вопрос">
            <I.ChevronLeft size={18} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto py-1.5">
            {passages.map((p, pi) => (
              <div key={p.id} className="flex flex-none items-center gap-1">
                <span className="mr-1 text-[12px] font-extrabold uppercase tracking-[0.06em] text-muted">{`Ч. ${pi + 1}`}</span>
                {stats.list.filter((s) => a.att.questions[s.index].passageId === p.id).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => props.goTo(s.index)}
                    aria-label={`Вопрос ${s.index + 1}${s.answered ? ", отвечено" : ""}${s.flagged ? ", с флажком" : ""}`}
                    aria-current={s.index === a.cur ? "step" : undefined}
                    className={`relative h-8 min-w-8 rounded-lg border px-1 text-[12px] font-bold tabular-nums ${
                      s.index === a.cur ? "border-primary bg-primary text-white" : s.answered ? "border-primary-soft-2 bg-primary-soft text-primary-ink" : "border-line bg-surface"
                    }`}
                  >
                    {s.index + 1}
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
