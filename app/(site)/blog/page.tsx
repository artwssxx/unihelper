import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";
import { categoryArt, FeaturePost, PostCard } from "@/components/site/Blog";
import { SkyHero } from "@/components/site/Sky";
import { cx, ru, SkyCta, SkyEmpty, SkyPage } from "@/components/site/SkyParts";
import s from "@/components/site/sky.module.css";
import { publishedPosts } from "@/lib/server/blog";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Блог UniHelper — гранты, SAT, IELTS и эссе",
  description: "Понятные статьи о поступлении за рубеж на грант: как устроены тесты, как писать эссе и собирать список вузов.",
};

const CATS = ["Гранты", "Тесты", "Эссе", "Стратегия", "Новости UniHelper"] as const;

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const all = await publishedPosts();
  const cat = CATS.find((x) => x === c);
  const posts = cat ? all.filter((p) => p.category === cat) : all;
  const [lead, ...rest] = posts;
  const count = (x: string) => all.filter((p) => p.category === x).length;
  const minutes = all.reduce((t, p) => t + p.readMinutes, 0);
  const topics = CATS.filter((x) => count(x) > 0).length;

  return (
    <SkyPage active="/blog" sticky>
      <main>
        <SkyHero variant="blog" obj="letter">
          <span className={s.kicker}>Блог UniHelper</span>
          <h1 className={s.h1} data-i18n-phrase>Поступление без <span className={s.serif}>мифов</span>{" "}</h1>
          <p className={s.lead}>Тесты, эссе, гранты и стратегия — коротко и по делу. Суммы и сроки всегда сверяй на официальных сайтах.</p>
          {all.length > 0 && (
            <div className={s.facts}>
              <div><b>{all.length}</b><span>{ru(all.length, "статья", "статьи", "статей")}</span></div>
              <div><b>{minutes}</b><span>{ru(minutes, "минута чтения", "минуты чтения", "минут чтения")}</span></div>
              <div><b>{topics}</b><span>{ru(topics, "тема", "темы", "тем")}</span></div>
            </div>
          )}
        </SkyHero>

        <div className={s.wrap}>
          <nav className={s.chips} aria-label="Темы">
            <Link href="/blog" className={s.chip} aria-current={!cat ? "page" : undefined}>
              Все<small translate="no">{all.length}</small>
            </Link>
            {CATS.map((x) => (
              <Link key={x} href={`/blog?c=${encodeURIComponent(x)}`} className={s.chip} aria-current={cat === x ? "page" : undefined}>
                {x}
                <small translate="no">{count(x)}</small>
              </Link>
            ))}
          </nav>

          <div className="mt-6 space-y-6 sm:mt-8">
            {!lead ? (
              <SkyEmpty
                art={cat ? categoryArt(cat) : "letter"}
                title="В этой теме пока нет статей"
                text="Загляни в другие темы — новые статьи выходят регулярно."
                action={<Link href="/blog" className={cx(s.btn, s.ghost, s.sm)}>Все статьи</Link>}
              />
            ) : (
              <>
                <FeaturePost p={lead} />
                {rest.length > 0 && (
                  // Две колонки: на компьютере не остаётся одинокой карточки в ряду из трёх.
                  <div className="grid gap-5 md:grid-cols-2">
                    {rest.map((p) => <PostCard key={p.id} p={p} />)}
                  </div>
                )}
              </>
            )}
          </div>

          <SkyCta
            className={s.sec}
            eyebrow="Бесплатно"
            title={<span data-i18n-phrase>Узнай, что тебе <span className={s.serif}>подходит</span>{" "}</span>}
            text="Узнай, какие программы и гранты тебе подходят и что усилить. Бесплатно: вход через Telegram, Google или почту, потом анкета на 3 минуты."
            art="key"
            actions={
              <Link href="/quiz" className={cx(s.btn, s.pri)}>
                Оценить профиль
                <I.ArrowRight size={18} />
              </Link>
            }
          />
        </div>
      </main>
    </SkyPage>
  );
}
