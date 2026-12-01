import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/icons";
import { Cover, PostMeta as Meta } from "@/components/site/Blog";
import { ProfileCta, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import StickyCta from "@/components/site/StickyCta";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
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

  return (
    <div className="min-h-screen">
      <SiteHeader active="/blog" />
      <main className="mx-auto max-w-[1180px] space-y-8 px-4 pt-4 sm:px-6 sm:pt-6">
        <PageHeader
          title={<span data-i18n-phrase>Поступление без <span className="serif-accent text-primary">мифов</span></span>}
          lead="Тесты, эссе, гранты и стратегия — коротко и по делу. Суммы и сроки всегда сверяй на официальных сайтах."
        />

        <nav className="tabs-row" aria-label="Темы">
          <Link href="/blog" className="chip min-h-10 px-3.5 py-1.5 text-sm" data-on={!cat} aria-current={!cat ? "page" : undefined}>Все</Link>
          {CATS.map((x) => (
            <Link key={x} href={`/blog?c=${encodeURIComponent(x)}`} className="chip min-h-10 px-3.5 py-1.5 text-sm" data-on={cat === x} aria-current={cat === x ? "page" : undefined}>{x}</Link>
          ))}
        </nav>

        {!lead ? (
          <EmptyState
            icon={<I.Book size={22} />}
            title="В этой теме пока нет статей"
            text="Загляни в другие темы — новые статьи выходят регулярно."
            action={<Link href="/blog" className="btn-secondary px-4 py-2.5 text-sm">Все статьи</Link>}
          />
        ) : (
          <>
            {/* Главная статья: обложка сверху (на lg — справа), на телефоне без обложки — сразу текст. */}
            <Link href={`/blog/${lead.id}`} className="card group grid gap-5 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
              <Cover p={lead} big className="hidden sm:block lg:order-last" />
              <div>
                <Meta p={lead} />
                <h2 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight group-hover:text-primary sm:text-[34px]">{lead.title}</h2>
                <p className="mt-3 text-body">{lead.excerpt}</p>
                <span className="mt-4 inline-flex min-h-9 items-center gap-1.5 font-bold text-primary">
                  Читать
                  <I.ArrowRight size={16} />
                </span>
              </div>
            </Link>
            {/* Остальные — «2 × 2»: на десктопе не остаётся одинокой карточки в ряду из трёх. */}
            <div className="grid gap-5 md:grid-cols-2">
              {rest.map((p) => (
                <Link key={p.id} href={`/blog/${p.id}`} className="card group flex flex-col gap-3">
                  <Cover p={p} className="hidden sm:block" />
                  <Meta p={p} />
                  <h2 className="text-xl font-extrabold leading-snug group-hover:text-primary">{p.title}</h2>
                  <p className="line-clamp-3 text-sm text-body">{p.excerpt}</p>
                </Link>
              ))}
            </div>
          </>
        )}
        <ProfileCta />
      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
