"use client";

import { useEffect, useRef } from "react";
import s from "./winter.module.css";

/** Снегопад на canvas поверх страницы. Без снега при reduced-motion, пауза на скрытой вкладке, плотность зависит от размера экрана. */
export default function Snow({ density = 1 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    type F = { x: number; y: number; r: number; v: number; a: number; p: number; o: number };
    let w = 0, h = 0, raf = 0, last = 0, flakes: F[] = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const make = (y?: number): F => {
      const r = Math.random() ** 2.4 * 2.6 + 0.8;
      return { x: Math.random() * w, y: y ?? Math.random() * h, r, v: 16 + r * 14 + Math.random() * 10, a: 6 + Math.random() * 18, p: Math.random() * 6.28, o: 0.5 + Math.random() * 0.45 };
    };
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(150, (w * h) / 10000) * density);
      flakes = Array.from({ length: n }, () => make());
    };
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      ctx.clearRect(0, 0, w, h);
      const light = document.documentElement.dataset.theme !== "dark";
      for (const f of flakes) {
        f.y += f.v * dt; f.p += dt * 0.7; f.x += 5 * dt;
        if (f.y > h + 6) Object.assign(f, make(-6));
        const x = (((f.x + Math.sin(f.p) * f.a) % w) + w) % w;
        // На светлом фоне белая снежинка не видна — подкладываем голубую тень
        if (light) {
          ctx.globalAlpha = f.o * 0.55; ctx.fillStyle = "#8ea4dc";
          ctx.beginPath(); ctx.arc(x + 0.3, f.y + 0.7, f.r + 0.8, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = f.o; ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.283); ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    const start = () => { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(tick); };
    const onVis = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [density]);
  return <canvas ref={ref} className={s.snow} aria-hidden="true" />;
}
