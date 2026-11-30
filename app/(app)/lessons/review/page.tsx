"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, Warn } from "@/components/icons";
import { track } from "@/lib/analytics";
import { update, useStore } from "@/lib/clientStore";
import { answerCard, checkAnswer, dueCards, examLabel, mastery, nextDue, SESSION_SIZE, type ReviewCard } from "@/lib/reviewCards";
import { gradeQuestion, isAnswered, publicQuestion, type QuizAnswer, type QuizGrade } from "@/lib/quiz";
import QuizQuestionView from "@/components/quiz/QuizQuestionView";
import { syncMockMistakes } from "@/lib/reviewSync";

const L = ["A", "B", "C", "D", "E", "F"];

/** Повторение ошибок по FSRS: карточка за карточкой, верно — вернётся через дни, ошибка — через 10 минут. */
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

  return (
    <div className="space-y-6">
      <section>
        <Link href="/lessons" className="text-sm font-bold text-primary">← Уроки</Link>
        <div className="eyebrow mt-3">ПОВТОРЕНИЕ</div>
        <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[42px]">Повторение ошибок</h1>
        <p className="mt-2 max-w-[720px] text-body">Вопросы, где ты ошибся в моках и мини-тестах уроков, возвращаются по расписанию FSRS: ответил верно — следующий раз через несколько дней, ошибся — через 10 минут. Так ошибки закрепляются, а не забываются.</p>
        {added > 0 && <p className="mt-2 text-sm font-semibold text-green" role="status">Добавлено новых карточек из моков: {added}.</p>}
      </section>

      {!cards.length ? (
        <section className="card space-y-2 text-sm text-body">
          <p>Карточек пока нет. Они появятся после мока или мини-теста урока — из вопросов, где был неверный ответ.</p>
          <div className="flex flex-wrap gap-2"><Link className="btn-primary px-4 py-2 text-sm" href="/mocks">Пройти мок</Link><Link className="btn-secondary px-4 py-2 text-sm" href="/lessons">Уроки</Link></div>
        </section>
      ) : !queue || finished ? (
        <section className="card space-y-3">
          {finished && (
            <p className="text-lg font-extrabold">Сессия закончена: {stats.right} из {stats.done} верно.</p>
          )}
          <p className="text-body">{due.length ? `К повторению сейчас: ${due.length}. За раз — до ${SESSION_SIZE}.` : `На сейчас всё повторено.${nextDue(cards, now) ? ` Следующие карточки — ${new Date(nextDue(cards, now)!).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.` : ""}`}</p>
          <button className="btn-primary" disabled={!due.length} onClick={() => { setNow(new Date()); start(); }}>{finished ? "Ещё сессию" : "Начать повторение"}</button>
        </section>
      ) : card ? (
        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-2 text-sm text-muted">
            <span>{pos + 1} из {queue.length} · {examLabel(card.exam)} · <span translate="no">{card.domain}</span></span>
            <span>{card.source === "mock" ? "из мока" : "из урока"}</span>
          </div>
          {passage && (
            <details className="rounded-2xl bg-line-3 p-3 text-sm">
              <summary className="cursor-pointer font-bold">Текст к вопросу</summary>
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
                {shown.correct ? <Check size={16} /> : <Warn size={16} color="currentColor" />}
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
        <section className="card text-sm text-muted">Карточка не найдена. <button className="font-bold text-primary" onClick={next}>Дальше</button></section>
      )}

      {m.length > 0 && (
        <section className="card">
          <h2 className="m-0 text-lg font-extrabold">Освоение тем</h2>
          <p className="mt-1 text-sm text-muted">Удержится ли тема в памяти через неделю, из 100 — по карточкам ошибок. Растёт, когда отвечаешь верно с перерывами в несколько дней.</p>
          <ul className="mt-3 space-y-2.5">
            {m.map((x) => (
              <li key={`${x.exam}${x.domain}`}>
                <div className="flex items-center justify-between gap-2 text-sm"><span><b translate="no">{x.domain}</b> <span className="text-muted">· {examLabel(x.exam)} · карточек {x.cards}{x.due ? `, к повторению ${x.due}` : ""}</span></span><b className="tabular-nums">{x.score} из 100</b></div>
                <div className="mt-1 h-[6px] rounded-full bg-line-2"><div className={`h-[6px] rounded-full ${x.score >= 70 ? "bg-green" : x.score >= 40 ? "bg-primary" : "bg-orange"}`} style={{ width: `${x.score}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
