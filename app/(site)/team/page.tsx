import type { Metadata } from "next";
import Link from "next/link";
import LogoMark from "@/components/brand/LogoMark";
import * as I from "@/components/icons";
import { SkyHero } from "@/components/site/Sky";
import { cx, SectionHead, SkyCta, SkyPage } from "@/components/site/SkyParts";
import s from "@/components/site/sky.module.css";
import TeamGrid from "@/components/team/TeamGrid";
import TeamTitle from "@/components/team/TeamTitle";
import type { TeamMember } from "@/lib/content/team";
import { getContent } from "@/lib/server/contentStore";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Команда UniHelper",
  description: "Люди, которые делают UniHelper — консультанта по поступлению за рубеж на грант для школьников и студентов из Узбекистана.",
};

// Три принципа — эмалью трёх цветов, как три оценки на главной.
const VALUES = [
  { icon: <I.Shield size={24} />, tone: s.tNavy, title: "Честно", text: "Никаких процентов «шансов». Сила профиля, соответствие программе и финансирование оцениваются отдельно и с объяснением." },
  { icon: <I.Target size={24} />, tone: s.tBlue, title: "Правила, а не догадки", text: "Оценки считает код по правилам и данным программ. ИИ объясняет, подсказывает и не пишет эссе за ученика." },
  { icon: <I.Globe size={24} />, tone: s.tOrange, title: "Доступно каждому", text: "Главное — бесплатно, на узбекском, русском и английском, с телефона и в Telegram." },
];

export default async function TeamPage() {
  const members = ((await getContent("team")) as TeamMember[]).filter((m) => m.published).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  return (
    <SkyPage>
      <main>
        <SkyHero variant="team" obj="puzzle">
          <span className={s.kicker}>Команда</span>
          <TeamTitle className={s.h1} accentClassName={s.serif} />
          <p className={s.lead}>
            Мы делаем поступление за рубеж понятным для школьников и студентов из Узбекистана: честная оценка профиля, план по шагам и подготовка к экзаменам — в одном месте.
          </p>
          <div className={s.btns}>
            <Link href="/quiz" className={cx(s.btn, s.pri)}>
              Оценить профиль
              <I.ArrowRight size={18} />
            </Link>
            <Link href="/demo#partners" className={cx(s.btn, s.ghost)}>Написать нам</Link>
          </div>
        </SkyHero>

        <div className={s.wrap}>
          <section className="text-center" aria-labelledby="mission">
            <SectionHead
              id="mission"
              eyebrow="Зачем мы это делаем"
              title={<span data-i18n-phrase>Поступление за рубеж — <span className={s.serif}>по плану, а не наугад</span>{" "}</span>}
              sub="Многие ученики первыми в семье поступают за границу и не знают, с чего начать. Мы собрали в одном месте то, что обычно разбросано по чатам и платным консультациям, и объясняем каждый шаг."
              className="mx-auto max-w-[780px] [&>p]:mx-auto"
            />
            <ul className={cx(s.values, "text-left")}>
              {VALUES.map((v) => (
                <li key={v.title} className={cx(s.value, s.enamel, s.dots, v.tone)}>
                  <span className={s.valueIc}>{v.icon}</span>
                  <h3>{v.title}</h3>
                  <p>{v.text}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="people" className={cx(s.sec, "scroll-mt-6")} aria-labelledby="people-title">
            <SectionHead id="people-title" eyebrow="Основатели и команда" title="Кто делает UniHelper" />
            <div className="mt-8">
              {members.length ? (
                <TeamGrid members={members} />
              ) : (
                // Пусто — рамки будущих портретов: страница выглядит задуманной, а не сломанной.
                <div className={cx(s.panel, "grid items-center gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10")}>
                  <div className={s.ghosts}>
                    {["Основатели", "Авторы уроков", "Проверка данных"].map((t) => (
                      <div key={t} className={s.ghost3}>
                        <LogoMark size={64} />
                        <span>{t}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <h3 className={s.h3}>Скоро здесь появятся люди, которые делают UniHelper.</h3>
                    <p className={cx(s.muted, "mt-2 text-[15.5px] leading-relaxed")}>Здесь будут основатели, авторы уроков и те, кто проверяет данные о вузах и грантах. А пока — загляни в блог.</p>
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <Link href="/blog" className={cx(s.btn, s.ghost, s.sm)}>Читать блог</Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          <SkyCta
            className={s.sec}
            eyebrow="Команда"
            title={<span data-i18n-phrase>Хочешь помочь или стать <span className={s.serif}>частью команды?</span>{" "}</span>}
            text="Пишем уроки, проверяем данные о вузах и грантах, проводим ивенты для школьников. Если ты поступил на грант, преподаёшь или работаешь со школами — напиши нам."
            art={null}
            actions={
              <>
                <Link href="/demo#partners" className={cx(s.btn, s.pri)}>
                  Написать нам
                  <I.Send size={18} />
                </Link>
                <Link href="/blog" className={cx(s.btn, s.ghost)}>Читать блог</Link>
              </>
            }
          />
        </div>
      </main>
    </SkyPage>
  );
}
