"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth, usePlan } from "@/lib/auth";
import { useStore } from "@/lib/clientStore";
import AuthGate from "./auth/AuthGate";
import CoinPill from "./coins/CoinPill";
import DemoTour from "./DemoTour";
import LangSwitch from "./LangSwitch";
import ThemeToggle from "./ThemeToggle";
import * as I from "./icons";
import Wordmark from "@/components/brand/Wordmark";
import WinterGarland from "@/components/winter/WinterGarland";
import TgTabBar from "@/components/tg/TgTabBar";
import { useWinter } from "@/lib/useSeason";
import { useNotifications } from "@/lib/useNotifications";
import { useTgMode } from "@/lib/telegramApp";
import UserAvatar from "@/components/avatar/UserAvatar";
import { useMyAvatar } from "@/lib/useAvatar";

type NavItem = { href: string; label: string; icon: (p: { size?: number; className?: string }) => React.ReactNode };

// Меню — по задачам ученика: что выбрать, как подготовиться, что подать. Аккаунт — компактно внизу.
const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Поступление",
    items: [
      { href: "/dashboard", label: "Главная", icon: I.Home },
      { href: "/programs", label: "Подбор вузов", icon: I.ListIcon },
      { href: "/career", label: "Профориентация", icon: I.Compass },
      { href: "/roadmap", label: "Дорожная карта", icon: I.MapIcon },
      { href: "/events", label: "Ивенты", icon: I.Calendar },
    ],
  },
  {
    title: "Подготовка",
    items: [
      { href: "/diary", label: "Дневник", icon: I.Book },
      { href: "/mocks", label: "Моки SAT / IELTS", icon: I.Timer },
      { href: "/lessons", label: "Уроки", icon: I.Play },
      { href: "/flashcards", label: "Карточки", icon: I.Cards },
      { href: "/interview", label: "Интервью", icon: I.Chat },
      { href: "/timer", label: "Таймер учёбы", icon: I.Clock },
    ],
  },
  {
    title: "Заявка",
    items: [
      { href: "/essays", label: "Эссе", icon: I.Pen },
      { href: "/activities", label: "Активности", icon: I.Target },
      { href: "/review", label: "Разбор заявки", icon: I.Chart },
      { href: "/portfolio", label: "Сайт-портфолио", icon: I.Globe },
    ],
  },
  {
    title: "Ещё",
    items: [
      { href: "/assistant", label: "AI Advisor", icon: I.Spark },
      { href: "/community", label: "Комьюнити", icon: I.Users },
      { href: "/community/friends", label: "Друзья", icon: I.UserPlus },
      { href: "/notifications", label: "Уведомления", icon: I.Bell },
      { href: "/support", label: "Поддержка", icon: I.Help },
    ],
  },
];
const PROFILE: NavItem = { href: "/profile", label: "Профиль", icon: I.User };
const COINS: NavItem = { href: "/coins", label: "UniCoins", icon: I.Coin };
const PARENT: NavItem = { href: "/parent", label: "Родителям", icon: I.Family };
const PRICING: NavItem = { href: "/pricing", label: "Тарифы", icon: I.Card };
// «Ещё» — вкладка нижней панели в Telegram Mini App (components/tg), в меню сайта её нет.
const MORE: NavItem = { href: "/more", label: "Ещё", icon: I.More };
const ALL = [...GROUPS.flatMap((g) => g.items), PROFILE, COINS, PARENT, PRICING, MORE];

export function initials(name?: string): string {
  if (!name) return "UH";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { garland } = useWinter();
  const path = usePathname();
  const store = useStore();
  const { user, ready } = useAuth();
  const { unread } = useNotifications();
  const myAvatar = useMyAvatar();
  const [open, setOpen] = useState(false);
  // В Telegram Mini App кабинет выглядит как приложение: своя нижняя панель и «Ещё» вместо бокового меню и бургера.
  const tg = useTgMode();
  // Раздел — по самому длинному совпадению адреса (/community/friends — «Друзья», а не «Комьюнити»).
  const current = ALL.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  // Заголовок вкладки браузера — по разделу, чтобы вкладки и история различались.
  // Next подставляет <title> из метаданных позже (потоком) и перетирает наш — следим за <head> и возвращаем свой.
  useEffect(() => {
    if (!current) return;
    const want = `${current.label} · UniHelper`;
    const fix = () => {
      // На uz/en заголовок переводит словарь — перевод нашего заголовка тоже «наш», иначе бесконечная перебранка.
      const tr = (window as unknown as { __uhTr?: (s: string) => string }).__uhTr;
      if (document.title !== want && document.title !== tr?.(want)) document.title = want;
    };
    fix();
    const mo = new MutationObserver(fix);
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [current]);

  // Поддержка прикладывает к обращению страницу, с которой пришли (components/support/SupportForm.tsx).
  useEffect(() => {
    try {
      if (path !== "/support") sessionStorage.setItem("uh-prev-path", path);
    } catch {}
  }, [path]);

  // Мобильное меню закрывается по Esc, как любое окно.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);
  // «Родителям» — только в кабинете родителя; ученик подключает родителей в профиле (блок «Родители»).
  const account = store?.role === "parent" ? [PARENT, PROFILE, COINS] : [PROFILE, COINS];
  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label="Разделы">
      {GROUPS.map((g, gi) => (
        <div key={g.title} className="flex flex-col gap-0.5">
          <div className={`lbl px-3 pb-1 text-[11px] uppercase ${gi ? "pt-4" : "pt-1"}`}>{g.title}</div>
          {g.items.map((n) => (
            <NavLink key={n.href} {...n} on={current?.href === n.href} onClick={close} />
          ))}
        </div>
      ))}
      <div className={`mt-3 grid gap-1.5 border-t border-line pt-3 ${account.length > 2 ? "grid-cols-3" : "grid-cols-2"}`} aria-label="Аккаунт">
        {account.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            onClick={close}
            aria-current={current?.href === n.href ? "page" : undefined}
            className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs font-bold ${current?.href === n.href ? "bg-primary-soft text-primary-ink" : "text-ink-2 hover:bg-primary-soft"}`}
          >
            <n.icon size={18} />
            {n.label}
          </Link>
        ))}
      </div>
    </nav>
  );

  return (
    <div className="relative flex min-h-screen">
      <WinterGarland className="inset-x-0 top-0 z-[35] w-full" />
      <aside className="app-chrome tg-hide member-only glass sticky top-0 hidden h-screen w-[250px] flex-none overflow-y-auto rounded-none border-y-0 border-l-0 px-4 py-5 shadow-none lg:block">
        <Brand />
        {nav}
        <PlanCard on={current?.href === PRICING.href} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 bg-[rgba(10,14,28,.5)] lg:hidden" onClick={close}>
          <aside
            role="dialog"
            aria-modal
            aria-label="Меню"
            className="h-full w-[280px] max-w-[calc(100vw-48px)] overflow-y-auto bg-surface-solid px-4 py-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <Brand />
              <button className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line text-muted" aria-label="Закрыть меню" onClick={close}>
                <I.Close size={18} />
              </button>
            </div>
            {nav}
            <div className="mt-4 flex items-center gap-2.5">
              <LangSwitch />
              <ThemeToggle />
            </div>
            <PlanCard on={current?.href === PRICING.href} onClick={close} />
          </aside>
        </div>
      )}

      <main className={`app-main min-w-0 flex-1 px-4 pb-28 sm:px-8 lg:pb-12 ${garland ? "pt-9 sm:pt-8" : "pt-4 sm:pt-6"} ${store?.demo?.active && store.demo.tour ? "xl:pr-[400px]" : ""}`}>
        <header className="app-chrome flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {/* Гость (например, на тарифах): логотип вместо меню — разделы кабинета ему всё равно закрыты. */}
            <Link href="/" className="guest-only flex items-center gap-2"><I.Logo size={28} /><Wordmark className="text-lg max-[420px]:hidden" /></Link>
            <button
              className="tg-hide member-only relative flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface lg:hidden"
              aria-label={unread ? `Открыть меню: новых уведомлений ${unread}` : "Открыть меню"}
              onClick={() => setOpen(true)}
            >
              <I.Menu />
              {unread > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-surface-solid bg-red" aria-hidden />}
            </button>
            <div className="member-only min-w-0 truncate text-[17px] font-extrabold">{current?.label ?? "UniHelper"}</div>
          </div>
          {/* На телефоне — только монеты и аватар; язык, тема и уведомления — в меню */}
          <div className="flex flex-none items-center gap-2 sm:gap-2.5">
            <CoinPill />
            <div className="tg-hide hidden items-center gap-2.5 sm:flex">
              <LangSwitch />
              <ThemeToggle />
              <BellLink />
            </div>
            {/* Гость на телефоне: язык рядом с «Войти» (у вошедших язык — в меню). */}
            <LangSwitch compact className="guest-only sm:hidden" />
            {ready && !user && (
              <Link href={`/login?next=${encodeURIComponent(path)}`} className="btn-secondary px-4 py-2.5 text-sm">Войти</Link>
            )}
            <Link href="/profile" aria-label="Профиль" className="member-only flex h-11 w-11 items-center justify-center rounded-full">
              <UserAvatar avatar={myAvatar?.avatar} name={user?.name ?? store?.contact?.fullName ?? user?.email ?? "UH"} size={44} />
            </Link>
          </div>
        </header>
        {store?.demo?.active && (
          <p className="mt-4 rounded-xl bg-orange-soft px-4 py-2 text-[13px] font-semibold text-orange-ink-2">
            Демо-режим: ученик и его история вымышленные, мок-баллы посчитаны движком на смоделированных ответах. ИИ отвечает вживую.
          </p>
        )}
        <div className={store?.demo?.active ? "mt-5 pb-64 sm:mt-6 sm:pb-28 xl:pb-0" : "mt-5 sm:mt-6"}><AuthGate>{children}</AuthGate></div>
      </main>
      {store?.demo?.active && <DemoTour demo={store.demo} />}
      <TabBar path={path} onMenu={() => setOpen(true)} />
      {tg && (
        <div className="app-chrome member-only">
          <TgTabBar path={path} unread={unread} />
        </div>
      )}
    </div>
  );
}

const TABS = [
  { href: "/dashboard", label: "Главная", icon: I.Home },
  { href: "/diary", label: "Дневник", icon: I.Book },
  { href: "/programs", label: "Вузы", icon: I.ListIcon },
  { href: "/mocks", label: "Моки", icon: I.Timer },
  { href: "/roadmap", label: "План", icon: I.MapIcon },
];

/** Нижняя панель на телефоне: основные разделы под большим пальцем, остальное — в меню. */
function TabBar({ path, onMenu }: { path: string; onMenu: () => void }) {
  const item = "flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-bold";
  return (
    <nav aria-label="Основные разделы" className="app-chrome tg-hide member-only fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface-solid px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {TABS.map((t) => {
        const on = path === t.href || path.startsWith(t.href + "/");
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`${item} ${on ? "text-primary" : "text-muted"}`}>
            <t.icon size={20} />
            {t.label}
          </Link>
        );
      })}
      <button className={`${item} text-muted`} onClick={onMenu} aria-label="Все разделы">
        <I.Menu size={20} />
        Меню
      </button>
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2 pb-4">
      <I.Logo />
      <div>
        <div className="text-[17px]"><Wordmark /></div>
        <div className="text-xs text-muted">Кабинет поступающего</div>
      </div>
    </Link>
  );
}

function NavLink(props: NavItem & { on: boolean; onClick: () => void }) {
  const Icon = props.icon;
  return (
    <Link
      href={props.href}
      onClick={props.onClick}
      aria-current={props.on ? "page" : undefined}
      className={`flex min-h-9 items-center gap-3 rounded-xl px-3 py-1.5 text-[15px] font-semibold ${
        props.on ? "bg-primary-soft text-primary-ink" : "text-ink-2 hover:bg-primary-soft"
      }`}
    >
      <Icon size={18} />
      {props.label}
    </Link>
  );
}

/** Тариф и вход в «Тарифы»: одна компактная строка внизу меню. */
function PlanCard({ on, onClick }: { on?: boolean; onClick?: () => void }) {
  const { isPro, planExpiresAt } = usePlan();
  const until = isPro && planExpiresAt ? new Date(planExpiresAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : null;
  return (
    <Link
      href="/pricing"
      onClick={onClick}
      aria-current={on ? "page" : undefined}
      className={`mt-3 flex items-center gap-3 rounded-2xl px-3 py-2.5 ${isPro ? "grad-card" : on ? "bg-primary-soft text-primary-ink" : "bg-line-3 text-ink"}`}
    >
      <I.Card size={18} className="flex-none" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold">{until ? `Pro до ${until}` : isPro ? "Pro" : "Тариф Free"}</span>
        <span className={`block text-xs leading-snug ${isPro ? "opacity-90" : "text-muted"}`}>{isPro ? "Все функции открыты" : "Что даёт Pro"}</span>
      </span>
      <I.ChevronRight size={16} className="flex-none opacity-70" />
    </Link>
  );
}

/** Колокольчик: уведомления аккаунта (ответы по заявкам и т. п.) со счётчиком непрочитанных. */
function BellLink() {
  const { unread } = useNotifications();
  return (
    <Link href="/notifications" aria-label={unread ? `Уведомления: новых ${unread}` : "Уведомления"} className="member-only relative flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface">
      <I.Bell />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red px-1 text-[11px] font-extrabold text-white" aria-hidden>
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
