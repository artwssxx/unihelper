"use client";

import { useEffect, useRef } from "react";
import { clockRaw, clockRunning, type Clock } from "@/lib/munChair";

// Сигналы таймера через Web Audio (без файлов): за 10 секунд до конца — один короткий тихий гудок, в конце — два.
// Браузер разрешает звук только после нажатия на странице — unlockSound() вызывается из кнопок «Старт».

let ctx: AudioContext | null = null;

export function unlockSound() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {}
}

export function beep(times = 2, freq = 880, volume = 0.35) {
  try {
    unlockSound();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < times; i++) {
      const t = t0 + i * 0.32;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.25);
    }
  } catch {}
}

/** Предупреждение за 10 секунд (если отрезок длиннее 15 с) и гудок на нуле — один раз на отрезок. */
export const WARN_MS = 10_000;

export function useEndSignal(clock: Clock | null, now: number, enabled: boolean) {
  const prev = useRef<{ key: number; left: number } | null>(null);
  useEffect(() => {
    if (!clock) {
      prev.current = null;
      return;
    }
    const left = clockRaw(clock, now);
    const p = prev.current;
    if (enabled && p && p.key === clock.durationMs && clockRunning(clock)) {
      if (clock.durationMs > 15_000 && p.left > WARN_MS && left <= WARN_MS && left > 0) beep(1, 660, 0.22);
      if (p.left > 0 && left <= 0) beep();
    }
    prev.current = { key: clock.durationMs, left };
  }, [clock, now, enabled]);
}
