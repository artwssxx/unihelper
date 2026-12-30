"use client";

import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { finishTelegramLogin } from "@/components/auth/LoginCard";
import * as I from "@/components/icons";
import { safePath } from "@/lib/telegram/client";
import { eventIdFromStart, eventJoinPath } from "@/lib/eventLinks";
import { friendCodeFromStart, friendsPath } from "@/lib/friends";
import { getTgThemeMode } from "@/lib/telegramApp";
import { tgTheme } from "@/lib/tgShell";

// Точка входа Telegram Mini App: бот открывает /tg?to=<раздел>, вход — по подписанному initData.
type TgWebApp = {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  ready: () => void;
  expand: () => void;
  colorScheme?: "light" | "dark";
};

// start_param в Telegram — только [A-Za-z0-9_-]; разделы кодируем короткими именами.
const START: Record<string, string> = { programs: "/programs", mocks: "/mocks", roadmap: "/roadmap", community: "/community", chats: "/community/chats", quiz: "/quiz", courses: "/lessons", friends: "/community/friends" };
const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
// Скрипт Telegram не загрузился за это время (нет сети, блокировка) — показываем выход, а не вечное «Открываем…».
const LOAD_TIMEOUT_MS = 8000;

type State = "loading" | "outside" | "unavailable" | "failed";

const MSG: Record<State, string> = {
  loading: "Открываем UniHelper…",
  outside: BOT ? "Эта страница открывается из Telegram-бота UniHelper. Открой бота или продолжи на сайте." : "Эта страница открывается из Telegram-бота UniHelper. Можно продолжить на сайте.",
  unavailable: BOT ? "Не получилось загрузить Telegram. Проверь интернет и открой бота заново — или продолжи на сайте." : "Не получилось загрузить Telegram. Проверь интернет — или продолжи на сайте.",
  failed: "Не удалось войти. Закрой приложение и открой его из бота ещё раз — или продолжи на сайте.",
};

export default function TelegramMiniApp() {
  const router = useRouter();
  const [state, setState] = useState<State>("loading");
  const loaded = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => {
      if (!loaded.current) setState("unavailable");
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, []);

  async function onLoad() {
    loaded.current = true;
    const wa = (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp;
    if (!wa?.initData) {
      setState("outside");
      return;
    }
    try {
      sessionStorage.setItem("uh-tg", "1");
    } catch {}
    wa.ready();
    wa.expand();
    // Режим кабинета «как приложение» (components/tg) и тема: «Как в Telegram» или выбор ученика в «Ещё».
    if (document.documentElement.dataset.app !== "1") document.documentElement.dataset.tg = "1";
    document.documentElement.dataset.theme = tgTheme(getTgThemeMode(), wa.colorScheme);
    // startapp=ev_<id> (прямая ссылка на мини-приложение) — сразу запись на этот ивент; fr_<код> — «добавить в друзья».
    const sp = wa.initDataUnsafe?.start_param ?? "";
    const ev = eventIdFromStart(sp);
    const fr = friendCodeFromStart(sp);
    const to = safePath(new URLSearchParams(location.search).get("to") ?? (ev ? eventJoinPath(ev) : fr ? friendsPath(fr) : START[sp]) ?? "/dashboard");
    const ok = await finishTelegramLogin({ mode: "webapp", initData: wa.initData });
    if (ok) router.replace(to);
    else setState("failed");
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onLoad={onLoad}
        onError={() => {
          loaded.current = true;
          setState("unavailable");
        }}
      />
      <div className="card w-full max-w-sm space-y-4 text-center" role="status">
        <I.Logo size={40} className="mx-auto block" />
        <p className="font-semibold">{MSG[state]}</p>
        {state !== "loading" && (
          <div className="flex flex-col gap-2">
            {BOT && (
              <a href={`https://t.me/${BOT}`} className="btn-primary w-full">
                <I.Send size={16} />
                Открыть бота
              </a>
            )}
            <Link href="/" className={`${BOT ? "btn-secondary" : "btn-primary"} w-full`}>Открыть сайт</Link>
          </div>
        )}
      </div>
    </div>
  );
}
