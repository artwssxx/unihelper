"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getWebApp, setTgSheet, subscribeTgTheme, tgSupports, tgWantedTheme, useTgSheet, type WebApp } from "@/lib/telegramApp";
import { tgBackFallback, tgBackInApp, tgShowBack } from "@/lib/tgShell";
import { switchTheme } from "@/lib/themeSwitch";

// Связка с Telegram Mini App: режим «кабинет как приложение» (data-tg), кнопка «Назад» Telegram, тема,
// цвета шапки и нижней полосы, отступы безопасной зоны, без закрытия приложения свайпом вниз.
// Работает только если сайт открыт из бота (флаг uh-tg ставит /tg), иначе ничего не делает.

export default function TelegramBridge() {
  const router = useRouter();
  const path = usePathname();
  const sheet = useTgSheet();
  const [wa, setWa] = useState<WebApp | null>(null);

  // Подключаемся, если вкладка помечена как мини-приложение (пометку ставит /tg, поэтому проверяем при каждом переходе).
  useEffect(() => {
    if (wa) return;
    let flag = false;
    try {
      flag = sessionStorage.getItem("uh-tg") === "1";
    } catch {}
    const root = document.documentElement;
    if (!flag || root.dataset.app === "1") return;
    root.dataset.tg = "1";
    const ready = () => {
      const w = getWebApp();
      if (!w) return;
      try {
        w.ready();
        w.expand();
        if (tgSupports(w, "7.7")) w.disableVerticalSwipes?.();
      } catch {}
      setWa(w);
    };
    if (getWebApp()) return ready();
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-web-app.js";
    s.onload = ready;
    document.head.appendChild(s);
  }, [path, wa]);

  // Тема: «Как в Telegram» (по умолчанию) или выбор ученика в «Ещё»; цвета Telegram — по фону текущей темы.
  useEffect(() => {
    if (!wa) return;
    const root = document.documentElement;
    const paint = () => {
      const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (!/^#[0-9a-f]{6}$/i.test(bg)) return;
      try {
        // Цвет шапки кодом цвета — с 6.9 (раньше только ключи темы), фона — с 6.1, нижней полосы — с 7.10.
        if (tgSupports(wa, "6.9")) wa.setHeaderColor?.(bg);
        if (tgSupports(wa, "6.1")) wa.setBackgroundColor?.(bg);
        if (tgSupports(wa, "7.10")) wa.setBottomBarColor?.(bg);
      } catch {}
    };
    const follow = (animate: boolean) => {
      const want = tgWantedTheme(wa);
      if (root.dataset.theme === want) return paint();
      if (animate) switchTheme(want);
      else root.dataset.theme = want;
    };
    const mo = new MutationObserver(paint);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    follow(false);
    const onTg = () => follow(true);
    wa.onEvent?.("themeChanged", onTg);
    const off = subscribeTgTheme(onTg);
    return () => {
      mo.disconnect();
      wa.offEvent?.("themeChanged", onTg);
      off();
    };
  }, [wa]);

  // Безопасная зона: вырез экрана и элементы Telegram — переменные --uh-tg-top / --uh-tg-bottom для панели и шапки.
  useEffect(() => {
    if (!wa) return;
    const root = document.documentElement;
    const apply = () => {
      const a = wa.safeAreaInset ?? {};
      const c = wa.contentSafeAreaInset ?? {};
      root.style.setProperty("--uh-tg-top", `${(a.top ?? 0) + (c.top ?? 0)}px`);
      root.style.setProperty("--uh-tg-bottom", `${(a.bottom ?? 0) + (c.bottom ?? 0)}px`);
    };
    apply();
    wa.onEvent?.("safeAreaChanged", apply);
    wa.onEvent?.("contentSafeAreaChanged", apply);
    return () => {
      wa.offEvent?.("safeAreaChanged", apply);
      wa.offEvent?.("contentSafeAreaChanged", apply);
    };
  }, [wa]);

  // Переход на другую страницу закрывает лист «Учиться».
  useEffect(() => setTgSheet(null), [path]);

  // Кнопка «Назад» Telegram вместо браузерной: закрывает лист, иначе — шаг назад; без истории — раздел выше.
  useEffect(() => {
    const bb = wa?.BackButton;
    if (!bb || !tgSupports(wa, "6.1")) return;
    const back = () => {
      if (sheet) return setTgSheet(null);
      const up = () => router.push(tgBackFallback(location.pathname));
      // Navigation API (Android): видно, куда ведёт шаг назад, — наружу или на вход /tg не уходим.
      const nav = (window as unknown as { navigation?: { canGoBack?: boolean; currentEntry?: { index: number }; entries?: () => { url: string | null }[] } }).navigation;
      if (nav?.currentEntry && nav.entries) {
        const prev = nav.canGoBack ? nav.entries()[nav.currentEntry.index - 1] : null;
        return tgBackInApp(prev?.url, location.origin) ? window.history.back() : up();
      }
      if (window.history.length < 2) return up();
      // Без Navigation API: шаг назад, а если страница не сменилась — раздел выше.
      let moved = false;
      const onPop = () => (moved = true);
      window.addEventListener("popstate", onPop, { once: true });
      window.history.back();
      setTimeout(() => {
        window.removeEventListener("popstate", onPop);
        if (!moved) up();
      }, 350);
    };
    try {
      if (tgShowBack(path, Boolean(sheet))) bb.show();
      else bb.hide();
      bb.onClick(back);
    } catch {}
    return () => {
      try {
        bb.offClick(back);
      } catch {}
    };
  }, [wa, path, router, sheet]);

  return null;
}
