"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import * as I from "@/components/icons";
import { ScoreBar } from "@/components/ScoreHero";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import { fmtOf } from "@/lib/format";
import { answerCard, checkAnswer, dueCards, examLabel, mastery, nextDue, SESSION_SIZE, topicLabel, type ReviewCard } from "@/lib/reviewCards";
import { gradeQuestion, isAnswered, publicQuestion, type QuizAnswer, type QuizGrade } from "@/lib/quiz";
import QuizQuestionView from "@/components/quiz/QuizQuestionView";
import { syncMockMistakes } from "@/lib/reviewSync";

const L = ["A", "B", "C", "D", "E", "F"];

/** Повторение ошибок по расписанию повторений: карточка за карточкой, верно — вернётся через дни, ошибка — через 10 минут. */
export default function ReviewPage() {
  const store = useStore();
  const [now, setNow] = useState<Date | null>(null);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [pos, setPos] = useState(0);
  const [given, setGiven] = useState("");
  const [shown, setShown] = useState<{ correct: boolean } | null>(null);
  const [stats, setStats] = useState({ done: 0, right: 0 });
  const [added, setAdded] = useState(0);
  // Вопрос урока другого типа: свой ответ и разбор; задача с числами каждый раз с новыми значениями.
  const [typed, setTyped] = useState<QuizAnswer | undefined>();
  const [typedGrade, setTypedGrade] = useState<QuizGrade | null>(null);
  const [seed, setSeed] = useState(1);

  useEffect(() => {
    setAdded(syncMockMistakes());
    setNow(new Date());
  }, []);
  const cards = useMemo(() => store?.cards ?? [], [store?.cards]);
  const due = now ? dueCards(cards, now) : [];
  const card: ReviewCard | undefined = queue ? cards.find((c) => c.id === queue[pos]) : undefined;
  const passage = card?.passageRef ? store?.cardTexts?.[card.passageRef] : undefined;

  function start() {
    setQueue(due.slice(0, SESSION_SIZE).map((c) => c.id));
    setPos(0);
    setStats({ done: 0, right: 0 });
    setGiven("");
    setShown(null);
    track("review_start", { due: due.length });
  }
  function submit(answer: string) {
    if (!card || shown) return;
    const correct = checkAnswer(card, answer);
    setGiven(answer);
    setShown({ correct });
    setStats((s) => ({ done: s.done + 1, right: s.right + (correct ? 1 : 0) }));
    update((s) => ({ cards: (s.cards ?? []).map((c) => (c.id === card.id ? answerCard(c, correct) : c)) }));
  }
  function next() {
    setShown(null);
    setGiven("");
    setTyped(undefined);
    setTypedGrade(null);
    setSeed(Math.floor(Math.random() * 2 ** 30) + 1);
    setPos((p) => p + 1);
  }
  function submitTyped() {
    if (!card?.quiz || shown) return;
    const g = gradeQuestion(card.quiz, { ...typed, seed });
    setTypedGrade(g);
    setShown({ correct: g.correct });
    setStats((s) => ({ done: s.done + 1, right: s.right + (g.correct ? 1 : 0) }));
    update((s) => ({ cards: (s.cards ?? []).map((c) => (c.id === card.id ? answerCard(c, g.correct) : c)) }));
  }

  if (!now) return <div className="card h-64 animate-pulse" aria-busy />;
  const finished = queue && pos >= queue.length;
  const m = mastery(cards, now);
  const nd = nextDue(cards, now);

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/lessons", label: "Уроки" }}
        title="Повторение ошибок"
        lead={
          <>
            <p>Вопросы, где ты ошибся в моках и мини-тестах уроков, возвращаются по расписанию повторений: ответил верно — следующий раз через несколько дней, ошибся — через 10 минут. Так ошибки закрепляются, а не забываются.</p>
            {added > 0 && <p className="mt-2 text-sm font-semibold text-green" role="status">{`Добавлено новых карточек из моков: ${added}.`}</p>}
          </>
        }
      />

      {!cards.length ? (
        <EmptyState
          icon={<I.Flip size={20} />}
          title="Карточек пока нет"
          text="Они появятся после мока или мини-теста урока — из вопросов, где был неверный ответ."
          action={<Link className="btn-primary px-4 py-2.5 text-sm" href="/mocks">Пройти мок</Link>}
        />
      ) : !queue || finished ? (
        <section className="card space-y-3">
          {finished && <p className="text-lg font-extrabold">{`Занятие закончено: верно ${fmtOf(stats.right, stats.done)}.`}</p>}
          <p className="text-body">
            {due.length
              ? `Ошибки к повторению: ${due.length}. За одно занятие — до ${SESSION_SIZE}.`
              : nd
              ? `Ошибки на сегодня повторены. Следующие — ${new Date(nd).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.`
              : "Ошибки на сегодня повторены."}
          </p>
          <button className="btn-primary" disabled={!due.length} onClick={() => { setNow(new Date()); start(); }}>{finished ? "Ещё одно занятие" : "Начать повторение"}</button>
        </section>
      ) : card ? (
        <section className="card space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-muted">
              <span className="font-bold text-ink">{fmtOf(pos + 1, queue.length)}</span>
              <span>{`${examLabel(card.exam)} · ${topicLabel(card)} · ${card.source === "mock" ? "из мока" : "из урока"}`}</span>
            </div>
            <div className="h-[6px] rounded-full bg-line-2" aria-hidden><div className="h-[6px] rounded-full bg-primary" style={{ width: `${((pos + 1) / queue.length) * 100}%` }} /></div>
          </div>
          {passage && (
            <details className="group rounded-2xl bg-line-3 p-3 text-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-bold [&::-webkit-details-marker]:hidden">
                Текст к вопросу <I.ChevronDown size={16} className="text-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 whitespace-pre-line leading-relaxed" translate="no">{passage}</p>
            </details>
          )}
          {card.quiz ? (
            <>
              <QuizQuestionView q={publicQuestion(card.quiz, seed)} value={typed} onChange={setTyped} grade={typedGrade ?? undefined} />
              {!shown && <button className="btn-primary" disabled={!isAnswered(publicQuestion(card.quiz, seed), typed)} onClick={submitTyped}>Ответить</button>}
            </>
          ) : (
          <>
          <p className="whitespace-pre-line text-[16px] font-semibold leading-relaxed" translate="no">{card.stem}</p>
          {card.choices?.length ? (
            <div className="grid gap-2">
              {card.choices.map((c, i) => {
                const letter = L[i];
                const isAnswer = shown && letter === card.answer.toUpperCase();
                const isGiven = shown && letter === given;
                return (
                  <button key={letter} type="button" className={`chip flex gap-2 text-left ${isAnswer ? "border-green bg-green-soft" : isGiven ? "border-red bg-red-soft" : ""}`} disabled={Boolean(shown)} onClick={() => submit(letter)}>
                    <b className="w-5 flex-none">{letter}</b><span translate="no">{c}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); submit(given); }}>
              <input className="input max-w-xs" value={given} disabled={Boolean(shown)} onChange={(e) => setGiven(e.target.value)} aria-label="Ответ" placeholder="Ответ" />
              {!shown && <button className="btn-primary" disabled={!given.trim()}>Ответить</button>}
            </form>
          )}
          </>
          )}
          {shown && (
            <div className={`space-y-1.5 rounded-2xl p-3 text-sm ${shown.correct ? "bg-green-soft" : "bg-red-soft"}`} role="status">
              <b className={`flex items-center gap-1.5 ${shown.correct ? "text-green" : "text-red"}`}>
                {shown.correct ? <I.Check size={16} /> : <I.Warn size={16} color="currentColor" />}
                {shown.correct ? "Верно — вернётся через несколько дней" : card.quiz ? "Вернётся через 10 минут" : `Неверно. Правильный ответ: ${card.answer} — вернётся через 10 минут`}
              </b>
              {card.explanation && !card.quiz && <p className="text-ink-2" translate="no">{card.explanation}</p>}
            </div>
          )}
          {shown && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={next}>{pos + 1 < queue.length ? "Дальше" : "Закончить"}</button>
              {!shown.correct && (
                <Link className="btn-secondary" href={`/assistant?q=${encodeURIComponent(`Объясни, почему в этом вопросе правильный ответ ${card.answer}, а не ${given || "мой"}: ${card.stem.slice(0, 500)}`)}`}>Спросить Юни</Link>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="card flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          Карточка не найдена.
          <button className="btn-secondary px-4 py-2 text-sm" onClick={next}>Дальше</button>
        </section>
      )}

      {m.length > 0 && (
        <section className="card">
          <h2 className="m-0 text-xl font-extrabold">Освоение тем</h2>
          <p className="mt-1 text-sm text-muted">Удержится ли тема в памяти через неделю, из 100 — по карточкам ошибок. Растёт, когда отвечаешь верно с перерывами в несколько дней.</p>
          <div className="mt-4 space-y-3.5">
            {m.map((x) => (
              <ScoreBar
                key={`${x.exam}${x.domain}`}
                label={x.domain}
                value={x.reviewed ? `${x.score} из 100` : "ещё не повторял"}
                share={x.reviewed ? x.score / 100 : null}
                note={x.due ? `${examLabel(x.exam)} · карточек: ${x.cards}, к повторению: ${x.due}` : `${examLabel(x.exam)} · карточек: ${x.cards}`}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
