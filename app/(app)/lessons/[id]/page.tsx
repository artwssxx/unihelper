"use client";

import { addLessonMistakes } from "@/lib/reviewSync";
import Link from "next/link";
import { use } from "react";
import * as I from "@/components/icons";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import { update, useStore } from "@/lib/clientStore";
import { COURSES } from "@/lib/content/lessons";
import { useContent } from "@/lib/useContent";
import { usePlan } from "@/lib/auth";
import { ProGate } from "@/components/ProLock";
import LessonQuiz, { type QuizChecked } from "@/components/lessons/LessonQuiz";
import { lessonPassed } from "@/lib/certificates";
import LessonCalc from "@/components/lessons/LessonCalc";
import LessonNotes from "@/components/lessons/LessonNotes";
import { patchNote, toggleMark } from "@/lib/lessonNotes";

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { lessons: LESSONS } = useContent();
  const { limits } = usePlan();
  const lesson = LESSONS.find((l) => l.id === id);
  const store = useStore();

  if (!lesson) {
    return (
      <div className="mx-auto max-w-[820px] space-y-6">
        <PageHeader back={{ href: "/lessons", label: "Уроки" }} title="Урок не найден" />
        <EmptyState icon={<I.Play size={20} />} title="Такого урока нет" text="Возможно, его переименовали или убрали. Все уроки — в списке курсов." action={<Link href="/lessons" className="btn-primary px-4 py-2.5 text-sm">К урокам</Link>} />
      </div>
    );
  }
  const course = COURSES.find((c) => c.id === lesson.courseId)!;
  const progress = store?.lessons?.[lesson.id];
  const inCourse = LESSONS.filter((l) => l.courseId === lesson.courseId);
  const idx = inCourse.findIndex((l) => l.id === lesson.id);
  const next = inCourse[idx + 1];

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
  const note = store?.lessonNotes?.[lesson.id];
  const saved = Boolean(note?.saved);
  const marks = note?.marks ?? [];
  const setNote = (patch: Parameters<typeof patchNote>[2]) => update((s) => ({ lessonNotes: patchNote(s.lessonNotes, lesson.id, patch) }));

  return (
    <div className="mx-auto max-w-[820px] space-y-6 calc-shift">
      <PageHeader
        back={{ href: "/lessons", label: course.title }}
        eyebrow={<span className="uppercase">{`${course.topic} · урок ${idx + 1} из ${inCourse.length} · ${lesson.minutes} мин`}</span>}
        title={lesson.title}
        actions={
          <>
            {course.topic === "SAT Math" && <LessonCalc />}
            <button
              type="button"
              onClick={() => setNote({ saved: !saved })}
              aria-pressed={saved}
              className={`flex min-h-10 items-center gap-2 rounded-[12px] border px-3.5 py-2 text-sm font-bold ${saved ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface text-ink hover:border-primary-mid"}`}
            >
              <I.Bookmark size={17} filled={saved} />
              {saved ? "Сохранён" : "Сохранить"}
            </button>
          </>
        }
      />

      {lesson.videoId ? (
        <div className="aspect-video overflow-hidden rounded-[24px] bg-inv">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(lesson.videoId)}`}
            title={`Видео к уроку «${lesson.title}»`}
            allow="encrypted-media; picture-in-picture; fullscreen"
            loading="lazy"
          />
        </div>
      ) : (
        <p className="flex items-center gap-2.5 rounded-2xl bg-line-3 px-4 py-3 text-sm text-body">
          <I.Play size={18} className="flex-none text-primary" />
          Видео к этому уроку пока нет — всё главное в конспекте и мини-тесте.
        </p>
      )}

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
        <ul className="mt-4 space-y-1.5">
          {lesson.summary.map((s, i) => {
            const on = marks.includes(i);
            return (
              <li key={i} className={`-mx-2 flex items-start gap-3 rounded-xl px-2 py-1.5 text-[15px] leading-relaxed ${on ? "bg-orange-soft" : ""}`}>
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-primary-soft text-xs font-extrabold text-primary-ink">{i + 1}</span>
                <span className="min-w-0 flex-1">{s}</span>
                <button
                  type="button"
                  onClick={() => setNote({ marks: toggleMark(note, i) })}
                  aria-pressed={on}
                  aria-label={on ? `Снять отметку с пункта ${i + 1}` : `Отметить пункт ${i + 1} как важный`}
                  className={`-my-1 flex h-9 w-9 flex-none items-center justify-center rounded-lg hover:bg-line-3 ${on ? "text-orange" : "text-muted"}`}
                >
                  <I.Star size={18} filled={on} />
                </button>
              </li>
            );
          })}
        </ul>
        <label className="mt-5 flex min-h-9 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-[var(--pri)]" checked={Boolean(progress?.watched)} onChange={(e) => setProgress({ watched: e.target.checked })} />
          Конспект прочитан
        </label>
      </section>

      <LessonNotes lessonId={lesson.id} title={lesson.title} course={course.title} summary={lesson.summary} />

      {lesson.cards?.length ? (
        <Link href={`/flashcards/lesson-${lesson.id}`} className="card flex items-center justify-between gap-3 hover:border-primary">
          <span className="flex min-w-0 items-center gap-3">
            <I.Cards size={22} className="flex-none text-primary" />
            <span className="min-w-0">
              <span className="block font-extrabold">{`Карточки урока: ${lesson.cards.length}`}</span>
              <span className="text-sm text-body">Термины урока — в карточках с повторением по расписанию.</span>
            </span>
          </span>
          <I.ChevronRight size={18} className="flex-none text-muted" />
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
        <span className={`pill whitespace-normal ${passed ? "bg-green-soft text-green" : "bg-line-3 text-muted"}`}>{passed ? "Урок засчитан" : "Урок засчитывается при прочитанном конспекте и тесте от 60%"}</span>
        {next && <Link href={`/lessons/${next.id}`} className="btn-primary">Следующий урок <I.ArrowRight size={18} /></Link>}
      </div>
    </div>
  );
}
