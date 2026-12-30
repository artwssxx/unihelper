"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import * as I from "@/components/icons";
import TgIcon from "@/components/tg/TgIcon";
import { setTgSheet, tgHaptic, useTgSheet } from "@/lib/telegramApp";
import { TG_LEARN_BIG, TG_LEARN_SMALL, TG_TABS, tgTabFor, type TgSection } from "@/lib/tgShell";

// Нижняя панель кабинета в Telegram Mini App — как в приложении для телефона (mobile/src/ui/TabBar.tsx):
// капсула из 4 вкладок, подсветка переезжает пружиной, посередине поднятая кнопка «Учиться» (книга → крестик) с листом.
// Слои: лист и панель (z 36–38) — над страницей, но под окнами страниц (z-40/50), как старая панель.

const ICONS = { home: I.Home, programs: I.Grad, events: I.Calendar, more: I.More } as const;
const close = () => setTgSheet(null);

export default function TgTabBar({ path, unread }: { path: string; unread: number }) {
  const sheet = useTgSheet();
  const open = sheet === "learn";
  const cur = tgTabFor(path);
  const slot = TG_TABS.findIndex((t) => t.tab === cur);
  const learnOn = open || cur === "learn";

  return (
    <>
      <LearnSheet open={open} />
      <nav aria-label="Основные разделы" className="tg-bar fixed inset-x-0 bottom-0 z-[38] px-3">
        <div className="relative mx-auto max-w-[520px]">
          <div className="tg-capsule relative flex rounded-[26px] p-1.5">
            <span
              aria-hidden
              className="tg-pill absolute bottom-1.5 left-1.5 top-1.5 rounded-[20px] bg-primary-soft"
              style={{ transform: `translateX(${slot * 100}%)`, opacity: cur === "learn" || open ? 0 : 1 }}
            />
            {TG_TABS.map((t) => {
              if (!t.href) {
                return (
                  <div key={t.tab} className="flex min-h-14 flex-1 items-end justify-center pb-1" aria-hidden>
                    <span className={`text-[11px] font-bold ${learnOn ? "text-primary-ink" : "text-soft"}`}>{t.label}</span>
                  </div>
                );
              }
              const on = !open && t.tab === cur;
              const Icon = ICONS[t.tab as keyof typeof ICONS];
              return (
                <Link
                  key={t.tab}
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  onClick={() => {
                    if (open) close();
                    if (t.tab !== cur) tgHaptic("select");
                  }}
                  className={`tg-tab relative z-[1] flex min-h-14 flex-1 flex-col items-center justify-center gap-[3px] text-[11px] font-bold ${on ? "text-primary-ink" : "text-soft"}`}
                >
                  <span key={on ? "on" : "off"} className={`relative ${on ? "tg-pop" : ""}`}>
                    <Icon size={22} />
                    {t.tab === "more" && unread > 0 && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--nt-panel)] bg-red" aria-hidden />}
                  </span>
                  {t.label}
                  {t.tab === "more" && unread > 0 && <span className="sr-only">: новых уведомлений {unread}</span>}
                </Link>
              );
            })}
          </div>
          <div className="tg-fab-wrap" data-open={open ? "" : undefined}>
            <button
              type="button"
              aria-expanded={open}
              aria-label={open ? "Закрыть" : "Учиться: моки, Юни, уроки"}
              onClick={() => {
                tgHaptic("impact");
                setTgSheet(open ? null : "learn");
              }}
              className="tg-fab relative flex h-[62px] w-[62px] items-center justify-center rounded-full"
            >
              <span className="tg-fab-book flex"><I.Book size={28} /></span>
              <span className="tg-fab-x absolute inset-0 flex items-center justify-center"><I.Plus size={28} /></span>
            </button>
          </div>
        </div>
      </nav>
    </>
  );
}

/** Лист «Учиться» (mobile/src/ui/LearnSheet.tsx): моки и Юни крупно, ниже — уроки, карточки, Speaking, интервью, эссе, повторение, заметки. */
function LearnSheet({ open }: { open: boolean }) {
  // Пока лист открыт — страница под ним не прокручивается, Esc закрывает.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = () => {
    tgHaptic("impact");
    close();
  };

  return (
    <>
      <div className="tg-scrim fixed inset-0 z-[36]" data-open={open ? "" : undefined} onClick={close} aria-hidden />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Учиться"
        aria-hidden={!open}
        data-open={open ? "" : undefined}
        className="tg-sheet fixed inset-x-0 bottom-0 z-[37] mx-auto max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[32px] px-[18px] pt-2.5"
      >
        <div className="mx-auto mb-3.5 h-[5px] w-[42px] rounded-full bg-line-2" aria-hidden />
        <div className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-[var(--nt-eyebrow)]">Учиться</div>
        <h2 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight">
          Чем займёмся <span className="serif-accent text-[30px] text-orange">сегодня?</span>
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {TG_LEARN_BIG.map((s, i) => (
            <Link
              key={s.key}
              href={s.href}
              onClick={pick}
              tabIndex={open ? undefined : -1}
              className={`tg-rise tg-press tg-big ${i === 0 ? "tg-big-blue" : "tg-big-navy"} relative flex min-h-[168px] flex-col justify-end overflow-hidden rounded-[24px] p-4`}
              style={{ "--i": i } as React.CSSProperties}
            >
              <Image
                src={i === 0 ? "/landing/plane.webp" : "/landing/fox.webp"}
                width={i === 0 ? 600 : 1476}
                height={i === 0 ? 390 : 1714}
                quality={90}
                sizes="112px"
                alt=""
                className="pointer-events-none absolute -right-1.5 -top-1 h-[104px] w-[112px] object-contain"
              />
              <b className="text-[19px] font-extrabold leading-tight">{s.title}</b>
              <span className="mt-0.5 text-xs font-semibold leading-snug opacity-80">{s.sub}</span>
            </Link>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {TG_LEARN_SMALL.map((s, i) => (
            <SmallTile key={s.key} s={s} i={i + 2} onPick={pick} focusable={open} />
          ))}
        </div>
      </section>
    </>
  );
}

function SmallTile({ s, i, onPick, focusable }: { s: TgSection; i: number; onPick: () => void; focusable: boolean }) {
  return (
    <Link
      href={s.href}
      onClick={onPick}
      tabIndex={focusable ? undefined : -1}
      className="tg-rise tg-press flex min-h-[68px] items-center gap-2.5 rounded-[18px] border border-line bg-surface p-3"
      style={{ "--i": i } as React.CSSProperties}
    >
      <span className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xl bg-primary-soft text-[var(--nt-rot)]">
        <TgIcon name={s.icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 text-[14.5px] font-extrabold leading-[18px]">{s.title}</b>
        <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-soft">{s.sub}</span>
      </span>
    </Link>
  );
}
