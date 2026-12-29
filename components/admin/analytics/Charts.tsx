"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { fmtCompact, fmtPct, niceTicks } from "@/lib/analyticsReport";

// Графики Метрики — свой SVG без библиотек. Цвета — токены --viz-* (обе темы), сетка — волосяные линии,
// у каждого графика есть подсказка по наведению/фокусу и табличный вид или подписи значений.

/** Слот категориального цвета: 1–3, 0 — нейтральный (серый). */
export type Slot = 0 | 1 | 2 | 3;
const fill = (s: Slot | undefined) => (s ? `var(--viz-${s})` : "var(--viz-prev)");
const onFill = (s: Slot | undefined) => (s ? `var(--viz-on-${s})` : "var(--viz-on-prev)");

/** Ширина контейнера (для чётких подписей — SVG рисуется в настоящих пикселях). */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Пояснение к показателю: «?» по нажатию, наведению и фокусу. */
export function Hint({ text, label = "Пояснение" }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="ml-1 flex h-5 w-5 items-center justify-center rounded-full border border-line-2 text-[11px] font-extrabold text-muted hover:border-primary-mid hover:text-ink"
      >
        ?
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute left-1/2 top-7 z-30 w-[240px] -translate-x-1/2 rounded-xl border border-line bg-surface-solid p-3 text-left text-xs font-medium normal-case leading-relaxed tracking-normal text-body shadow-xl">
          {text}
        </span>
      )}
    </span>
  );
}

export type TrendPoint = { label: string; prevLabel: string; value: number; prev: number };

/**
 * Линия с заливкой за период и тонкая серая линия прошлого периода. Перекрестие ищет ближайшую точку по X,
 * подсказка показывает обе серии. Стрелки клавиатуры двигают перекрестие.
 */
export function TrendChart({ points, name, format = fmtCompact, showPrev = true, height = 220 }: {
  points: TrendPoint[]; name: string; format?: (n: number) => string; showPrev?: boolean; height?: number;
}) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 44, padR = 12, padT = 12, axisH = 28;
  const plotW = Math.max(10, width - padL - padR);
  const n = points.length;
  const max = Math.max(1, ...points.map((p) => p.value), ...(showPrev ? points.map((p) => p.prev) : []));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const x = (i: number) => padL + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => padT + height - (v / top) * height;
  const line = (key: "value" | "prev") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
  const area = n > 1 ? `${line("value")}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : "";
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 64))));

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = n <= 1 ? 0 : Math.round(((px - padL) / plotW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setHover((h) => Math.max(0, Math.min(n - 1, (h ?? (e.key === "ArrowRight" ? -1 : n)) + (e.key === "ArrowRight" ? 1 : -1))));
    } else if (e.key === "Escape") setHover(null);
  };
  const h = hover != null ? points[hover] : null;
  const total = points.reduce((s, p) => s + p.value, 0);

  return (
    <div ref={box} className="relative w-full">
      {width > 0 && (
        <svg
          width={width}
          height={padT + height + axisH}
          role="img"
          aria-label={`${name}: всего ${format(total)} за период. Стрелки влево и вправо — значения по точкам.`}
          tabIndex={0}
          onPointerMove={pick}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover((v) => v ?? n - 1)}
          onBlur={() => setHover(null)}
          onKeyDown={onKey}
          className="block touch-pan-y outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-primary"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + plotW} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-[var(--soft)] text-[11px] tabular-nums">{fmtCompact(t)}</text>
            </g>
          ))}
          {points.map((p, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <text key={p.label + i} x={x(i)} y={padT + height + 18} textAnchor={i === 0 && n > 1 ? "start" : i === n - 1 && n > 1 ? "end" : "middle"} className="fill-[var(--soft)] text-[11px]">
                {i !== n - 1 && n - 1 - i < labelEvery ? "" : p.label}
              </text>
            ) : null,
          )}
          {showPrev && n > 1 && <path d={line("prev")} fill="none" stroke="var(--viz-prev)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />}
          {area && <path d={area} fill="var(--viz-1)" opacity={0.1} />}
          {n > 1 && <path d={line("value")} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {n === 1 && <circle cx={x(0)} cy={y(points[0].value)} r={5} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth={2} />}
          {hover != null && h && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + height} stroke="var(--line-2)" strokeWidth={1} />
              {showPrev && <circle cx={x(hover)} cy={y(h.prev)} r={4} fill="var(--viz-prev)" stroke="var(--surface)" strokeWidth={2} />}
              <circle cx={x(hover)} cy={y(h.value)} r={4.5} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {hover != null && h && width > 0 && (
        <div
          className="pointer-events-none absolute top-1 z-20 min-w-[170px] rounded-xl border border-line bg-surface-solid px-3 py-2 text-xs shadow-xl"
          style={{ left: Math.min(Math.max(0, x(hover) - 85), width - 180) }}
        >
          <div className="font-bold text-muted">{h.label}</div>
          <Row color="var(--viz-1)" value={format(h.value)} label={name} />
          {showPrev && <Row color="var(--viz-prev)" value={format(h.prev)} label={`прошлый период · ${h.prevLabel}`} thin />}
        </div>
      )}
    </div>
  );
}

function Row({ color, value, label, thin }: { color: string; value: string; label: string; thin?: boolean }) {
  return (
    <div className="mt-1 flex items-center gap-2">
      <span className="h-0 w-3.5 flex-none rounded-full" style={{ borderTop: `${thin ? 1.5 : 2}px solid ${color}` }} aria-hidden />
      <b className="text-sm text-ink">{value}</b>
      <span className="text-muted">{label}</span>
    </div>
  );
}

/** Ключ линии для легенды. */
export function LineKey({ color, label, thin }: { color: string; label: string; thin?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
      <span className="h-0 w-4 rounded-full" style={{ borderTop: `${thin ? 1.5 : 2}px solid ${color}` }} aria-hidden />
      {label}
    </span>
  );
}

export type BarRow = { key: string; label: ReactNode; value: number; valueText: string; sub?: ReactNode; title?: string };

/** Список с полосками: подпись, значение у конца, тонкая полоса от общего нуля. */
export function BarList({ rows, empty = "Пока нет данных", labelNoTranslate = false }: { rows: BarRow[]; empty?: string; labelNoTranslate?: boolean }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} title={r.title}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold text-ink" translate={labelNoTranslate ? "no" : undefined}>{r.label}</span>
            <span className="flex-none font-extrabold tabular-nums text-ink">{r.valueText}</span>
          </div>
          <div className="mt-1.5 h-2 w-full">
            <div className="h-2 rounded-r-[4px]" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: "var(--viz-1)" }} />
          </div>
          {r.sub && <div className="mt-1 text-xs text-muted">{r.sub}</div>}
        </li>
      ))}
    </ul>
  );
}

export type Part = { key: string; label: string; n: number };

/** Целое по частям: высокая полоса (28 px) с долями внутри и легенда. Цвет закреплён за значением (порядок постоянный). */
export function SegmentBar({ parts, slots, title }: { parts: Part[]; slots: Record<string, Slot>; title: string }) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  const [focus, setFocus] = useState<string | null>(null);
  if (!total) return <p className="py-3 text-sm text-muted">Пока нет данных</p>;
  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={`${title}: ${parts.map((p) => `${p.label} ${fmtPct(p.n / total)}`).join(", ")}`}>
        {parts.map((p) => {
          const share = p.n / total;
          return (
            <div
              key={p.key}
              tabIndex={0}
              onMouseEnter={() => setFocus(p.key)}
              onMouseLeave={() => setFocus(null)}
              onFocus={() => setFocus(p.key)}
              onBlur={() => setFocus(null)}
              title={`${p.label}: ${p.n} (${fmtPct(share)})`}
              className="flex min-w-[3px] items-center overflow-hidden rounded-[4px] px-2 text-[12px] font-extrabold outline-none transition-[filter] focus-visible:ring-2 focus-visible:ring-primary"
              style={{ width: `${share * 100}%`, background: fill(slots[p.key]), color: onFill(slots[p.key]), filter: focus && focus !== p.key ? "saturate(.55) opacity(.7)" : undefined }}
            >
              {share >= 0.12 ? fmtPct(share, 0) : ""}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.key} className={`flex items-center gap-2 ${focus === p.key ? "text-ink" : "text-body"}`}>
            <span className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: fill(slots[p.key]) }} aria-hidden />
            <span className="font-semibold">{p.label}</span>
            <span className="tabular-nums text-muted">{p.n.toLocaleString("ru-RU")} · {fmtPct(p.n / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Столбики по дням (ошибки приложения): значение — в подсказке и подписи над самым высоким. */
export function Columns({ points, name }: { points: { label: string; value: number }[]; name: string }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 110, axisH = 22, padL = 32;
  const n = points.length;
  const max = Math.max(1, ...points.map((p) => p.value));
  const ticks = niceTicks(max, 2);
  const top = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(10, width - padL);
  const slot = plotW / Math.max(1, n);
  const bw = Math.max(2, Math.min(24, slot - 2));
  const y = (v: number) => 8 + height - (v / top) * height;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 64))));
  const h = hover != null ? points[hover] : null;
  return (
    <div ref={box} className="relative w-full">
      {width > 0 && (
        <svg width={width} height={8 + height + axisH} role="img" aria-label={`${name} по дням: всего ${points.reduce((s, p) => s + p.value, 0)}`} onPointerLeave={() => setHover(null)} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" />
              <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-[var(--soft)] text-[11px] tabular-nums">{t}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = padL + slot * i + slot / 2;
            const hgt = (p.value / top) * height;
            return (
              <g key={i} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={p.value ? 0 : -1} className="outline-none">
                <rect x={padL + slot * i} y={8} width={slot} height={height} fill="transparent" />
                {p.value > 0 && <path d={roundTop(cx - bw / 2, y(p.value), bw, hgt)} fill="var(--viz-2)" opacity={hover == null || hover === i ? 1 : 0.55} />}
                {(i % labelEvery === 0) && <text x={cx} y={8 + height + 16} textAnchor="middle" className="fill-[var(--soft)] text-[11px]">{p.label}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {h && hover != null && (
        <div className="pointer-events-none absolute top-0 z-20 rounded-xl border border-line bg-surface-solid px-3 py-2 text-xs shadow-xl" style={{ left: Math.min(Math.max(0, padL + slot * hover - 40), Math.max(0, width - 130)) }}>
          <div className="font-bold text-muted">{h.label}</div>
          <div className="mt-0.5"><b className="text-sm text-ink">{h.value}</b> <span className="text-muted">{name.toLowerCase()}</span></div>
        </div>
      )}
    </div>
  );
}

/** Столбик со скруглённым верхом (4 px) и прямым основанием. */
function roundTop(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
