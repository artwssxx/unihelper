"use client";

import { useEffect, useRef } from "react";
import s from "./winter.module.css";

/** Снегопад на canvas: три слоя глубины (дальние мелкие и медленные, ближние крупные — настоящие снежинки-кристаллы),
 *  порывы ветра. Без снега при reduced-motion, пауза на скрытой вкладке. */
export default function Snow({ density = 1 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // спрайт снежинки-кристалла (6 лучей с веточками), отдельно для тёмной и светлой темы
    const crystal = (light: boolean) => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d")!;
      g.translate(32, 32); g.lineCap = "round";
      const arms = (w: number, col: string) => {
        g.strokeStyle = col; g.lineWidth = w;
        for (let i = 0; i < 6; i++) {
          g.save(); g.rotate((i * Math.PI) / 3);
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26);
          for (const [y, l] of [[-10, 7], [-17, 6], [-23, 4]]) { g.moveTo(0, y); g.lineTo(-l, y - l); g.moveTo(0, y); g.lineTo(l, y - l); }
          g.stroke(); g.restore();
        }
      };
      if (light) arms(6, "rgba(110,135,205,0.55)");
      arms(3.2, "#ffffff");
      g.fillStyle = "#fff"; g.beginPath(); g.arc(0, 0, 3.5, 0, 6.283); g.fill();
      return c;
    };
    const sprites = { dark: crystal(false), light: crystal(true) };
    type F = { x: number; y: number; r: number; v: number; a: number; p: number; o: number; z: number; rot: number; vr: number };
    let w = 0, h = 0, raf = 0, last = 0, flakes: F[] = [];
    const make = (y?: number): F => {
      const q = Math.random();
      const z = q < 0.58 ? 0 : q < 0.94 ? 1 : 2;
      const r = z === 0 ? 0.6 + Math.random() * 0.7 : z === 1 ? 1.2 + Math.random() * 1.1 : 4 + Math.random() * 4;
      const v = z === 0 ? 10 + Math.random() * 8 : z === 1 ? 20 + Math.random() * 14 : 34 + Math.random() * 22;
      const o = z === 0 ? 0.35 + Math.random() * 0.25 : z === 1 ? 0.6 + Math.random() * 0.3 : 0.75 + Math.random() * 0.2;
      return { x: Math.random() * w, y: y ?? Math.random() * h, r, v, a: 6 + Math.random() * (z === 2 ? 30 : 16), p: Math.random() * 6.28, o, z, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.2 };
    };
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(190, (w * h) / 8500) * density);
      flakes = Array.from({ length: n }, () => make());
    };
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      ctx.clearRect(0, 0, w, h);
      const light = document.documentElement.dataset.theme !== "dark";
      const sprite = light ? sprites.light : sprites.dark;
      const wind = 6 + 14 * Math.sin(t / 5200) + 6 * Math.sin(t / 1700);
      for (const f of flakes) {
        f.y += f.v * dt; f.p += dt * (0.5 + f.z * 0.25); f.x += wind * (0.4 + f.z * 0.4) * dt; f.rot += f.vr * dt;
        if (f.y > h + 12) Object.assign(f, make(-12));
        const x = (((f.x + Math.sin(f.p) * f.a) % w) + w) % w;
        ctx.globalAlpha = f.o;
        if (f.z === 2) {
          const sz = f.r * 2.6;
          ctx.save(); ctx.translate(x, f.y); ctx.rotate(f.rot); ctx.drawImage(sprite, -sz / 2, -sz / 2, sz, sz); ctx.restore();
          continue;
        }
        if (light) {
          ctx.globalAlpha = f.o * 0.55; ctx.fillStyle = "#8ea4dc";
          ctx.beginPath(); ctx.arc(x + 0.3, f.y + 0.7, f.r + 0.8, 0, 6.283); ctx.fill();
          ctx.globalAlpha = f.o;
        }
        ctx.fillStyle = "#ffffff";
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
