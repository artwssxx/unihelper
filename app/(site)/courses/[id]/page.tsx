import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as I from "@/components/icons";
import LessonCalc from "@/components/lessons/LessonCalc";
import LessonQuiz from "@/components/lessons/LessonQuiz";
import { COURSE_LOOK } from "@/components/site/Courses";
import { ShareTelegram } from "@/components/site/SiteChrome";
import { SkyHero } from "@/components/site/Sky";
import { cx, SkyCta, SkyPage } from "@/components/site/SkyParts";
import s from "@/components/site/sky.module.css";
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
  const idx = siblings.findIndex((l) => l.id === lesson.id);
  const next = siblings[idx + 1];
  const look = course ? COURSE_LOOK[course.topic] : null;
  const hasQuiz = lesson.quiz.length + (lesson.questions?.length ?? 0) > 0;

  return (
    <SkyPage active="/courses" sticky>
      <main>
        <SkyHero variant="lesson" obj={look?.art} compact>
          <Link href="/courses" className={s.back}>
            <I.ChevronLeft size={18} />
            {course?.title ?? "Курсы"}
          </Link>
          <div className="mt-6"><span className={s.kicker}>{`${course?.topic ?? "Урок"} · ${lesson.minutes} мин`}</span></div>
          <h1 className={s.h1}>{lesson.title}</h1>
          {/* Уроки курса: где ты и что дальше (уроки Pro — с замком). На широком экране — списком справа. */}
          {siblings.length > 1 && (
            <div className="mt-6 lg:hidden">
              <nav className={s.steps} aria-label="Уроки курса">
                <span className={cx(s.faint, "mr-1 text-sm font-bold")}>{`Урок ${idx + 1} из ${siblings.length}`}</span>
                {siblings.map((l, i) => (
                  <Link key={l.id} href={`/courses/${l.id}`} className={s.step} aria-current={l.id === lesson.id ? "page" : undefined} aria-label={l.title} title={l.title}>
                    {i + 1}
                    {l.isPro && <I.Lock size={12} />}
                  </Link>
                ))}
              </nav>
            </div>
          )}
          {course?.topic === "SAT Math" && !lesson.isPro && <div className="mt-5"><LessonCalc /></div>}
        </SkyHero>

        <div className={s.wrap}>
          <div className="calc-shift grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-10">
            <div className="min-w-0 space-y-6">
              {lesson.isPro ? (
                <section className={cx(s.panel, "p-6 sm:p-9")} aria-label="Урок Pro">
                  <span className={s.tagPro}><I.Lock size={12} />Урок Pro</span>
                  <p className={cx(s.muted, "mt-4 text-[16px] leading-relaxed")}>Этот урок входит в тариф Pro: полный конспект, мини-тест с разбором и рекомендации по твоим ошибкам в моках.</p>
                  <ol className={s.points}>
                    {lesson.summary.slice(0, 1).map((t, i) => (
                      <li key={i}><b aria-hidden="true">{i + 1}</b><span>{t}</span></li>
                    ))}
                  </ol>
                  <div className={s.btns}>
                    <Link href="/pricing" className={cx(s.btn, s.pri)}>Смотреть тарифы</Link>
                    <Link href="/courses" className={cx(s.btn, s.ghost)}>Бесплатные уроки</Link>
                  </div>
                </section>
              ) : (
                <>
                  <section className={cx(s.panel, "p-6 sm:p-9")} aria-labelledby="summary">
                    <span className={s.eyebrow}>Конспект</span>
                    <h2 id="summary" className={cx(s.h3, s.h3l, "mt-2")}>{`Главное за ${lesson.minutes} минут`}</h2>
                    <ol className={s.points}>
                      {lesson.summary.map((t, i) => (
                        <li key={i}><b aria-hidden="true">{i + 1}</b><span>{t}</span></li>
                      ))}
                    </ol>
                    {!lesson.videoId && <p className={cx(s.faint, "mt-6 text-[13px]")}>Видео к уроку снимается. Пока — конспект и тест.</p>}
                  </section>
                  {hasQuiz && (
                    <section className={cx(s.panel, "p-5 sm:p-9")} aria-labelledby="quiz">
                      <span className={s.eyebrow}>Мини-тест</span>
                      <h2 id="quiz" className={cx(s.h3, s.h3l, "mb-6 mt-2")}>Проверь себя</h2>
                      <LessonQuiz lessonId={lesson.id} framed={false} />
                    </section>
                  )}
                  <div className={cx(s.panel, "flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7")}>
                    <p className={cx(s.muted, "text-[15px]")}>Урок пригодится другу? Отправь ссылку — урок открывается без регистрации.</p>
                    <ShareTelegram url={`${SITE_URL}/courses/${lesson.id}`} text={`${lesson.title} — бесплатный урок UniHelper`} />
                  </div>
                </>
              )}

              {next && (
                <Link href={`/courses/${next.id}`} className={cx(s.nextCard, s.enamel, s.dots, look?.tone ?? s.tNavy)}>
                  <span className="min-w-0">
                    <small>Следующий урок</small>
                    <b>{next.title}</b>
                  </span>
                  <span className={s.round}><I.ArrowRight size={20} /></span>
                </Link>
              )}
            </div>

            {course && siblings.length > 1 && (
              <aside className={cx(s.lessonAside, s.panel, s.aside, "hidden lg:block")} aria-label="Уроки курса">
                <div className={cx(s.asideHead, s.enamel, s.dots, look?.tone ?? s.tNavy)}>
                  <small>{course.topic}</small>
                  <b>{course.title}</b>
                </div>
                <ol className={s.lessons}>
                  {siblings.map((l, i) => (
                    <li key={l.id}>
                      <Link href={`/courses/${l.id}`} className={s.lesson} aria-current={l.id === lesson.id ? "page" : undefined}>
                        <span className={cx(s.num, l.isPro && l.id !== lesson.id && s.numPro)}>{l.isPro && l.id !== lesson.id ? <I.Lock size={14} /> : i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className={s.lessonTitle}>{l.title}</span>
                          <span className={s.lessonMeta}>{`${l.minutes} мин`}{l.isPro && <span className={s.tagPro}><I.Lock size={11} />Pro</span>}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </aside>
            )}
          </div>

          <SkyCta
            className={s.sec}
            eyebrow="Бесплатно"
            title={<span data-i18n-phrase>Учись по <span className={s.serif}>своему плану</span>{" "}</span>}
            text="Сохраняй прогресс, получай уроки по своим ошибкам в моках и план подготовки по месяцам — бесплатно."
            art={look?.art === "cup" ? "key" : "cup"}
          />
        </div>
      </main>
    </SkyPage>
  );
}
