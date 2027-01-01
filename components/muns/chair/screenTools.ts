"use client";

import { useCallback, useEffect, useState } from "react";

// Инструменты экрана зала: не давать ноутбуку у проектора уснуть (Screen Wake Lock), полноэкранный режим
// и открытие экрана проектора на втором мониторе (Window Management API: window.getScreenDetails() —
// Chrome и Edge; в остальных браузерах — обычное окно, которое перетаскивают на проектор).

/** Экран не гаснет, пока страница открыта и видна (при возвращении на вкладку — запрос снова). */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const get = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (alive) lock = l;
        else void l.release().catch(() => {});
      } catch {}
    };
    void get();
    const onVis = () => void get();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}

export function useFullscreen(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  return [on, toggle];
}

interface ScreenInfo {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary?: boolean;
  label?: string;
}
interface ScreenDetails {
  screens: ScreenInfo[];
  currentScreen: ScreenInfo;
}
type WithScreens = Window & { getScreenDetails?: () => Promise<ScreenDetails> };

export type OpenResult =
  /** Окно открыто на другом мониторе. */
  | { kind: "external"; label: string | null }
  /** Второго монитора не видно или браузер не умеет — обычное окно. */
  | { kind: "window"; reason: "unsupported" | "single" | "denied" }
  /** Браузер заблокировал всплывающее окно. */
  | { kind: "blocked" };

export const canUseScreens = () => typeof window !== "undefined" && typeof (window as WithScreens).getScreenDetails === "function";

async function windowPermission(): Promise<PermissionState | null> {
  try {
    const p = await navigator.permissions.query({ name: "window-management" as PermissionName });
    return p.state;
  } catch {
    return null;
  }
}

/** Ответ на запрос доступа к экранам ждём не дольше 20 секунд (окно уже открыто). */
const withTimeout = <T,>(p: Promise<T>, ms = 20_000) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

const otherScreen = (d: ScreenDetails) => d.screens.find((x) => x !== d.currentScreen && !x.isPrimary) ?? d.screens.find((x) => x !== d.currentScreen) ?? null;
const placement = (x: ScreenInfo) => `left=${x.availLeft},top=${x.availTop},width=${x.availWidth},height=${x.availHeight}`;

/**
 * Открыть экран проектора. Разрешение на экраны уже есть — сразу на втором мониторе во весь экран
 * (fullscreen-окно Chrome). Разрешения ещё нет — окно открывается сразу (чтобы браузер не счёл его
 * навязанным), а после ответа на запрос переезжает на второй монитор.
 */
export async function openDisplay(url: string): Promise<OpenResult> {
  const w = window as WithScreens;
  const name = "uh-chair-display";
  if (!w.getScreenDetails) {
    const win = window.open(url, name, "popup,width=1280,height=720");
    return win ? { kind: "window", reason: "unsupported" } : { kind: "blocked" };
  }
  const state = await windowPermission();
  if (state === "granted") {
    try {
      const d = await w.getScreenDetails();
      const other = otherScreen(d);
      if (other) {
        const win = window.open(url, name, `popup,fullscreen,${placement(other)}`);
        return win ? { kind: "external", label: other.label || null } : { kind: "blocked" };
      }
    } catch {}
    const win = window.open(url, name, "popup,width=1280,height=720");
    return win ? { kind: "window", reason: "single" } : { kind: "blocked" };
  }
  const win = window.open(url, name, "popup,width=1280,height=720");
  if (!win) return { kind: "blocked" };
  if (state === "denied") return { kind: "window", reason: "denied" };
  try {
    const d = await withTimeout(w.getScreenDetails());
    const other = otherScreen(d);
    if (!other) return { kind: "window", reason: "single" };
    win.moveTo(other.availLeft, other.availTop);
    win.resizeTo(other.availWidth, other.availHeight);
    return { kind: "external", label: other.label || null };
  } catch {
    return { kind: "window", reason: "denied" };
  }
}
