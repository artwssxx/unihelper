"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as I from "@/components/icons";

export type SiteLink = { href: string; label: string };

/** Меню разделов в шапке публичных страниц на телефоне и планшете (до lg): кнопка-иконка и выпадающий список. */
export default function SiteMenu({ links, active }: { links: SiteLink[]; active?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-[15px] font-bold";
  return (
    <div ref={box} className="relative lg:hidden">
      <button
        type="button"
        aria-label={open ? "Закрыть меню" : "Открыть меню"}
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface"
      >
        {open ? <I.Close /> : <I.Menu />}
      </button>
      {open && (
        <nav
          id="site-menu"
          aria-label="Разделы сайта"
          className="absolute right-0 top-full z-40 mt-2 w-60 rounded-2xl border border-line bg-surface-solid p-2 shadow-[var(--shadow)]"
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              aria-current={active === l.href ? "page" : undefined}
              className={`${item} ${active === l.href ? "bg-primary-soft text-primary-ink" : "text-ink hover:bg-line-3"}`}
            >
              {l.label}
              <I.ChevronRight size={16} className="text-muted" />
            </Link>
          ))}
          <div className="my-1.5 h-px bg-line" />
          <Link href="/login" onClick={() => setOpen(false)} className={`guest-only ${item} text-ink hover:bg-line-3`}>
            Войти
            <I.ChevronRight size={16} className="text-muted" />
          </Link>
          <Link href="/dashboard" onClick={() => setOpen(false)} className={`member-only ${item} text-ink hover:bg-line-3`}>
            Кабинет
            <I.ChevronRight size={16} className="text-muted" />
          </Link>
        </nav>
      )}
    </div>
  );
}
