import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";
import { ProfileCta, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import StickyCta from "@/components/site/StickyCta";
import PageHeader from "@/components/ui/PageHeader";
import { COURSES, type Lesson } from "@/lib/content/lessons";
import { getContent } from "@/lib/server/contentStore";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Бесплатные курсы UniHelper — SAT, IELTS и эссе",
  description: "Короткие уроки с конспектом и мини-тестом: SAT Math, Reading & Writing, IELTS Reading и эссе для грантов. Без регистрации.",
};

const quizCount = (l: { quiz: string[]; questions?: unknown[] }) => l.quiz.length + (l.questions?.length ?? 0);

/** «8 мин · 5 вопросов» — целой фразой (число внутри), так словарь находит перевод. */
function lessonMeta(minutes: number, q: number): string {
  if (!q) return `${minutes} мин · конспект`;
  const m10 = q % 10, m100 = q % 100;
  if (m10 === 1 && m100 !== 11) return `${minutes} мин · ${q} вопрос`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${minutes} мин · ${q} вопроса`;
  return `${minutes} мин · ${q} вопросов`;
}

export default async function CoursesPage() {
  const lessons = (await getContent("lessons")) as Lesson[];
  const free = lessons.filter((l) => !l.isPro).length;
  return (
    <div className="min-h-screen">
      <SiteHeader active="/courses" />
      <main className="mx-auto max-w-[1180px] space-y-8 px-4 pt-4 sm:px-6 sm:pt-6">
        <PageHeader
          title={<span data-i18n-phrase>Учись без <span className="serif-accent text-primary">регистрации</span></span>}
          lead={`${free} бесплатных уроков: короткий конспект и мини-тест с разбором. Остальные уроки и прогресс по ним — в кабинете, в тарифе Pro.`}
        />
        <div className="grid gap-5 lg:grid-cols-2">
          {COURSES.map((c) => {
            const ls = lessons.filter((l) => l.courseId === c.id);
            if (!ls.length) return null;
            return (
              <section key={c.id} className="card space-y-4" aria-labelledby={`c-${c.id}`}>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-[0.14em] text-muted">{c.topic}</div>
                  <h2 id={`c-${c.id}`} className="mt-1 text-lg font-extrabold tracking-tight sm:text-xl">{c.title}</h2>
                  <p className="mt-1.5 text-sm text-body">{c.description}</p>
                </div>
                {/* На телефоне — список без внутренней рамки (карточка в карточке), рамка — с sm. */}
                <ol className="-mx-2 divide-y divide-line-3 sm:mx-0 sm:overflow-hidden sm:rounded-2xl sm:border sm:border-line">
                  {ls.map((l, i) => (
                    <li key={l.id}>
                      <Link href={`/courses/${l.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-primary-soft sm:rounded-none sm:px-4">
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-line-3 text-sm font-extrabold tabular-nums">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold leading-snug">{l.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                            {lessonMeta(l.minutes, quizCount(l))}
                            {l.isPro && <span className="inline-flex items-center gap-1 font-bold sm:hidden"><I.Lock size={11} />Pro</span>}
                          </span>
                        </span>
                        {/* На телефоне названию нужно место: замок Pro — в строке под названием, плашки справа — с sm. */}
                        <span className="hidden flex-none sm:inline-flex">
                          {l.isPro ? (
                            <span className="pill gap-1 bg-line-3 text-muted"><I.Lock size={12} />Pro</span>
                          ) : (
                            <span className="pill bg-green-soft text-green">бесплатно</span>
                          )}
                        </span>
                        <I.ChevronRight size={16} className="flex-none text-muted" />
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
        <ProfileCta text="Уроки подбираются по ошибкам в твоих моках. Оцени профиль — и UniHelper соберёт план подготовки по месяцам." />
      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
