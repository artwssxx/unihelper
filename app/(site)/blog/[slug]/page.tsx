import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as I from "@/components/icons";
import { Byline, Mag, MagBar, QuietCta, RUBRICS, rubricHref, RubricArt, StoryRow } from "@/components/blog/Magazine";
import m from "@/components/blog/magazine.module.css";
import { magSerif } from "@/components/blog/serif";
import Prose, { headings } from "@/components/site/Prose";
import { SkyPage } from "@/components/site/SkyParts";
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

/** «Поделиться в Telegram» — стандартная ссылка t.me/share, без скриптов; в журнале — тихой ссылкой. */
function Share({ url, text }: { url: string; text: string }) {
  const href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={m.share}>
      <I.Send size={16} />
      <span className={m.shareLabel}>Поделиться в Telegram</span>
    </a>
  );
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const all = await publishedPosts();
  const p = all.find((x) => x.id === slug);
  if (!p) notFound();
  const toc = headings(p.body);
  const same = all.filter((x) => x.id !== p.id && x.category === p.category);
  // «Ещё в рубрике»; если в рубрике больше нет статей — свежие из журнала.
  const more = (same.length ? same : all.filter((x) => x.id !== p.id)).slice(0, 3);
  const rubrics = RUBRICS.filter((x) => all.some((y) => y.category === x));
  const url = `${SITE_URL}/blog/${p.id}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    description: p.excerpt,
    datePublished: p.publishedAt,
    author: { "@type": "Organization", name: p.author },
    publisher: { "@type": "Organization", name: "UniHelper" },
    mainEntityOfPage: url,
  };

  return (
    <SkyPage active="/blog">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Mag font={magSerif.variable}>
        <MagBar active={p.category} rubrics={rubrics} />

        <article className={m.wrap}>
          <header className={m.head}>
            <Link href={rubricHref(p.category)} className={`${m.kicker} ${m.headKicker}`}>{p.category}</Link>
            <h1 className={m.title}>{p.title}</h1>
            <p className={m.dek}>{p.excerpt}</p>
            <div className={m.byline}>
              <Byline p={p} />
              <Share url={url} text={p.title} />
            </div>
            <RubricArt c={p.category} size="(max-width: 860px) 60vw, 330px" className={m.cover} />
          </header>

          {/* Содержание — справа на широком экране, если в статье больше одного подзаголовка. */}
          <div className={m.bodyGrid}>
            <div className="min-w-0">
              <Prose body={p.body} className={m.prose} />
              <div className={m.end}>
                <Byline p={p} />
                <Share url={url} text={p.title} />
              </div>
            </div>
            {toc.length > 1 && (
              <nav className={m.toc} aria-labelledby="toc-title">
                <h2 id="toc-title" className={m.railHead}>Содержание</h2>
                <ol>
                  {toc.map((h) => (
                    <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>
                  ))}
                </ol>
              </nav>
            )}
          </div>
        </article>

        <div className={m.wrap}>
          <QuietCta wide />
          {more.length > 0 && (
            <section className={m.more} aria-labelledby="more-title">
              <div className={m.moreHead}>
                <h2 id="more-title">{same.length ? "Ещё в рубрике" : "Ещё в журнале"}</h2>
                <Link href={same.length ? rubricHref(p.category) : "/blog"}>{same.length ? p.category : "Все статьи"}</Link>
              </div>
              <ul className={`${m.list} ${m.moreList}`}>
                {more.map((x) => <StoryRow key={x.id} p={x} kicker={!same.length} />)}
              </ul>
            </section>
          )}
        </div>
      </Mag>
    </SkyPage>
  );
}
