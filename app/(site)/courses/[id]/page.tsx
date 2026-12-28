import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as I from "@/components/icons";
import LessonCalc from "@/components/lessons/LessonCalc";
import LessonQuiz from "@/components/lessons/LessonQuiz";
import { ProfileCta, ShareTelegram, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import StickyCta from "@/components/site/StickyCta";
import PageHeader from "@/components/ui/PageHeader";
import { COURSES, type Lesson } from "@/lib/content/lessons";
import { getContent } from "@/lib/server/contentStore";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

async function load(id: string) {
  const lessons = (await getContent("lessons")) as Lesson[];
  const lesson = lessons.find((l) => l.id === id);
  return { lessons, lesson };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { lesson } = await load(id);
  if (!lesson) return { title: "Урок не найден — UniHelper" };
  const course = COURSES.find((c) => c.id === lesson.courseId);
  return {
    title: `${lesson.title} — ${course?.title ?? "курс"} | UniHelper`,
    description: lesson.summary[0] ?? course?.description,
    alternates: { canonical: `${SITE_URL}/courses/${lesson.id}` },
  };
}

export default async function PublicLesson({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { lessons, lesson } = await load(id);
  if (!lesson) notFound();
  const course = COURSES.find((c) => c.id === lesson.courseId);
  const siblings = lessons.filter((l) => l.courseId === lesson.courseId);
  const next = siblings[siblings.findIndex((l) => l.id === lesson.id) + 1];

  return (
    <div className="min-h-screen">
      <SiteHeader active="/courses" />
      <main className="calc-shift mx-auto max-w-[860px] space-y-6 px-4 pt-4 sm:px-6 sm:pt-6">
        <PageHeader
          back={{ href: "/courses", label: course?.title ?? "Курсы" }}
          eyebrow={<span className="uppercase">{`${course?.topic ?? "Урок"} · ${lesson.minutes} мин`}</span>}
          title={lesson.title}
          actions={course?.topic === "SAT Math" && !lesson.isPro ? <LessonCalc /> : undefined}
        />

        {lesson.isPro ? (
          <div className="card space-y-3">
            <span className="pill gap-1 bg-line-3 text-muted"><I.Lock size={12} />Урок Pro</span>
            <p className="text-body">Этот урок входит в тариф Pro: полный конспект, мини-тест с разбором и рекомендации по твоим ошибкам в моках.</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-body">
              {lesson.summary.slice(0, 1).map((s, i) => <li key={i}>{s}</li>)}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Link href="/pricing" className="btn-primary">Смотреть тарифы</Link>
              <Link href="/courses" className="btn-secondary">Бесплатные уроки</Link>
            </div>
          </div>
        ) : (
          <>
            <section className="card space-y-3" aria-labelledby="summary">
              <h2 id="summary" className="text-lg font-extrabold">{`Главное за ${lesson.minutes} минут`}</h2>
              <ol className="space-y-3">
                {lesson.summary.map((s, i) => (
                  <li key={i} className="flex gap-3 text-[16px] leading-relaxed text-body">
                    <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-primary-soft text-sm font-extrabold text-primary-ink">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              {!lesson.videoId && <p className="text-xs text-muted">Видео к уроку снимается. Пока — конспект и тест.</p>}
            </section>
            {lesson.quiz.length + (lesson.questions?.length ?? 0) > 0 && (
              <section className="space-y-3" aria-labelledby="quiz">
                <h2 id="quiz" className="text-xl font-extrabold">Проверь себя</h2>
                <LessonQuiz lessonId={lesson.id} />
              </section>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-body">Урок пригодится другу? Отправь ссылку — урок открывается без регистрации.</p>
              <ShareTelegram url={`${SITE_URL}/courses/${lesson.id}`} text={`${lesson.title} — бесплатный урок UniHelper`} />
            </div>
          </>
        )}

        {next && (
          <Link href={`/courses/${next.id}`} className="card flex items-center justify-between gap-3 hover:border-primary">
            <span className="min-w-0">
              <span className="block text-xs font-bold uppercase tracking-[0.1em] text-muted">Следующий урок</span>
              <span className="mt-0.5 block font-extrabold">{next.title}</span>
            </span>
            <I.ChevronRight className="flex-none text-primary" />
          </Link>
        )}
        <ProfileCta text="Сохраняй прогресс, получай уроки по своим ошибкам в моках и план подготовки по месяцам — бесплатно." />
      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
