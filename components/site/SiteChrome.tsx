import Link from "next/link";
import ConsentLink from "@/components/ConsentLink";
import * as I from "@/components/icons";
import LangSwitch from "@/components/LangSwitch";
import Wordmark from "@/components/brand/Wordmark";
import SiteMenu, { type SiteLink } from "./SiteMenu";

// Шапка и подвал публичных страниц (блог, курсы, демо, тарифы для гостя, вход, анкета) — одни на всех.
// Лендинг держит свою стеклянную шапку с тем же набором пунктов (components/landing/LandingV4.tsx).
// Рендерятся на сервере; переключатель языка и меню — клиентские.

const NAV: SiteLink[] = [
  { href: "/courses", label: "Курсы" },
  { href: "/blog", label: "Блог" },
  { href: "/pricing", label: "Тарифы" },
  { href: "/team", label: "Команда" },
];

/** Логотип — ссылка на главную. Надпись на телефоне скрыта: шапка должна поместиться в одну строку. */
function Brand({ wordmark = "sm" }: { wordmark?: "sm" | "always" }) {
  return (
    <Link href="/" aria-label="UniHelper — на главную" className="flex min-h-11 flex-none items-center gap-2.5">
      <I.Logo size={30} />
      <Wordmark className={`text-xl ${wordmark === "sm" ? "hidden sm:inline" : ""}`} />
    </Link>
  );
}

/**
 * Шапка в одну строку: логотип, Курсы, Блог, Тарифы, Команда, язык, «Войти» и «Начать».
 * На телефоне — логотип, язык, «Начать» и кнопка меню (разделы и «Войти» — в меню).
 * Вошедшему вместо «Войти» и «Начать» — «Кабинет» (классы guest-only / member-only, см. globals.css).
 */
export function SiteHeader({ active }: { active?: string }) {
  return (
    <header className="app-chrome mx-auto flex max-w-[1180px] items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6 sm:py-4">
      <Brand />
      <nav aria-label="Разделы сайта" className="hidden items-center gap-1 text-sm font-bold lg:flex">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active === n.href ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full px-3.5 ${active === n.href ? "bg-primary-soft text-primary-ink" : "text-body hover:text-ink"}`}
          >
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="flex flex-none items-center gap-2">
        <LangSwitch compact />
        <Link href="/login" className="guest-only btn-secondary hidden px-4 py-2.5 text-sm md:inline-flex">Войти</Link>
        <Link href="/quiz" className="guest-only btn-primary px-3.5 py-2.5 text-sm">Начать</Link>
        <Link href="/dashboard" className="member-only btn-primary px-3.5 py-2.5 text-sm">Кабинет</Link>
        <SiteMenu links={NAV} active={active} />
      </div>
    </header>
  );
}

/** Упрощённая шапка (вход, анкета): логотип, язык и, по желанию, «На главную» (на телефоне на главную ведёт логотип). */
export function SiteHeaderSimple({ home = false, className = "max-w-[720px]" }: { home?: boolean; className?: string }) {
  return (
    <header className={`app-chrome mx-auto flex w-full items-center justify-between gap-3 px-4 py-4 sm:py-5 ${className}`}>
      <Brand wordmark="always" />
      <div className="flex flex-none items-center gap-2">
        <LangSwitch compact />
        {home && (
          <Link href="/" className="btn-secondary hidden px-4 py-2.5 text-sm sm:inline-flex">На главную</Link>
        )}
      </div>
    </header>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start">
      <b className="mb-1 text-ink">{title}</b>
      {children}
    </div>
  );
}

const fl = "inline-flex min-h-9 items-center hover:text-ink";

/**
 * Подвал публичных страниц: колонки как на лендинге (Продукт, Партнёрам, Компания).
 * short — одна строка ссылок для анкеты и входа. data-sticky-stop — прячет закреплённую кнопку StickyCta.
 */
export function SiteFooter({ short = false }: { short?: boolean }) {
  if (short) {
    return (
      <footer data-sticky-stop className="app-chrome mx-auto mt-12 w-full max-w-[720px] border-t border-line px-4 py-6 text-sm text-muted">
        <nav className="flex flex-wrap gap-x-5 font-bold" aria-label="Ссылки в подвале">
          <Link href="/" className={fl}>На главную</Link>
          <Link href="/team" className={fl}>Команда</Link>
          <Link href="/privacy" className={fl}>Конфиденциальность</Link>
          <Link href="/demo#partners" className={fl}>Контакты</Link>
        </nav>
        <p className="mt-2 text-xs">© 2026 UniHelper</p>
      </footer>
    );
  }
  return (
    <footer data-sticky-stop className="app-chrome mx-auto mt-16 w-full max-w-[1180px] border-t border-line px-4 pb-8 pt-10 text-sm text-muted sm:px-6">
      <div className="flex flex-wrap justify-between gap-10">
        <div className="max-w-[300px] leading-relaxed">
          <Link href="/" className="flex items-center gap-2 text-ink" aria-label="UniHelper — на главную">
            <I.Logo size={26} />
            <Wordmark className="text-lg" />
          </Link>
          <p className="mt-2">Помощник по поступлению за рубеж и в частные вузы Узбекистана.</p>
        </div>
        <nav className="grid grid-cols-2 gap-x-12 gap-y-8 font-semibold sm:grid-cols-3" aria-label="Ссылки в подвале">
          <FooterCol title="Продукт">
            <Link href="/quiz" className={fl}>Оценить профиль</Link>
            <Link href="/courses" className={fl}>Курсы</Link>
            <Link href="/blog" className={fl}>Блог</Link>
            <Link href="/pricing" className={fl}>Тарифы</Link>
            <Link href="/dashboard" className={`member-only ${fl}`}>Кабинет</Link>
            <ConsentLink className={`${fl} text-left`} />
          </FooterCol>
          <FooterCol title="Партнёрам">
            <Link href="/demo#partners" className={fl}>Школам</Link>
            <Link href="/demo#partners" className={fl}>Вузам</Link>
            <Link href="/demo#partners" className={fl}>Организаторам</Link>
            <Link href="/demo" className={fl}>Инвесторам</Link>
          </FooterCol>
          <FooterCol title="Компания">
            <Link href="/team" className={fl}>Команда</Link>
            <Link href="/privacy" className={fl}>Конфиденциальность</Link>
            <Link href="/demo#partners" className={fl}>Контакты</Link>
          </FooterCol>
        </nav>
      </div>
      <p className="mt-8 text-xs">© 2026 UniHelper</p>
    </footer>
  );
}

/** Карточка-призыв: бесплатная оценка профиля. Рамка inv-card видна и в тёмной теме. */
export function ProfileCta({ text = "Узнай, какие программы и гранты тебе подходят и что усилить. Бесплатно: вход через Telegram, Google или почту, потом анкета на 3 минуты." }: { text?: string }) {
  return (
    <div data-sticky-stop className="inv-card rounded-[24px] p-6 sm:p-8">
      <div className="text-xs font-extrabold tracking-[0.16em] text-navy-text">БЕСПЛАТНО</div>
      <div className="mt-2 text-2xl font-extrabold tracking-tight">Оцени свой профиль</div>
      <p className="mt-2 max-w-[560px] text-navy-text">{text}</p>
      <Link href="/quiz" className="btn-primary mt-5 inline-flex">
        Оценить профиль
        <I.ArrowRight />
      </Link>
    </div>
  );
}

/** «Поделиться в Telegram» — стандартная ссылка t.me/share, без скриптов. */
export function ShareTelegram({ url, text }: { url: string; text: string }) {
  const href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn-secondary px-4 py-2.5 text-sm">
      <I.Send size={16} />
      Поделиться в Telegram
    </a>
  );
}
