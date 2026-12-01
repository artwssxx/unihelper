import type { Metadata } from "next";
import Link from "next/link";
import FoxMascot from "@/components/brand/FoxMascot";
import * as I from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import TeamGrid from "@/components/team/TeamGrid";
import type { TeamMember } from "@/lib/content/team";
import { getContent } from "@/lib/server/contentStore";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Команда UniHelper",
  description: "Люди, которые делают UniHelper — консультанта по поступлению за рубеж на грант для школьников и студентов из Узбекистана.",
};

const VALUES = [
  { icon: <I.Shield size={22} />, title: "Честно", text: "Никаких процентов «шансов». Сила профиля, соответствие программе и финансирование оцениваются отдельно и с объяснением." },
  { icon: <I.Target size={22} />, title: "Правила, а не догадки", text: "Оценки считает код по правилам и данным программ. ИИ объясняет, подсказывает и не пишет эссе за ученика." },
  { icon: <I.Globe size={22} />, title: "Доступно каждому", text: "Главное — бесплатно, на узбекском, русском и английском, с телефона и в Telegram." },
];

export default async function TeamPage() {
  const members = ((await getContent("team")) as TeamMember[]).filter((m) => m.published).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-[1180px] space-y-14 px-4 pb-16 pt-6 sm:px-6 sm:space-y-20">
        <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <div className="eyebrow">КОМАНДА</div>
            <h1 data-i18n-phrase className="mt-3 text-balance text-[36px] font-extrabold leading-[1.05] tracking-tight sm:text-[52px]">
              Люди, которые стоят за <span className="serif-accent text-primary">UniHelper</span>
            </h1>
            <p className="mt-4 max-w-[560px] text-base leading-relaxed text-body sm:text-lg">
              Мы делаем поступление за рубеж понятным для школьников и студентов из Узбекистана: честная оценка профиля, план по шагам и подготовка к экзаменам — в одном месте.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link href="/quiz" className="btn-primary">Оценить профиль</Link>
              <Link href="/demo#partners" className="btn-secondary">Написать нам</Link>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[460px]">
            <FoxMascot label="Юни — лис-помощник UniHelper" />
          </div>
        </section>

        <section className="text-center">
          <h2 data-i18n-phrase className="mx-auto max-w-[760px] text-balance text-[30px] font-extrabold leading-tight tracking-tight sm:text-[42px]">
            Поступление за рубеж — <span className="serif-accent text-orange-ink">по плану, а не наугад</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[640px] text-body sm:text-lg">
            Многие ученики первыми в семье поступают за границу и не знают, с чего начать. Мы собрали в одном месте то, что обычно разбросано по чатам и платным консультациям, и объясняем каждый шаг.
          </p>
          <ul className="mt-8 grid gap-4 text-left sm:grid-cols-3">
            {VALUES.map((v) => (
              <li key={v.title} className="card">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary">{v.icon}</span>
                <h3 className="mt-4 text-lg font-extrabold">{v.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-body">{v.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="people" className="scroll-mt-6">
          <div className="eyebrow">ОСНОВАТЕЛИ И КОМАНДА</div>
          <h2 className="mt-3 text-[28px] font-extrabold tracking-tight sm:text-[36px]">Кто делает UniHelper</h2>
          <div className="mt-6">
            {members.length ? (
              <TeamGrid members={members} />
            ) : (
              <div className="card flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary"><I.Users size={22} /></span>
                <p className="text-body">Скоро здесь появятся люди, которые делают UniHelper.</p>
              </div>
            )}
          </div>
        </section>

        <section className="inv-card grid items-center gap-6 rounded-[24px] p-6 sm:p-10 lg:grid-cols-[1.3fr_auto]">
          <div>
            <h2 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[34px]">Хочешь помочь или стать частью команды?</h2>
            <p className="mt-3 max-w-[620px] text-navy-text">Пишем уроки, проверяем данные о вузах и грантах, проводим ивенты для школьников. Если ты поступил на грант, преподаёшь или работаешь со школами — напиши нам.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/demo#partners" className="btn-primary">Написать нам</Link>
            <Link href="/blog" className="inline-flex items-center gap-2 rounded-[14px] border border-navy-line px-[18px] py-[13px] text-[15px] font-bold text-white">Читать блог</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
