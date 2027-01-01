"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import * as I from "@/components/icons";
import LangSwitch from "@/components/LangSwitch";
import ThemeToggle from "@/components/ThemeToggle";
import MunMark from "@/components/muns/MunMark";
import { useAuth } from "@/lib/auth";

// Шапка и подвал uniMUNs: «шапка документа» — строка с кодом и датой, знак (логотип UniHelper в эмблеме ассамблеи),
// навигация подчёркиванием, прямоугольные кнопки. Аккаунт общий с UniHelper.

const NAV = [
  { href: "/muns", label: "Повестка" },
  { href: "/muns/chair", label: "Пульт чеира" },
  { href: "/muns/guide", label: "Гайд делегата" },
];

export function MunWordmark({ size = "text-[22px]" }: { size?: string }) {
  return (
    <span className={`font-[family-name:var(--font-mag)] font-extrabold tracking-[-0.03em] ${size}`} translate="no">
      <span style={{ color: "var(--lg-fox)" }}>uni</span>
      <span style={{ color: "var(--mun-ink)" }}>MUNs</span>
    </span>
  );
}

function Today() {
  const [d, setD] = useState("");
  useEffect(() => setD(new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" }).format(new Date())), []);
  return <span suppressHydrationWarning>Ташкент{d ? `, ${d}` : ""}</span>;
}

function Account({ full = false }: { full?: boolean }) {
  const { user } = useAuth();
  const path = usePathname() || "/muns";
  if (user) {
    return (
      <Link href="/dashboard" className={`mun-btn mun-btn-sec ${full ? "w-full" : "!min-h-10 !px-3 text-sm"}`}>
        <I.User size={16} /> <span className="max-w-[9rem] truncate" translate="no">{user.name || "Кабинет"}</span>
      </Link>
    );
  }
  return (
    <Link href={`/login?next=${encodeURIComponent(path)}`} className={`mun-btn mun-btn-sec ${full ? "w-full" : "!min-h-10 !px-3 text-sm"}`}>
      Войти через UniHelper
    </Link>
  );
}

export function MunHeader() {
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const active = (href: string) => (href === "/muns" ? path === "/muns" || /^\/muns\/(?!chair|guide|add)[^/]+$/.test(path) : path.startsWith(href));
  return (
    <header className="app-chrome sticky top-0 z-30" style={{ background: "var(--mun-bg)" }}>
      <div className="border-b" style={{ borderColor: "var(--mun-line-2)" }}>
        <div className="mx-auto flex h-7 max-w-6xl items-center justify-between px-4 mun-code" style={{ color: "var(--mun-faint)" }}>
          <span className="hidden sm:inline" translate="no">UNIMUNS · MODEL UN · UZ</span>
          <span className="whitespace-nowrap"><Today /></span>
        </div>
      </div>
      <div className="border-b" style={{ borderColor: "var(--mun-line)" }}>
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Link href="/muns" className="flex items-center gap-2.5" aria-label="uniMUNs — повестка">
            <MunMark size={42} />
            <MunWordmark />
          </Link>
          <nav className="ml-6 hidden h-full items-stretch gap-5 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="flex items-center border-b-2 text-[15px] font-semibold" style={active(n.href) ? { borderColor: "var(--mun-gold)", color: "var(--mun-ink)" } : { borderColor: "transparent", color: "var(--mun-muted)" }}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <LangSwitch compact />
            <ThemeToggle />
            <Account />
            <Link href="/muns/add" className="mun-btn mun-btn-pri !min-h-10 text-sm">Добавить MUN</Link>
          </div>
          <ThemeToggle className="ml-auto md:hidden" />
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center md:hidden" style={{ color: "var(--mun-ink)" }} aria-label={open ? "Закрыть меню" : "Открыть меню"} aria-expanded={open} onClick={() => setOpen((x) => !x)}>
            {open ? <I.Close size={22} /> : <I.Menu size={22} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-b px-4 pb-5 pt-1 md:hidden" style={{ borderColor: "var(--mun-line)", background: "var(--mun-bg)" }}>
          <nav className="divide-y" style={{ borderColor: "var(--mun-line-2)" }}>
            {NAV.map((n, i) => (
              <Link key={n.href} href={n.href} className="flex items-baseline gap-3 py-3.5 text-lg font-semibold" style={{ borderColor: "var(--mun-line-2)", color: active(n.href) ? "var(--mun-ink)" : "var(--mun-muted)" }}>
                <span className="mun-code w-6" style={{ color: "var(--mun-faint)" }}>{String(i + 1).padStart(2, "0")}</span>
                <span className="font-[family-name:var(--font-mag)]">{n.label}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-4 grid gap-2">
            <Link href="/muns/add" className="mun-btn mun-btn-pri w-full">Добавить свой MUN</Link>
            <Account full />
            <div className="pt-2"><LangSwitch /></div>
          </div>
        </div>
      )}
    </header>
  );
}

export function MunFooter() {
  return (
    <footer className="app-chrome mt-20 border-t-4 border-double" style={{ borderColor: "var(--mun-line)" }}>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-[1.4fr_1fr]" style={{ color: "var(--mun-muted)" }}>
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <MunMark size={36} />
            <MunWordmark size="text-lg" />
          </div>
          <p className="max-w-md">Все Model UN Узбекистана на одной повестке: даты, взносы, комитеты, чеиры, регистрация и напоминания. Сделано командой <Link href="/" className="mun-link" style={{ color: "var(--mun-ink)" }}>UniHelper</Link> — бесплатно для делегатов и организаторов.</p>
          <p className="mun-code" style={{ color: "var(--mun-faint)" }}>Данные о MUN — от организаторов. Перед оплатой сверяйте детали у них.</p>
        </div>
        <nav className="grid content-start gap-2 sm:justify-items-end">
          <Link href="/muns/add" className="mun-link" style={{ color: "var(--mun-ink)" }}>Добавить свой MUN</Link>
          <Link href="/muns/chair" className="mun-link">Пульт чеира</Link>
          <Link href="/muns/guide" className="mun-link">Гайд делегата</Link>
          <Link href="/privacy" className="mun-link">Конфиденциальность</Link>
        </nav>
      </div>
    </footer>
  );
}
