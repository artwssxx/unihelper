import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as I from "@/components/icons";
import { fmtDate, PostCard, postArt, PostMeta } from "@/components/site/Blog";
import Prose, { headings } from "@/components/site/Prose";
import { ShareTelegram } from "@/components/site/SiteChrome";
import { SkyHero } from "@/components/site/Sky";
import { cx, SectionHead, SkyCta, SkyPage } from "@/components/site/SkyParts";
import s from "@/components/site/sky.module.css";
import { publishedPosts } from "@/lib/server/blog";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

export async function generateStaticParams() {
  return (await publishedPosts()).map((p) => ({ slug: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = (await publishedPosts()).find((x) => x.id === slug);
  if (!p) return { title: "Статья не найдена — UniHelper" };
  return {
    title: `${p.title} — блог UniHelper`,
    description: p.excerpt,
    alternates: { canonical: `${SITE_URL}/blog/${p.id}` },
    openGraph: { type: "article", title: p.title, description: p.excerpt, url: `${SITE_URL}/blog/${p.id}`, publishedTime: p.publishedAt, siteName: "UniHelper" },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const all = await publishedPosts();
  const p = all.find((x) => x.id === slug);
  if (!p) notFound();
  const toc = headings(p.body);
  const more = all.filter((x) => x.id !== p.id && x.category === p.category).concat(all.filter((x) => x.id !== p.id && x.category !== p.category)).slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    description: p.excerpt,
    datePublished: p.publishedAt,
    author: { "@type": "Organization", name: p.author },
    publisher: { "@type": "Organization", name: "UniHelper" },
    mainEntityOfPage: `${SITE_URL}/blog/${p.id}`,
  };
  const url = `${SITE_URL}/blog/${p.id}`;

  return (
    <SkyPage active="/blog" sticky>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <main>
        <SkyHero variant="post" obj={postArt(p)} compact>
          <Link href="/blog" className={s.back}>
            <I.ChevronLeft size={18} />
            Все статьи
          </Link>
          <div className="mt-6"><PostMeta p={p} /></div>
          <h1 className={s.h1}>{p.title}</h1>
          <p className={s.lead}>{p.excerpt}</p>
        </SkyHero>

        <div className={s.wrap}>
          {/* Содержание — справа, если в статье больше одного подзаголовка; иначе статья — одной колонкой по центру. */}
          <div className={toc.length > 1 ? "grid gap-8 lg:grid-cols-[minmax(0,780px)_minmax(0,1fr)] xl:gap-12" : "mx-auto max-w-[820px]"}>
            <article className={cx(s.panel, s.paper, "min-w-0")}>
              <Prose body={p.body} />
              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
                <p className={cx(s.faint, "text-sm font-semibold")}>{p.author} · {fmtDate(p.publishedAt)}</p>
                <ShareTelegram url={url} text={p.title} />
              </div>
            </article>
            {toc.length > 1 && (
              <aside className="hidden lg:block">
                <nav className={cx(s.panel, s.toc)} aria-label="Содержание статьи">
                  <span className={s.eyebrow}>Содержание</span>
                  <ol>
                    {toc.map((h, i) => (
                      <li key={h.id}>
                        <a href={`#${h.id}`}>
                          <span aria-hidden="true">{i + 1}</span>
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </aside>
            )}
          </div>

          <SkyCta
            className={s.sec}
            eyebrow="Бесплатно"
            title={<span data-i18n-phrase>Оцени свой <span className={s.serif}>профиль</span>{" "}</span>}
            text="Узнай, какие программы и гранты тебе подходят и что усилить. Бесплатно: вход через Telegram, Google или почту, потом анкета на 3 минуты."
            art="key"
          />

          {more.length > 0 && (
            <section className={s.sec} aria-labelledby="more">
              <SectionHead id="more" eyebrow="Блог" title="Ещё почитать" />
              <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {more.map((x) => <PostCard key={x.id} p={x} as="h3" />)}
              </div>
            </section>
          )}
        </div>
      </main>
    </SkyPage>
  );
}
