// Рисунок готового аватара (lib/avatars.ts): фигуры SVG, цвета — токены --av-* (globals.css). Без хуков.
import { presetById, type AvColor, type AvShape } from "@/lib/avatars";

const c = (k?: AvColor) => (k ? `var(--av-${k})` : "none");

function Shape({ s }: { s: AvShape }) {
  switch (s.k) {
    case "path":
      return <path d={s.d} style={{ fill: c(s.fill), stroke: s.stroke ? c(s.stroke) : undefined, strokeWidth: s.sw, strokeLinecap: "round", strokeLinejoin: "round", opacity: s.op }} />;
    case "circle":
      return <circle cx={s.cx} cy={s.cy} r={s.r} style={{ fill: c(s.fill), stroke: s.stroke ? c(s.stroke) : undefined, strokeWidth: s.sw, opacity: s.op }} />;
    case "ellipse":
      return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} style={{ fill: c(s.fill), opacity: s.op }} />;
    case "rect":
      return (
        <rect
          x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx}
          transform={s.rot ? `rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})` : undefined}
          style={{ fill: c(s.fill), opacity: s.op }}
        />
      );
  }
}

export default function AvatarArt({ id, size, className }: { id: string; size?: number; className?: string }) {
  const p = presetById(id);
  if (!p) return null;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden>
      <rect width="100" height="100" style={{ fill: c(p.bg) }} />
      {p.layers.map((l, i) => (
        <g key={i} transform={l.tf}>
          {l.shapes.map((s, j) => <Shape key={j} s={s} />)}
        </g>
      ))}
    </svg>
  );
}
