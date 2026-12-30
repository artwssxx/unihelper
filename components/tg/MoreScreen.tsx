"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as I from "@/components/icons";
import LangSwitch from "@/components/LangSwitch";
import AvatarPicker from "@/components/avatar/AvatarPicker";
import UserAvatar from "@/components/avatar/UserAvatar";
import TgIcon from "@/components/tg/TgIcon";
import { useAuth, usePlan } from "@/lib/auth";
import { scoreProfile } from "@/lib/scoring/strength";
import { SITE_URL, SOCIAL_LINKS } from "@/lib/site";
import { setTgThemeMode, tgHaptic, tgOpenLink, useTgMode, useTgThemeMode } from "@/lib/telegramApp";
import { switchTheme } from "@/lib/themeSwitch";
import { tgMoreGroups, type TgThemeMode } from "@/lib/tgShell";
import { useCoins } from "@/lib/useCoins";
import { useNotifications } from "@/lib/useNotifications";
import { useProfile } from "@/lib/useProfile";
import { useMyAvatar } from "@/lib/useAvatar";

// «Ещё» — как экран приложения (mobile/src/app/(tabs)/more.tsx): кто я (сила профиля, UniCoins, уровень), тариф,
// все разделы по группам, оформление, язык и ссылки. Вкладка нижней панели в Telegram; вне его — обычный список разделов.

const fmtDay = (at: string | number) => new Date(at).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Tashkent" });

export default function MoreScreen() {
  const { user } = useAuth();
  const { profile, store } = useProfile();
  const { state: coins } = useCoins();
  const { isPro, planExpiresAt } = usePlan();
  const { unread } = useNotifications();
  const tg = useTgMode();
  const name = store?.contact?.fullName || user?.name || user?.email || "Ученик";
  const score = profile ? scoreProfile(profile).score : null;
  const myAvatar = useMyAvatar();
  const [picking, setPicking] = useState(false);

  return (
    <div className="mx-auto max-w-[640px] space-y-5">
      <section className="tg-in grad-card rounded-[24px] p-5">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => { tgHaptic("select"); setPicking(true); }}
            aria-label="Сменить аватар"
            className="tg-press relative flex-none rounded-full"
          >
            <UserAvatar avatar={myAvatar?.avatar} name={name} size={58} />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--inv)] bg-surface-solid text-primary" aria-hidden>
              <I.Pen size={12} />
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-extrabold" translate="no">{name}</div>
            {user?.email && <div className="truncate text-xs text-navy-text" translate="no">{user.email}</div>}
          </div>
          <Link href="/profile" onClick={() => tgHaptic()} aria-label="Профиль и анкета" className="tg-press flex h-11 w-11 flex-none items-center justify-center rounded-[14px] bg-navy-2">
            <I.Pen size={18} />
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <Stat href="/dashboard" label="сила" value={score == null ? "—" : String(score)} />
          <Stat href="/coins" label="UniCoins" value={coins ? String(coins.balance) : "…"} coin />
          <Stat href="/coins" label="уровень" value={coins ? String(coins.level.level) : "…"} />
        </div>
      </section>

      <Link
        href="/pricing"
        onClick={() => tgHaptic()}
        data-on={isPro ? "" : undefined}
        className="tg-in tg-press tg-pro relative flex min-h-[84px] items-center gap-3 overflow-hidden rounded-[24px] py-4 pl-[96px] pr-4"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <Image src="/landing/key.webp" width={1130} height={1388} quality={90} sizes="92px" alt="" className="pointer-events-none absolute -top-1.5 left-1.5 h-[92px] w-[92px] object-contain" />
        <span className="min-w-0 flex-1">
          <b className="block text-lg font-extrabold">{isPro ? "У тебя Pro" : "UniHelper Pro"}</b>
          <span className="block text-sm font-semibold opacity-80">
            {isPro ? (planExpiresAt ? <>действует до <span>{fmtDay(planExpiresAt)}</span></> : "действует") : "Все функции без ограничений"}
          </span>
        </span>
        <I.ChevronRight size={20} className="flex-none" />
      </Link>

      {tgMoreGroups(store?.role === "parent").map((g, gi) => (
        <section key={g.title} className="tg-in space-y-2" style={{ "--i": gi + 2 } as React.CSSProperties}>
          <h2 className="ml-1 text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--nt-eyebrow)]">{g.title}</h2>
          <div className="card rounded-[22px] px-3 py-1">
            {g.items.map((s, i) => (
              <Link
                key={s.key}
                href={s.href}
                onClick={() => tgHaptic()}
                className={`tg-press flex min-h-[60px] items-center gap-3 py-1.5 ${i < g.items.length - 1 ? "border-b border-line" : ""}`}
              >
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-[11px] bg-primary-soft text-[var(--nt-rot)]">
                  <TgIcon name={s.icon} size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-extrabold leading-tight">{s.title}</b>
                  <span className="block truncate text-xs text-soft">{s.sub}</span>
                </span>
                {s.key === "notifications" && unread > 0 && (
                  <span className="pill bg-red text-white" aria-label={`новых ${unread}`}>{unread > 9 ? "9+" : unread}</span>
                )}
                <I.ChevronRight size={18} className="flex-none text-soft" />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="tg-in space-y-2" style={{ "--i": 6 } as React.CSSProperties}>
        <h2 className="ml-1 text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--nt-eyebrow)]">Оформление</h2>
        <ThemeSegmented tg={tg} />
      </section>

      <section className="tg-in space-y-2" style={{ "--i": 7 } as React.CSSProperties}>
        <h2 className="ml-1 text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--nt-eyebrow)]">Язык</h2>
        <LangSwitch className="w-full [&>button]:flex-1 [&>button]:text-sm" />
      </section>

      <section className="tg-in card rounded-[22px] px-3 py-1" style={{ "--i": 8 } as React.CSSProperties}>
        <OutRow icon={<I.Send size={19} />} text="Наш Telegram-канал" href={SOCIAL_LINKS.telegram} />
        <OutRow icon={<I.Instagram size={19} />} text="Наш Instagram" href={SOCIAL_LINKS.instagram} last={!tg} />
        {tg && <OutRow icon={<I.Globe size={19} />} text="Открыть сайт в браузере" href={`${SITE_URL}/dashboard`} last />}
      </section>

      <Link href="/privacy" className="mx-auto flex min-h-9 w-fit items-center px-2 text-xs text-soft">UniHelper · Конфиденциальность</Link>
      {picking && <AvatarSheet name={name} onClose={() => setPicking(false)} />}
    </div>
  );
}

/** Лист выбора аватара (как нижний лист в приложении): рисунки, фото из Telegram, буквы имени. */
function AvatarSheet({ name, onClose }: { name: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(10,14,28,.5)] sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-labelledby="avT"
        className="max-h-[88vh] w-full max-w-[560px] space-y-4 overflow-y-auto rounded-t-[26px] bg-surface-solid p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="avT" className="text-xl font-extrabold">Аватар</h2>
          <button className="flex h-10 w-10 items-center justify-center rounded-xl text-muted" aria-label="Закрыть" onClick={onClose}><I.Close size={18} /></button>
        </div>
        <AvatarPicker name={name} />
        <button className="btn-primary w-full" onClick={onClose}>Готово</button>
      </div>
    </div>
  );
}

function Stat({ href, label, value, coin }: { href: string; label: string; value: string; coin?: boolean }) {
  return (
    <Link href={href} onClick={() => tgHaptic()} className="tg-press min-w-0 rounded-2xl bg-navy-2 px-3 py-2.5">
      <span className="flex items-center gap-1.5 text-xl font-extrabold tabular-nums">
        {coin && <I.Coin size={18} />}
        {value}
      </span>
      <span className="block truncate text-xs text-navy-text">{label}</span>
    </Link>
  );
}

/** Внешняя ссылка: в Telegram — через openLink/openTelegramLink, иначе — новая вкладка. */
function OutRow({ icon, text, href, last }: { icon: React.ReactNode; text: string; href: string; last?: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        tgHaptic();
        if (tgOpenLink(href)) e.preventDefault();
      }}
      className={`tg-press flex min-h-[56px] items-center gap-3 py-1.5 ${last ? "" : "border-b border-line"}`}
    >
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-[11px] bg-primary-soft text-[var(--nt-rot)]">{icon}</span>
      <b className="min-w-0 flex-1 text-[15px] font-extrabold">{text}</b>
      <I.External size={16} className="flex-none text-soft" />
    </a>
  );
}

// Тема страницы (data-theme на <html>) — для переключателя вне Telegram.
function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
const themeNow = (): "light" | "dark" => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** «Как в Telegram / Утро / Ночь» — как «Оформление» в приложении; вне Telegram — «Утро / Ночь». */
function ThemeSegmented({ tg }: { tg: boolean }) {
  const mode = useTgThemeMode();
  const page = useSyncExternalStore(subscribeTheme, themeNow, (): "light" | "dark" => "light");
  const value: TgThemeMode = tg ? mode : page;
  const items: { key: TgThemeMode; label: string }[] = [
    ...(tg ? [{ key: "auto" as const, label: "Как в Telegram" }] : []),
    { key: "light", label: "Утро" },
    { key: "dark", label: "Ночь" },
  ];
  const pick = (k: TgThemeMode) => {
    if (k === value) return;
    tgHaptic("select");
    if (tg) setTgThemeMode(k);
    else if (k !== "auto") switchTheme(k);
  };
  return (
    <div role="radiogroup" aria-label="Оформление" className="flex h-12 items-center gap-1 rounded-2xl border border-line bg-surface p-1">
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          role="radio"
          aria-checked={value === it.key}
          onClick={() => pick(it.key)}
          className={`h-full flex-1 rounded-xl px-2 text-sm font-extrabold ${value === it.key ? "bg-primary text-white" : "text-muted"}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
