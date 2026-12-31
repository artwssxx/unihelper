"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { hasFlag } from "@/lib/munNations";
import * as I from "@/components/icons";

// Мелкие элементы пульта чеира: панели, кнопки (не ниже 40 px), плашка кода страны, переключатели и счётчики.
// Цвета — только токены --mun-*; состояния — смесь токена с прозрачным (работает в светлой и тёмной схеме).

export const soft = (token: string, pct = 16) => `color-mix(in srgb, var(--mun-${token}) ${pct}%, transparent)`;

export const inputCls =
  "min-h-10 w-full rounded-md border bg-[var(--mun-bg)] px-3 text-[15px] text-[var(--mun-ink)] outline-none placeholder:text-[var(--mun-faint)] focus:border-[var(--mun-gold)] border-[var(--mun-line-2)]";

export function Panel({ title, hint, actions, children, className = "", id }: { title?: ReactNode; hint?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-lg border p-4 ${className}`} style={{ background: "var(--mun-surface)", borderColor: "var(--mun-line-2)" }}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h2 className="font-[family-name:var(--font-mag)] text-lg font-semibold leading-tight">{title}</h2>}
            {hint && <p className="mt-0.5 text-[13px]" style={{ color: "var(--mun-muted)" }}>{hint}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

type Kind = "gold" | "soft" | "ghost" | "danger" | "green" | "red";
const KIND: Record<Kind, React.CSSProperties> = {
  gold: { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" },
  soft: { background: "var(--mun-surface-2)", color: "var(--mun-ink)", borderColor: "var(--mun-line-2)" },
  ghost: { background: "transparent", color: "var(--mun-ink)", borderColor: "var(--mun-line-2)" },
  danger: { background: "transparent", color: "var(--mun-red)", borderColor: soft("red", 45) },
  green: { background: soft("green", 18), color: "var(--mun-ink)", borderColor: soft("green", 55) },
  red: { background: soft("red", 16), color: "var(--mun-ink)", borderColor: soft("red", 50) },
};

export function Btn({ kind = "soft", size = "md", className = "", style, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; size?: "sm" | "md" | "lg" }) {
  const sz = size === "lg" ? "min-h-12 px-5 text-base" : size === "sm" ? "min-h-10 px-3 text-sm" : "min-h-10 px-4 text-[15px]";
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-semibold transition-opacity active:opacity-80 disabled:cursor-not-allowed disabled:opacity-40 ${sz} ${className}`}
      style={{ ...KIND[kind], ...style }}
    >
      {children}
    </button>
  );
}

export function IconBtn({ label, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border disabled:opacity-30 ${className}`}
      style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
    >
      {children}
    </button>
  );
}

/** Плашка с кодом ISO (вместо флага) или первыми буквами своей делегации. */
/** Флаг делегации (SVG из public/flags — набор country-flag-icons, MIT); своя делегация без кода — инициалы в рамке. */
export function IsoBadge({ iso, name, size = "md" }: { iso: string | null; name?: string; size?: "sm" | "md" | "lg" | "xl" }) {
  if (iso && hasFlag(iso)) {
    const sz = size === "xl" ? "h-[0.9em] w-[1.35em]" : size === "lg" ? "h-7 w-[42px]" : size === "sm" ? "h-4 w-6" : "h-5 w-[30px]";
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/flags/${iso.toLowerCase()}.svg`} alt="" aria-hidden loading="lazy" className={`inline-block shrink-0 rounded-[3px] object-cover ${sz}`} style={{ boxShadow: "0 0 0 1px var(--mun-line-2)" }} />
    );
  }
  const text = iso ?? ((name ?? "?").replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?");
  const sz = size === "xl" ? "h-[1.2em] min-w-[1.6em] px-[0.12em] text-[1em]" : size === "lg" ? "h-9 min-w-11 px-1.5 text-sm" : size === "sm" ? "h-6 min-w-8 px-1 text-[11px]" : "h-7 min-w-9 px-1 text-xs";
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded border font-bold tracking-wider ${sz}`}
      style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)", background: "transparent" }}
      translate="no"
    >
      {text}
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange, size = "md", label }: { value: T; options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]; onChange: (v: T) => void; size?: "sm" | "md"; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border p-0.5" style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`rounded-[5px] font-semibold disabled:opacity-30 ${size === "sm" ? "min-h-9 px-2.5 text-[13px]" : "min-h-10 px-3 text-sm"}`}
            style={on ? { background: "var(--mun-gold)", color: "var(--mun-on-gold)" } : { color: "var(--mun-muted)" }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({ value, onChange, label, min = 0, max = 999, tone }: { value: number; onChange: (v: number) => void; label: string; min?: number; max?: number; tone?: "green" | "red" | "amber" }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-sm font-semibold" style={{ color: tone ? `var(--mun-${tone})` : "var(--mun-muted)" }}>{label}</span>
      <IconBtn label={`${label}: меньше`} onClick={() => set(value - 1)} disabled={value <= min}><I.Minus size={16} /></IconBtn>
      <input
        inputMode="numeric"
        aria-label={label}
        value={String(value)}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)}
        className="h-10 w-16 rounded-md border bg-[var(--mun-bg)] text-center text-lg font-bold tabular-nums outline-none focus:border-[var(--mun-gold)]"
        style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-ink)" }}
      />
      <IconBtn label={`${label}: больше`} onClick={() => set(value + 1)} disabled={value >= max}><I.Plus size={16} /></IconBtn>
    </div>
  );
}

export function Tag({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "gold" | "green" | "red" | "amber" | "blue" }) {
  const c = tone === "muted" ? "var(--mun-muted)" : `var(--mun-${tone})`;
  return (
    <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide" style={{ color: tone === "muted" ? c : "var(--mun-ink)", background: tone === "muted" ? soft("muted", 14) : soft(tone, 22), boxShadow: `inset 0 0 0 1px ${tone === "muted" ? "transparent" : soft(tone, 45)}` }}>
      {children}
    </span>
  );
}

/** Подпись поля формы. */
export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs" style={{ color: "var(--mun-faint)" }}>{hint}</span>}
    </label>
  );
}

export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
export const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
