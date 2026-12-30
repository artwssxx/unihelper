"use client";

import { useSyncExternalStore } from "react";

// Сайт внутри приложения UniHelper на iPhone: флаг data-app-os="ios" на <html> (ставит скрипт в <head> по ?uh_os=ios
// и sessionStorage uh-app-os, или само приложение перед загрузкой страницы). По правилам App Store (3.1.1) внутри
// iOS-приложения нельзя продавать цифровое (Pro) мимо покупок Apple и вести на внешнюю оплату — поэтому оплата картой
// и цены там скрыты (класс pay-only и useIosApp), остаётся Pro за UniCoins.
const read = () => typeof document !== "undefined" && document.documentElement.dataset.appOs === "ios";
const noop = () => () => {};

export function useIosApp(): boolean {
  return useSyncExternalStore(noop, read, () => false);
}
