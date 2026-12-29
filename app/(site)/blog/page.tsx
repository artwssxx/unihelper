import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";
import { isRubric, LeadStory, Mag, Masthead, QuietCta, RUBRICS, RubricHead, RubricRail, RubricTabs, StoryRow } from "@/components/blog/Magazine";
import m from "@/components/blog/magazine.module.css";
import { magSerif } from "@/components/blog/serif";
import { SkyPage } from "@/components/site/SkyParts";
import { publishedPosts } from "@/lib/server/blog";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Блог UniHelper — гранты, SAT, IELTS и эссе",
  description: "Понятные статьи о поступлении за рубеж на грант: как устроены тесты, как писать эссе и собирать список вузов.",
};

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const all = await publishedPosts();
  const cat = isRubric(c) ? c : undefined;
  const posts = cat ? all.filter((p) => p.category === cat) : all;
  // Рубрики без статей не показываем, открытую по ссылке — показываем всегда.
  const rubrics = RUBRICS.filter((x) => x === cat || all.some((p) => p.category === x));
  const [lead, ...rest] = posts;

  return (
    <SkyPage active="/blog">
      <Mag font={magSerif.variable}>
        <Masthead updated={all[0]?.publishedAt} />
        <RubricTabs active={cat} rubrics={rubrics} />
        {cat && <RubricHead c={cat} />}

        <div className={m.wrap}>
          {/* Все статьи — главная статья с рендером рубрики; в рубрике — без картинки, рендер уже в её шапке. */}
          {!cat && lead && <LeadStory p={lead} />}
          <div className={m.cols}>
            <div>
              {!lead ? (
                <div className={m.empty}>
                  <h2>{cat ? "В этой рубрике пока нет статей" : "Скоро здесь появятся статьи"}</h2>
                  <p>Новые статьи выходят регулярно — загляни в другие рубрики.</p>
                  {cat && (
                    <Link href="/blog" className={m.textLink}>
                      Все статьи
                      <I.ArrowRight size={16} />
                    </Link>
                  )}
                </div>
              ) : (
                <ul className={m.list}>
                  {cat && <StoryRow p={lead} as="h2" kicker={false} big />}
                  {rest.map((p) => <StoryRow key={p.id} p={p} kicker={!cat} />)}
                </ul>
              )}
            </div>
            <aside className={m.rail}>
              {rubrics.length > 1 && <RubricRail rubrics={rubrics} active={cat} />}
              <QuietCta />
            </aside>
          </div>
        </div>
      </Mag>
    </SkyPage>
  );
}
