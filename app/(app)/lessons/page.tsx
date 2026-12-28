"use client";

import Link from "next/link";
import ReviewBanner from "@/components/review/ReviewBanner";
import { Fragment, useState } from "react";
import * as I from "@/components/icons";
import { ProBadge } from "@/components/ProLock";
import PageHeader from "@/components/ui/PageHeader";
import { usePlan } from "@/lib/auth";
import { useStore } from "@/lib/clientStore";
import { COURSES } from "@/lib/content/lessons";
import { certificateEnabled, lessonPassed } from "@/lib/certificates";
import CourseCertificate from "@/components/lessons/CourseCertificate";
import { fmtOf } from "@/lib/format";
import { lessonsForDomainsIn, useContent } from "@/lib/useContent";
import { hasContent } from "@/lib/lessonNotes";

const TOPIC_TABS = ["all", "SAT Math", "SAT Reading & Writing", "IELTS", "Эссе и гранты"] as const;

export default function LessonsPage() {
  const store = useStore();
  const { lessons: LESSONS } = useContent();
  const { limits } = usePlan();
  const [topic, setTopic] = useState<string>("all");
  const progress = store?.lessons ?? {};
  const lastWeak = [...(store?.mocks ?? [])].filter((m) => m.status === "completed" && m.weakDomains?.length).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  const recommended = lastWeak ? lessonsForDomainsIn(LESSONS, lastWeak.weakDomains ?? []) : [];
  const courses = COURSES.filter((c) => topic === "all" || c.topic === topic);
  const locked = (isPro: boolean) => isPro && !limits.proLessons;
  const notes = store?.lessonNotes ?? {};
  const notesCount = LESSONS.filter((l) => hasContent(notes[l.id])).length;

  // Повторение и карточки — компактно и ниже первого курса: первый урок виден на телефоне сразу.
  const tools = (
    <div className="flex flex-wrap gap-3 [&>*]:flex-[1_1_340px]">
      <ReviewBanner />
      <Link href="/flashcards" className="card lift flex flex-col gap-3 p-5 hover:border-primary-mid sm:flex-row sm:items-center sm:gap-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary"><I.Cards size={20} /></span>
        <span className="min-w-0 flex-1">
          <b className="block text-[16px]">Флеш-карточки</b>
          <span className="mt-0.5 block text-sm text-body">Слова IELTS и SAT, связки для эссе, формулы и свои колоды — с повторением по расписанию.</span>
        </span>
        <span className="btn-secondary flex-none self-start px-4 py-2 text-sm sm:self-center">Открыть</span>
      </Link>
      <Link href="/lessons/notes" className="card lift flex flex-col gap-3 p-5 hover:border-primary-mid sm:flex-row sm:items-center sm:gap-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-orange-soft text-orange"><I.Note size={20} /></span>
        <span className="min-w-0 flex-1">
          <b className="block text-[16px]">{notesCount ? `Мои заметки: ${notesCount}` : "Мои заметки"}</b>
          <span className="mt-0.5 block text-sm text-body">Заметки к урокам, важные пункты конспектов и сохранённые уроки — с поиском.</span>
        </span>
        <span className="btn-secondary flex-none self-start px-4 py-2 text-sm sm:self-center">Открыть</span>
      </Link>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Короткие уроки по слабым темам"
        lead="5–15 минут на урок и мини-тест из того же банка, что и моки. Урок засчитан, когда конспект прочитан и тест сдан от 60%."
      />

      <div className="tabs-row" role="radiogroup" aria-label="Тема">
        {TOPIC_TABS.map((t) => (
          <button key={t} role="radio" aria-checked={topic === t} className="chip whitespace-nowrap px-4 py-2 text-sm" data-on={topic === t} onClick={() => setTopic(t)}>
            {t === "all" ? "Все темы" : t}
          </button>
        ))}
      </div>

      {recommended.length > 0 && (
        <section className="inv-card rounded-[24px] p-5 sm:p-6">
          <h2 className="m-0 text-xl font-extrabold">Тебе нужны эти уроки</h2>
          <p className="mt-1 text-sm text-navy-text">По темам с низкой точностью в последнем моке.</p>
          <div className="mt-4 grid gap-2.5 md:grid-cols-3">
            {recommended.map((l) => (
              <Link key={l.id} href={`/lessons/${l.id}`} className="flex min-h-14 items-center gap-3 rounded-2xl bg-navy-2 px-4 py-3 hover:bg-navy-line">
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold">{l.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-sm text-navy-text">
                    {locked(l.isPro) && <I.Lock size={14} />}
                    {locked(l.isPro) ? `${l.minutes} мин · Pro` : `${l.minutes} мин`}
                  </span>
                </span>
                <I.ChevronRight size={18} className="flex-none text-navy-text" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-6">
        {courses.map((c, ci) => {
          const ls = LESSONS.filter((l) => l.courseId === c.id);
          const done = ls.filter((l) => lessonPassed(l, progress)).length;
          return (
            <Fragment key={c.id}>
              <section className="card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="m-0 text-xl font-extrabold">{c.title}</h2>
                    <p className="mt-1 text-sm text-body">{c.description}</p>
                  </div>
                  <span className="pill bg-line-3 text-muted">{`Пройдено ${fmtOf(done, ls.length)} · ${c.language === "ru" ? "русский" : "oʻzbekcha"}`}</span>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {ls.map((l) => {
                    const p = progress[l.id];
                    const passed = lessonPassed(l, progress);
                    const closed = locked(l.isPro);
                    return (
                      <Link key={l.id} href={`/lessons/${l.id}`} className="lift flex items-center gap-4 rounded-2xl border border-line p-4">
                        <div className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${passed ? "bg-green-soft text-green" : closed ? "bg-line-3 text-muted" : "bg-primary-soft text-primary"}`}>
                          {passed ? <I.Check /> : closed ? <I.Lock /> : <I.Play />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold">{l.title}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                            <span>{`${l.minutes} мин`}</span>
                            {closed ? <ProBadge /> : !l.isPro && <span>бесплатно</span>}
                            {p?.quizScore != null && <span>{`тест ${Math.round(p.quizScore * 100)}%`}</span>}
                            {notes[l.id]?.saved && <span className="flex items-center gap-1 text-primary"><I.Bookmark size={13} filled />сохранён</span>}
                            {notes[l.id]?.text.trim() && <span className="flex items-center gap-1"><I.Note size={13} />заметка</span>}
                          </div>
                        </div>
                        <I.ChevronRight size={18} className="flex-none text-muted" />
                      </Link>
                    );
                  })}
                </div>
                {certificateEnabled(c) && <CourseCertificate courseId={c.id} done={done} total={ls.length} />}
              </section>
              {ci === 0 && tools}
            </Fragment>
          );
        })}
        {courses.length === 0 && tools}
      </div>
    </div>
  );
}
