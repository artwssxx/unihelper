import Link from "next/link";
import type { ReactNode } from "react";
import * as I from "@/components/icons";
import { renderAspect, type EditorialRender } from "@/components/site/renders";
import { Art } from "@/components/site/Sky";
import s from "@/components/site/sky.module.css";
import type { BlogPost } from "@/lib/content/posts";
import m from "./magazine.module.css";

// «Журнал UniHelper» — блог как издание: шапка журнала с небом, рубрики текстом, главная статья, список с линейками,
// колонка рубрик. Свои рендеры (public/landing/editorial) — по одному на рубрику, на спокойном поле без градиентов.
// Серверные компоненты: без хуков, тексты переводит словарь сайта (тексты статей — тоже, ключи — из lib/content/posts.ts).

export type Rubric = BlogPost["category"];
export const RUBRICS: Rubric[] = ["Гранты", "Тесты", "Эссе", "Стратегия", "Новости UniHelper"];

/** Рендер рубрики и тон её поля. */
const RUBRIC: Record<Rubric, { art: EditorialRender; about: string; tone: string }> = {
  Гранты: { art: "scroll", about: "Какие бывают гранты, кто их даёт и как подаваться вовремя.", tone: m.tGold },
  Тесты: { art: "pencil", about: "SAT, IELTS и другие экзамены: формат, ловушки и тренировка.", tone: m.tBlue },
  Эссе: { art: "pen", about: "Мотивационные письма и эссе, в которых слышно тебя.", tone: m.tOrange },
  Стратегия: { art: "compass", about: "Список вузов, сроки и план поступления по шагам.", tone: m.tNavy },
  "Новости UniHelper": { art: "paper", about: "Как устроен UniHelper и что нового в сервисе.", tone: m.tSky },
};

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export const rubricHref = (c: Rubric) => `/blog?c=${encodeURIComponent(c)}`;
export const isRubric = (v: unknown): v is Rubric => RUBRICS.includes(v as Rubric);

export function fmtDate(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Корень журнала: шрифт и общие отступы. */
export function Mag({ font, children }: { font: string; children: ReactNode }) {
  return <main className={cx(font, m.mag)}>{children}</main>;
}

/**
 * Рендер рубрики на ровном поле её тона. Предмет вписывается в поле по ширине и высоте (--ar — его пропорции),
 * поэтому длинный свиток и высокая газета занимают поле одинаково спокойно. size — подсказка next/image.
 */
export function RubricArt({ c, size, className, ratio }: { c: Rubric; size: string; className?: string; ratio?: string }) {
  const r = RUBRIC[c];
  return (
    <div className={cx(m.field, r.tone, className)} style={{ ["--ar" as string]: renderAspect(r.art).toFixed(3), ...(ratio ? { aspectRatio: ratio } : {}) }} aria-hidden="true">
      <Art name={r.art} sizes={size} className={m.fieldArt} />
    </div>
  );
}

/** «Журнал UniHelper»: в узбекском и английском название журнала идёт после бренда — порядок берётся из словаря. */
function Title({ as: H = "h1", className }: { as?: "h1" | "p" | "span"; className?: string }) {
  return (
    <H className={className} data-i18n-phrase>
      Журнал <span className={m.brand}>UniHelper</span>{" "}
    </H>
  );
}

/**
 * Шапка журнала: строка выпуска, название, одна фраза о журнале и книга на «полке» двойной линейки. Небо — только здесь
 * (ночью — неподвижные звёзды, утром — тёплый свет за книгой), без шаров, облаков и мерцания.
 */
export function Masthead({ updated, children }: { updated?: string; children?: ReactNode }) {
  return (
    <section className={m.mast} aria-labelledby="mag-title">
      <div className={s.stars} aria-hidden="true" />
      <div className={m.wrap}>
        <div className={m.dateline}>
          <span className={m.hideSm}>Для школьников и студентов из Узбекистана</span>
          {updated && (
            <span>
              Обновлено <time dateTime={updated}>{fmtDate(updated)}</time>
            </span>
          )}
        </div>
        <div className={m.mastMain}>
          <Link href="/blog" className={m.titleLink} id="mag-title">
            <Title className={m.wordmark} />
          </Link>
          <p className={m.mastDek}>Поступление за рубеж без мифов: тесты, эссе, гранты и стратегия — коротко и по делу.</p>
          <Art name="book" priority sizes="(max-width: 860px) 34vw, 300px" className={m.book} />
        </div>
      </div>
      {children}
    </section>
  );
}

/** Рубрики текстом: активная подчёркнута. Пустые рубрики не показываем (кроме открытой по ссылке). */
export function RubricTabs({ active, rubrics }: { active?: Rubric; rubrics: Rubric[] }) {
  return (
    <div className={m.wrap}>
      <nav className={m.tabs} aria-label="Рубрики">
        <Link href="/blog" className={m.tab} aria-current={!active ? "page" : undefined}>Все статьи</Link>
        {rubrics.map((c) => (
          <Link key={c} href={rubricHref(c)} className={m.tab} aria-current={active === c ? "page" : undefined}>{c}</Link>
        ))}
      </nav>
    </div>
  );
}

/** Автор, дата и время чтения через точку. */
export function Byline({ p, author = true, className }: { p: BlogPost; author?: boolean; className?: string }) {
  return (
    <p className={cx(m.meta, className)}>
      {author && <span>{p.author}</span>}
      <time dateTime={p.publishedAt}>{fmtDate(p.publishedAt)}</time>
      <span>{`${p.readMinutes} мин чтения`}</span>
    </p>
  );
}

/** Главная статья: рубрика, крупный заголовок, анонс, подпись; справа — рендер рубрики на ровном поле. */
export function LeadStory({ p }: { p: BlogPost }) {
  return (
    <article className={m.lead}>
      <div className={m.leadText}>
        <span className={m.kicker}>{p.category}</span>
        <h2 className={m.leadTitle}>
          <Link href={`/blog/${p.id}`} className={m.stretch}>{p.title}</Link>
        </h2>
        <p className={m.leadDek}>{p.excerpt}</p>
        <Byline p={p} className={m.leadMeta} />
      </div>
      <RubricArt c={p.category} size="(max-width: 860px) 70vw, 560px" className={m.leadArt} />
    </article>
  );
}

/** Статья в списке: рубрика капителью, заголовок, два строки анонса, дата и время. Вся строка — ссылка. */
export function StoryRow({ p, as: H = "h3", kicker = true, big = false }: { p: BlogPost; as?: "h2" | "h3"; kicker?: boolean; big?: boolean }) {
  return (
    <li className={cx(m.row, big && m.rowBig)}>
      {kicker && <span className={m.kicker}>{p.category}</span>}
      <H className={m.rowTitle}>
        <Link href={`/blog/${p.id}`} className={m.stretch}>{p.title}</Link>
      </H>
      <p className={m.rowDek}>{p.excerpt}</p>
      <Byline p={p} author={false} />
    </li>
  );
}

/** Шапка открытой рубрики: рендер на поле, название и о чём она. */
export function RubricHead({ c }: { c: Rubric }) {
  return (
    <div className={m.wrap}>
      <header className={m.rubricHead}>
        <RubricArt c={c} size="(max-width: 860px) 96px, 150px" className={m.rubricHeadArt} ratio="1" />
        <div>
          <span className={m.kicker}>Рубрика</span>
          <h2 className={m.rubricTitle}>{c}</h2>
          <p className={m.rubricAbout}>{RUBRIC[c].about}</p>
        </div>
      </header>
    </div>
  );
}

/** Колонка рубрик: маленький рендер — знак раздела, название и о чём она. */
export function RubricRail({ rubrics, active }: { rubrics: Rubric[]; active?: Rubric }) {
  return (
    <section aria-labelledby="rubrics-title">
      <h2 id="rubrics-title" className={m.railHead}>Рубрики</h2>
      <ul className={m.rubrics}>
        {rubrics.map((c) => (
          <li key={c}>
            <Link href={rubricHref(c)} className={m.rubric} aria-current={active === c ? "page" : undefined}>
              <RubricArt c={c} size="72px" className={m.rubricArt} ratio="1" />
              <span>
                <b>{c}</b>
                <small>{RUBRIC[c].about}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Один сдержанный призыв: линейка сверху, заголовок журнала, фраза и одна кнопка. wide — в строку (под статьёй). */
export function QuietCta({ wide = false }: { wide?: boolean }) {
  return (
    <aside className={cx(m.cta, wide && m.ctaWide)} aria-labelledby={wide ? "cta-wide" : "cta-rail"}>
      <div>
        <span className={m.kicker}>Бесплатно</span>
        <h2 id={wide ? "cta-wide" : "cta-rail"} className={m.ctaTitle}>Узнай, какие программы и гранты тебе подходят</h2>
        <p className={m.ctaText}>Оценка профиля, подбор программ и план по шагам. Вход через Telegram, Google или почту, потом анкета на 3 минуты.</p>
      </div>
      <Link href="/quiz" className={m.ctaBtn}>
        Оценить профиль
        <I.ArrowRight size={18} />
      </Link>
    </aside>
  );
}

/** Узкая строка журнала над статьёй: название (ссылка на журнал) и рубрики на компьютере. */
export function MagBar({ active, rubrics }: { active?: Rubric; rubrics: Rubric[] }) {
  return (
    <div className={m.wrap}>
      <div className={m.bar}>
        <Link href="/blog" className={m.barTitle}>
          <I.ChevronLeft size={18} />
          <Title as="span" />
        </Link>
        <nav className={m.barNav} aria-label="Рубрики">
          {rubrics.map((c) => (
            <Link key={c} href={rubricHref(c)} aria-current={active === c ? "page" : undefined}>{c}</Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
