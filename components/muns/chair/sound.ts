"use client";

import { useEffect, useRef } from "react";
import { clockRaw, clockRunning, type Clock } from "@/lib/munChair";

// Сигнал конца времени: два коротких гудка через Web Audio (без файлов). Браузер разрешает звук только после
// нажатия на странице — unlockSound() вызывается из кнопок «Старт».

let ctx: AudioContext | null = null;

export function unlockSound() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {}
}

export function beep(times = 2) {
  try {
    unlockSound();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < times; i++) {
      const t = t0 + i * 0.32;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.25);
    }
  } catch {}
}

/** Гудок, когда идущий таймер дошёл до нуля (один раз на отрезок). */
export function useEndSignal(clock: Clock | null, now: number, enabled: boolean) {
  const prev = useRef<{ key: number; left: number } | null>(null);
  useEffect(() => {
    if (!clock) {
      prev.current = null;
      return;
    }
    const left = clockRaw(clock, now);
    const p = prev.current;
    if (enabled && p && p.key === clock.durationMs && p.left > 0 && left <= 0 && clockRunning(clock)) beep();
    prev.current = { key: clock.durationMs, left };
  }, [clock, now, enabled]);
}
