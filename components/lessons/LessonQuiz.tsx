"use client";

import { track } from "@/lib/analytics";
import { useEffect, useState } from "react";
import type { PublicQuestion } from "@/lib/mocks/types";
import { apiFetch } from "@/lib/auth";
import { isAnswered, type PublicQuizQuestion, type QuizAnswer, type QuizGrade, type QuizQuestion } from "@/lib/quiz";
import QuizQuestionView from "@/components/quiz/QuizQuestionView";

const L = "ABCDEFGH";
export type BankResult = { id: string; correct: boolean; answer: string; explanation: string };
export type TypedResult = QuizGrade & { question: QuizQuestion };
export interface QuizChecked {
  score: number;
  bank: { q: PublicQuestion; r: BankResult; given: string }[];
  typed: TypedResult[];
}

/**
 * Мини-тест урока: вопросы из банка моков и вопросы разных типов (порядок, сопоставление, пропуски…).
 * Ответы приходят только после проверки на сервере. Работает и без регистрации (бесплатные курсы).
 */
export default function LessonQuiz({ lessonId, onScore, onChecked, framed = true }: {
  lessonId: string;
  onScore?: (score: number) => void;
  onChecked?: (r: QuizChecked) => void;
  /** Каждый вопрос в своей карточке (на сайте) или общим списком (внутри карточки урока). */
  framed?: boolean;
}) {
  const [qs, setQs] = useState<PublicQuestion[] | null>(null);
  const [typedQs, setTypedQs] = useState<PublicQuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, QuizAnswer>>({});
  const [results, setResults] = useState<{ results: BankResult[]; typed: TypedResult[]; score: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  function load() {
    setResults(null);
    setAnswers({});
    setTyped({});
    fetch(`/api/lessons?id=${encodeURIComponent(lessonId)}`)
      .then((r) => r.json())
      .then((j) => {
        setQs(j.questions ?? []);
        setTypedQs(j.typed ?? []);
      })
      .catch(() => setQs([]));
  }
  useEffect(load, [lessonId]);

  async function check() {
    setBusy(true);
    setError(false);
    const res = await apiFetch("/api/lessons", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: lessonId, answers, typed }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(true);
    const j = await res.json();
    setResults({ results: j.results ?? [], typed: j.typed ?? [], score: j.score });
    track("lesson_quiz", { lesson: lessonId, score: Math.round(j.score * 100) });
    onScore?.(j.score);
    onChecked?.({
      score: j.score,
      bank: ((j.results ?? []) as BankResult[]).map((r) => ({ q: qs!.find((x) => x.id === r.id)!, r, given: answers[r.id] ?? "" })).filter((x) => x.q),
      typed: j.typed ?? [],
    });
  }

  if (qs === null) return <p className="text-muted">Загружаем вопросы…</p>;
  const total = qs.length + typedQs.length;
  if (!total) return null;
  const res = (id: string) => results?.results.find((r) => r.id === id);
  const ready = qs.every((q) => answers[q.id]?.trim()) && typedQs.every((q) => isAnswered(q, typed[q.id]));
  const box = framed ? "card space-y-3" : "space-y-3 border-t border-line pt-5 first:border-0 first:pt-0";
  const right = results ? results.results.filter((r) => r.correct).length + results.typed.filter((g) => g.correct).length : 0;

  return (
    <div className="space-y-4">
      {qs.map((q, i) => {
        const r = res(q.id);
        return (
          <div key={q.id} className={box}>
            <div className="lbl uppercase">{`Вопрос ${i + 1}`}</div>
            {q.passage && <p className="whitespace-pre-line rounded-xl bg-line-3 px-4 py-3 text-[15px] text-body" translate="no">{q.passage}</p>}
            <p className="whitespace-pre-line font-semibold" translate="no">{q.stem}</p>
            {q.choices ? (
              <div className="grid gap-2">
                {q.choices.map((c, j) => {
                  const on = answers[q.id] === L[j];
                  return (
                    <button
                      key={j}
                      type="button"
                      disabled={Boolean(results)}
                      className="opt py-3 text-[15px]"
                      data-on={on && !r}
                      data-state={r ? (r.answer === L[j] ? "correct" : on ? "wrong" : undefined) : undefined}
                      onClick={() => setAnswers({ ...answers, [q.id]: L[j] })}
                    >
                      <b>{L[j]}</b>
                      <span translate="no">{c}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <input className="input max-w-[220px]" aria-label="Ответ" disabled={Boolean(results)} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Ответ" />
            )}
            {r && (
              <p className={`rounded-xl px-4 py-3 text-sm ${r.correct ? "bg-green-soft" : "bg-red-soft"}`}>
                <b>{r.correct ? "Верно." : `Правильный ответ: ${r.answer}.`}</b> <span translate="no">{r.explanation}</span>
              </p>
            )}
          </div>
        );
      })}
      {typedQs.map((q, i) => (
        <div key={q.id} className={box}>
          <div className="lbl uppercase">{`Вопрос ${qs.length + i + 1}`}</div>
          <QuizQuestionView q={q} value={typed[q.id]} onChange={(a) => setTyped((t) => ({ ...t, [q.id]: a }))} grade={results?.typed.find((g) => g.id === q.id)} />
        </div>
      ))}
      {error && <p className="text-sm font-semibold text-red" role="alert">Не получилось проверить. Проверь интернет и попробуй ещё раз.</p>}
      {results ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-lg font-extrabold">{`Результат: ${right} из ${total}`}</p>
          <button type="button" className="btn-secondary py-2.5 text-sm" onClick={load}>Пройти ещё раз</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={busy || !ready} onClick={check}>{busy ? "Проверяем…" : "Проверить ответы"}</button>
          {!ready && !busy && <span className="text-sm text-muted">Ответь на все вопросы, чтобы проверить.</span>}
        </div>
      )}
    </div>
  );
}
