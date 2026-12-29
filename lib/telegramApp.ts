"use client";

import { useSyncExternalStore } from "react";
import { tgTheme, tgVersionAtLeast, type TgThemeMode } from "@/lib/tgShell";

// Telegram Mini App в браузере: доступ к window.Telegram.WebApp (каждый вызов — с проверкой: старые клиенты
// не знают новых методов), режим «кабинет как приложение» (флаг data-tg на <html>) и открытый лист «Учиться».

type Inset = { top?: number; bottom?: number; left?: number; right?: number };
export type WebApp = {
  initData: string;
  version?: string;
  colorScheme?: "light" | "dark";
  safeAreaInset?: Inset;
  contentSafeAreaInset?: Inset;
  ready: () => void;
  expand: () => void;
  isVersionAtLeast?: (v: string) => boolean;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  setBottomBarColor?: (c: string) => void;
  disableVerticalSwipes?: () => void;
  openLink?: (url: string) => void;
  openTelegramLink?: (url: string) => void;
  onEvent?: (e: string, cb: () => void) => void;
  offEvent?: (e: string, cb: () => void) => void;
  BackButton?: { show: () => void; hide: () => void; onClick: (cb: () => void) => void; offClick: (cb: () => void) => void };
  HapticFeedback?: { impactOccurred: (s: "light" | "medium" | "heavy" | "rigid" | "soft") => void; selectionChanged: () => void };
};

/** WebApp Telegram, только если страница действительно открыта в Telegram (есть подписанные данные). */
export function getWebApp(): WebApp | null {
  if (typeof window === "undefined") return null;
  const wa = (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;
  return wa?.initData ? wa : null;
}

/** Поддерживает ли клиент Telegram метод из версии Bot API `v` (без вызова — старые клиенты пишут в консоль). */
export function tgSupports(wa: WebApp, v: string): boolean {
  try {
    return wa.isVersionAtLeast ? wa.isVersionAtLeast(v) : tgVersionAtLeast(wa.version, v);
  } catch {
    return false;
  }
}

/** Вызов метода Telegram без падений: нет метода, старая версия или ошибка — ничего не делаем. */
export function tgCall(v: string, fn: (wa: WebApp) => void) {
  const wa = getWebApp();
  if (!wa || !tgSupports(wa, v)) return;
  try {
    fn(wa);
  } catch {}
}

/** Отклик вибрацией: «impact» — нажатие кнопки, «select» — смена вкладки. */
export function tgHaptic(kind: "impact" | "select" = "impact") {
  tgCall("6.1", (wa) => (kind === "select" ? wa.HapticFeedback?.selectionChanged() : wa.HapticFeedback?.impactOccurred("light")));
}

/** Внешняя ссылка из мини-приложения: t.me — внутри Telegram, остальное — в браузере. Вне Telegram — false. */
export function tgOpenLink(url: string): boolean {
  const wa = getWebApp();
  if (!wa) return false;
  try {
    if (/^https:\/\/t\.me\//i.test(url) && wa.openTelegramLink && tgSupports(wa, "6.1")) wa.openTelegramLink(url);
    else if (wa.openLink) wa.openLink(url);
    else return false;
    return true;
  } catch {
    return false;
  }
}

// ── Режим «кабинет как приложение»: data-tg="1" на <html> (ставит скрипт в <head> или TelegramBridge). ──
function subscribeTg(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tg"] });
  return () => mo.disconnect();
}
const tgSnapshot = () => document.documentElement.dataset.tg === "1";

/** Открыт ли кабинет в Telegram Mini App (на сервере и при первой отрисовке — нет). */
export function useTgMode(): boolean {
  return useSyncExternalStore(subscribeTg, tgSnapshot, () => false);
}

// ── Открытый лист (сейчас один — «Учиться»): его закрывает и кнопка «Назад» Telegram. ──
let sheet: string | null = null;
const sheetSubs = new Set<() => void>();
export function setTgSheet(v: string | null) {
  if (sheet === v) return;
  sheet = v;
  sheetSubs.forEach((f) => f());
}
function subscribeSheet(cb: () => void) {
  sheetSubs.add(cb);
  return () => {
    sheetSubs.delete(cb);
  };
}
export function useTgSheet(): string | null {
  return useSyncExternalStore(subscribeSheet, () => sheet, () => null);
}

// ── Тема в мини-приложении: «Как в Telegram» (по умолчанию), «Утро» или «Ночь» — localStorage uh-tg-theme. ──
const THEME_KEY = "uh-tg-theme";
const themeSubs = new Set<() => void>();
export function getTgThemeMode(): TgThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}
export function setTgThemeMode(mode: TgThemeMode) {
  try {
    if (mode === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
  } catch {}
  themeSubs.forEach((f) => f());
  // Сразу и без анимации: в WebView Telegram переход через View Transitions бывает ненадёжным, а связка
  // (TelegramBridge) не подключается, если Telegram открыл страницу без initData (например, кнопкой клавиатуры).
  applyTgTheme();
}
/** Поставить на странице тему мини-приложения (выбор ученика или схема Telegram) без анимации. */
export function applyTgTheme() {
  if (typeof document === "undefined") return;
  const scheme = (window as unknown as { Telegram?: { WebApp?: { colorScheme?: "light" | "dark" } } }).Telegram?.WebApp?.colorScheme;
  const want = tgTheme(getTgThemeMode(), scheme);
  const root = document.documentElement;
  if (root.dataset.theme !== want) root.dataset.theme = want;
}
function subscribeTheme(cb: () => void) {
  themeSubs.add(cb);
  return () => {
    themeSubs.delete(cb);
  };
}
export function useTgThemeMode(): TgThemeMode {
  return useSyncExternalStore(subscribeTheme, getTgThemeMode, () => "auto");
}
/** Тема, которую сейчас должна показывать страница в мини-приложении. */
export function tgWantedTheme(wa: WebApp | null = getWebApp()): "light" | "dark" {
  return tgTheme(getTgThemeMode(), wa?.colorScheme);
}
export { subscribeTheme as subscribeTgTheme };
