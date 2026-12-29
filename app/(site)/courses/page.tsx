import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";
import { COURSE_LOOK, lessonMeta, quizCount } from "@/components/site/Courses";
import { Art, SkyHero } from "@/components/site/Sky";
import { cx, ru, SectionHead, SkyCta, SkyPage } from "@/components/site/SkyParts";
import s from "@/components/site/sky.module.css";
import { COURSES, type Lesson } from "@/lib/content/lessons";
import { getContent } from "@/lib/server/contentStore";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Бесплатные курсы UniHelper — SAT, IELTS и эссе",
  description: "Короткие уроки с конспектом и мини-тестом: SAT Math, Reading & Writing, IELTS Reading и эссе для грантов. Без регистрации.",
};

export default async function CoursesPage() {
  const lessons = (await getContent("lessons")) as Lesson[];
  const free = lessons.filter((l) => !l.isPro);
  const questions = free.reduce((t, l) => t + quizCount(l), 0);
  const courses = COURSES.map((c) => ({ c, ls: lessons.filter((l) => l.courseId === c.id) })).filter((x) => x.ls.length > 0);

  return (
    <SkyPage active="/courses" sticky>
      <main>
        <SkyHero variant="courses" obj="key">
          <span className={s.kicker}>Бесплатные курсы</span>
          <h1 className={s.h1} data-i18n-phrase>Учись без <span className={s.serif}>регистрации</span>{" "}</h1>
          <p className={s.lead}>{`${free.length} бесплатных уроков: короткий конспект и мини-тест с разбором. Остальные уроки и прогресс по ним — в кабинете, в тарифе Pro.`}</p>
          <div className={s.facts}>
            <div><b>{free.length}</b><span>{ru(free.length, "бесплатный урок", "бесплатных урока", "бесплатных уроков")}</span></div>
            <div><b>{lessons.length}</b><span>{ru(lessons.length, "урок в курсах", "урока в курсах", "уроков в курсах")}</span></div>
            {questions > 0 && <div><b>{questions}</b><span>{ru(questions, "вопрос с разбором", "вопроса с разбором", "вопросов с разбором")}</span></div>}
          </div>
        </SkyHero>

        <div className={s.wrap}>
          <SectionHead eyebrow="Курсы" title={<span data-i18n-phrase>Выбери, с чего <span className={s.serif}>начать</span>{" "}</span>} sub="Короткие уроки: главное в нескольких пунктах и мини-тест с разбором. Открываются без входа — ссылку можно отправить другу." />
          <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
            {courses.map(({ c, ls }, k) => {
              const look = COURSE_LOOK[c.topic];
              const open = ls.filter((l) => !l.isPro).length;
              return (
                <section key={c.id} className={cx(s.panel, s.course)} aria-labelledby={`c-${c.id}`}>
                  <div className={cx(s.courseHead, s.enamel, s.dots, look.tone)}>
                    <div>
                      <small>{c.topic}</small>
                      <h2 id={`c-${c.id}`}>{c.title}</h2>
                      <p>{c.description}</p>
                      <div className={s.courseStat}>
                        <span>{ru(ls.length, `${ls.length} урок`, `${ls.length} урока`, `${ls.length} уроков`)}</span>
                        {open > 0 && <span>{`${open} бесплатно`}</span>}
                      </div>
                    </div>
                    <Art name={look.art} sizes="180px" className={s.courseArt} style={{ ["--cw" as string]: look.w, ["--d" as string]: `${-k * 1.7}s` }} />
                  </div>
                  <ol className={s.lessons}>
                    {ls.map((l, i) => (
                      <li key={l.id}>
                        <Link href={`/courses/${l.id}`} className={s.lesson}>
                          <span className={cx(s.num, l.isPro && s.numPro)}>{l.isPro ? <I.Lock size={15} /> : i + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className={s.lessonTitle}>{l.title}</span>
                            <span className={s.lessonMeta}>
                              {lessonMeta(l.minutes, quizCount(l))}
                              {l.isPro ? <span className={s.tagPro}><I.Lock size={11} />Pro</span> : <span className={s.tagFree}>бесплатно</span>}
                            </span>
                          </span>
                          <I.ChevronRight size={18} className={s.chev} />
                        </Link>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            })}
          </div>

          <SkyCta
            className={s.sec}
            eyebrow="Бесплатно"
            title={<span data-i18n-phrase>Уроки по <span className={s.serif}>твоим ошибкам</span>{" "}</span>}
            text="Уроки подбираются по ошибкам в твоих моках. Оцени профиль — и UniHelper соберёт план подготовки по месяцам."
            art="cup"
          />
        </div>
      </main>
    </SkyPage>
  );
}
