"use client";

import { useEffect, useRef, useState } from "react";
import s from "./winter.module.css";

const COLORS = ["#ee7f4f", "#ffc94d", "#5b7cff", "#f4f6ff", "#ff9a6b", "#8fb0ff"];
const STEP = 58;

/** Гирлянда: провод провисает между креплениями, лампочки мигают по очереди. Рисуется по ширине родителя без растяжения. */
export default function Garland({ className = "", height = 30 }: { className?: string; height?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(ref.current?.getBoundingClientRect().width ?? 0)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = Math.max(1, Math.round(w / STEP));
  const step = w / n;
  const sag = 9;
  let d = "M0 2";
  for (let i = 0; i < n; i++) d += ` Q${(i + 0.5) * step} ${2 + sag * 2} ${(i + 1) * step} 2`;
  const bulbs = [];
  for (let i = 0; i < n; i++) {
    // лампочка висит в нижней точке провиса (у квадратичной кривой середина — на половине глубины)
    const x = (i + 0.5) * step, y = 2 + sag;
    const c = COLORS[i % COLORS.length];
    const delay = `${((i * 0.73) % 2.6).toFixed(2)}s`;
    bulbs.push(
      <g key={i} style={{ ["--d" as string]: delay }} transform={`translate(${x} ${y}) rotate(${i % 2 ? 8 : -8})`}>
        <circle className={s.halo} cx="0" cy="10" r="11" fill={c} />
        <rect className={s.wire} x="-2.8" y="0" width="5.6" height="4.4" rx="1" fill="currentColor" />
        <ellipse className={s.bulb} cx="0" cy="10" rx="4.2" ry="6.4" fill={c} />
        <ellipse cx="-1.3" cy="7.8" rx="1.1" ry="2" fill="#fff" opacity="0.6" />
      </g>,
    );
  }
  return (
    <svg ref={ref} className={`${s.garland} ${className}`} width="100%" height={height} viewBox={`0 0 ${w || 1} ${height}`} aria-hidden="true">
      {w > 0 && (
        <>
          <path className={s.wire} d={d} fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.9" />
          {bulbs}
        </>
      )}
    </svg>
  );
}
