// Знак uniMUNs — логотип UniHelper (лис в шапочке, профиль) в эмблеме ассамблеи: глобус в азимутальной проекции
// и две оливковые ветви снизу, как на эмблеме ООН. tone="color" — лис в фирменных цветах на синем глобусе;
// tone="seal" — одноцветная печать (currentColor), для штампов и мелких мест. Без хуков — годится и на сервере.

import type { CSSProperties, ReactNode } from "react";
import { LOGO_H, LOGO_LAYERS, LOGO_W } from "@/components/brand/logoPaths";

const C = 500; // центр эмблемы (viewBox 0 0 1000 1000)

/** Точка и направление на кубической кривой. */
function bez(p: [number, number][], t: number) {
  const u = 1 - t;
  const x = u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0];
  const y = u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1];
  const dx = 3 * u * u * (p[1][0] - p[0][0]) + 6 * u * t * (p[2][0] - p[1][0]) + 3 * t * t * (p[3][0] - p[2][0]);
  const dy = 3 * u * u * (p[1][1] - p[0][1]) + 6 * u * t * (p[2][1] - p[1][1]) + 3 * t * t * (p[3][1] - p[2][1]);
  return { x, y, a: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** Оливковая ветвь: от низа эмблемы вверх по краю глобуса, листья парами (верх открыт). */
const STEM: [number, number][] = [[560, 968], [300, 960], [70, 780], [92, 430]];
function Branch({ side, fill }: { side: -1 | 1; fill: string }) {
  const mx = (x: number) => (side === -1 ? x : 1000 - x);
  const leaves: ReactNode[] = [];
  for (let i = 0; i < 9; i++) {
    const t = 0.12 + i * 0.1;
    const { x, y, a } = bez(STEM, t);
    for (const s of [-1, 1] as const) {
      const ang = a + s * 40;
      const r = (ang * Math.PI) / 180;
      const cx = Math.round((x + Math.cos(r) * 30) * 10) / 10;
      const cy = Math.round((y + Math.sin(r) * 30) * 10) / 10;
      const rot = Math.round((side === -1 ? ang : 180 - ang) * 10) / 10;
      leaves.push(<ellipse key={`${i}${s}`} cx={mx(cx)} cy={cy} rx="34" ry="12" transform={`rotate(${rot} ${mx(cx)} ${cy})`} style={{ fill }} />);
    }
  }
  const t1 = bez(STEM, 1);
  const tip = { x: Math.round(t1.x), y: Math.round(t1.y) };
  const d = `M${mx(STEM[0][0])},${STEM[0][1]} C${mx(STEM[1][0])},${STEM[1][1]} ${mx(STEM[2][0])},${STEM[2][1]} ${mx(STEM[3][0])},${STEM[3][1]}`;
  return (
    <g>
      <path d={d} style={{ fill: "none", stroke: fill, strokeWidth: 9, strokeLinecap: "round" }} />
      {leaves}
      <ellipse cx={mx(tip.x + 4)} cy={tip.y - 26} rx="32" ry="12" transform={`rotate(${side === -1 ? -80 : 260} ${mx(tip.x + 4)} ${tip.y - 26})`} style={{ fill }} />
    </g>
  );
}

/** Глобус: круги широт и меридианы из полюса (азимутальная проекция, как на эмблеме ООН). */
function Globe({ stroke }: { stroke: string }) {
  const R = 330;
  return (
    <g style={{ fill: "none", stroke, strokeWidth: 6, strokeOpacity: 0.42 }}>
      {[R, R * 0.75, R * 0.5, R * 0.25].map((r) => <circle key={r} cx={C} cy={C - 20} r={r} />)}
      {Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).map((a) => (
        <line key={a} x1={C} y1={C - 20} x2={C + Math.cos(a) * R} y2={C - 20 + Math.sin(a) * R} />
      ))}
    </g>
  );
}

export default function MunMark({ size = 40, tone = "color", className = "", label }: { size?: number; tone?: "color" | "seal"; className?: string; label?: string }) {
  const seal = tone === "seal";
  const line = seal ? "currentColor" : "var(--mun-globe)";
  const olive = seal ? "currentColor" : "var(--mun-olive)";
  // Лис внутри глобуса: высота ~0.58 эмблемы, чуть левее центра (морда смотрит влево вниз).
  const h = 640;
  const w = (LOGO_W * h) / LOGO_H;
  const sealVars = seal ? ({ "--lg-fox": "currentColor", "--lg-fur": "transparent", "--lg-cap": "currentColor", "--lg-cap-shade": "currentColor", "--lg-cap-edge": "transparent", "--lg-nose": "currentColor" } as CSSProperties) : undefined;
  return (
    <svg viewBox="0 0 1000 1000" width={size} height={size} className={`flex-none ${className}`} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {!seal && <circle cx={C} cy={C - 20} r={330} style={{ fill: "var(--mun-globe-fill)" }} />}
      <Globe stroke={line} />
      <Branch side={-1} fill={olive} />
      <Branch side={1} fill={olive} />
      <g transform={`translate(${C - w / 2 + 14} ${C - 20 - h / 2 + 6}) scale(${h / LOGO_H})`} style={sealVars}>
        {LOGO_LAYERS.map((l, i) => (
          <path key={i} d={l.d} fillRule="evenodd" style={{ fill: `var(--lg-${l.token}, ${l.hex})` }} />
        ))}
      </g>
    </svg>
  );
}
