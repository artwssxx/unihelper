"use client";

import { addLessonMistakes } from "@/lib/reviewSync";
import Link from "next/link";
import { use } from "react";
import * as I from "@/components/icons";
import { update, useStore } from "@/lib/clientStore";
import { COURSES } from "@/lib/content/lessons";
import { useContent } from "@/lib/useContent";
import { usePlan } from "@/lib/auth";
import { ProGate } from "@/components/ProLock";
import LessonQuiz, { type QuizChecked } from "@/components/lessons/LessonQuiz";
import { lessonPassed } from "@/lib/certificates";

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { lessons: LESSONS } = useContent();
  const { limits } = usePlan();
  const lesson = LESSONS.find((l) => l.id === id);
  const store = useStore();

  if (!lesson) {
    return <div className="card">Урок не найден. <Link href="/lessons" className="font-bold text-primary">К урокам</Link></div>;
  }
  const course = COURSES.find((c) => c.id === lesson.courseId)!;
  const progress = store?.lessons?.[lesson.id];
  const idx = LESSONS.filter((l) => l.courseId === lesson.courseId).findIndex((l) => l.id === lesson.id);
  const next = LESSONS.filter((l) => l.courseId === lesson.courseId)[idx + 1];

  const setProgress = (patch: { watched?: boolean; quizScore?: number }) =>
    update((s) => ({ lessons: { ...(s.lessons ?? {}), [lesson.id]: { watched: false, ...(s.lessons?.[lesson.id] ?? {}), ...patch } } }));

  function onChecked(r: QuizChecked) {
    setProgress({ quizScore: r.score });
    // Ошибки — в карточки повторения: вернутся по расписанию, пока не закрепятся.
    const exam = lesson!.courseId.startsWith("ielts") ? "ielts" : lesson!.courseId.startsWith("sat") ? "sat" : "other";
    addLessonMistakes(exam, [
      ...r.bank.filter((x) => !x.r.correct).map(({ q, r: res }) => ({ id: res.id, domain: q.domain ?? lesson!.domains[0] ?? "Другое", skill: q.skill, stem: q.stem, choices: q.choices, answer: res.answer, explanation: res.explanation ?? "" })),
      ...r.typed.filter((g) => !g.correct).map((g) => ({ id: `${lesson!.id}:${g.id}`, domain: g.question.domain ?? lesson!.domains[0] ?? course.title, stem: g.question.prompt, answer: g.expected, explanation: g.explanation, quiz: g.question })),
    ]);
  }

  const hasQuiz = lesson.quiz.length + (lesson.questions?.length ?? 0) > 0;
  const passed = lessonPassed(lesson, store?.lessons);

  return (
    <div className="mx-auto max-w-[880px] space-y-6">
      <Link href="/lessons" className="text-sm font-bold text-primary">← {course.title}</Link>
      <div>
        <div className="eyebrow">{course.topic.toUpperCase()} · {lesson.minutes} МИН</div>
        <h1 className="mt-2 text-[32px] font-extrabold tracking-tight">{lesson.title}</h1>
      </div>

      <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-[26px] bg-inv p-6 text-center text-white">
        <I.Play size={40} color="#F6B48E" />
        <p className="font-bold">Видео ментора скоро появится</p>
        <p className="max-w-sm text-sm text-navy-text">Пока — конспект урока ниже. {lesson.isPro ? "Полный курс будет доступен в Pro." : "Вводные уроки бесплатны."}</p>
      </div>

      {lesson.isPro && !limits.proLessons ? (
        <ProGate
          title="Урок из полного курса — в Pro"
          text="Вводные уроки каждого курса бесплатны. Этот откроется в Pro — или возьми Pro на день за UniCoins."
          coins="pro_day"
          onUnlocked={() => location.reload()}
          preview={
            <ul className="space-y-3">
              {lesson.summary.map((s, i) => <li key={i} className="flex gap-3 text-[15px]"><span className="font-extrabold text-primary">{i + 1}.</span>{s}</li>)}
            </ul>
          }
        />
      ) : (
      <>
      <section className="card">
        <h2 className="m-0 text-xl font-extrabold">Конспект</h2>
        <ul className="mt-4 space-y-3">
          {lesson.summary.map((s, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
              <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-primary-soft text-xs font-extrabold text-primary-ink">{i + 1}</span>
              {s}
            </li>
          ))}
        </ul>
        <label className="mt-5 flex items-center gap-3 text-sm font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-[var(--pri)]" checked={Boolean(progress?.watched)} onChange={(e) => setProgress({ watched: e.target.checked })} />
          Конспект прочитан
        </label>
      </section>

      {lesson.cards?.length ? (
        <Link href={`/flashcards/lesson-${lesson.id}`} className="card flex items-center justify-between gap-3 hover:border-primary">
          <span className="flex items-center gap-3">
            <I.Cards size={22} className="flex-none text-primary" />
            <span>
              <span className="block font-extrabold">Карточки урока: {lesson.cards.length}</span>
              <span className="text-sm text-body">Термины урока — в карточках с повторением по расписанию.</span>
            </span>
          </span>
          <span className="text-primary">→</span>
        </Link>
      ) : null}

      {hasQuiz && (
        <section className="card space-y-5">
          <h2 className="m-0 text-xl font-extrabold">Мини-тест</h2>
          <LessonQuiz lessonId={lesson.id} framed={false} onChecked={onChecked} />
        </section>
      )}
      </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`pill ${passed ? "bg-green-soft text-green" : "bg-bg text-muted"}`}>{passed ? "Урок засчитан" : "Урок засчитывается при прочитанном конспекте и тесте от 60%"}</span>
        {next && <Link href={`/lessons/${next.id}`} className="btn-primary">Следующий урок →</Link>}
      </div>
    </div>
  );
}
