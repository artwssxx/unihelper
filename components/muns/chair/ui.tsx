"use client";

import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import * as I from "@/components/icons";
import { initials, type Delegation } from "@/lib/munChair";
import { hasFlag } from "@/lib/munNations";
import css from "./chair.module.css";

// Мелкие элементы пульта чеира: панели, кнопки (не ниже 44 px на касание), флаги, переключатели, счётчики, окно,
// сетка делегаций с поиском. Цвета — только токены --mun-*; состояния — смесь токена с прозрачным (работает в
// светлой и тёмной схеме).

export const soft = (token: string, pct = 16) => `color-mix(in srgb, var(--mun-${token}) ${pct}%, transparent)`;

export const inputCls =
  "min-h-11 w-full rounded-md border bg-[var(--mun-bg)] px-3 text-[15px] text-[var(--mun-ink)] outline-none placeholder:text-[var(--mun-faint)] focus:border-[var(--mun-gold)] border-[var(--mun-line-2)]";

export function Panel({ title, hint, actions, children, className = "", id }: { title?: ReactNode; hint?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-lg border p-4 ${className}`} style={{ background: "var(--mun-surface)", borderColor: "var(--mun-line-2)" }}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h2 className="text-lg font-extrabold leading-tight tracking-tight">{title}</h2>}
            {hint && <p className="mt-0.5 text-[13px]" style={{ color: "var(--mun-muted)" }}>{hint}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

type Kind = "gold" | "soft" | "ghost" | "danger" | "green" | "red" | "amber";
const KIND: Record<Kind, CSSProperties> = {
  gold: { background: "var(--mun-gold)", color: "var(--mun-on-gold)", borderColor: "var(--mun-gold)" },
  soft: { background: "var(--mun-surface-2)", color: "var(--mun-ink)", borderColor: "var(--mun-line-2)" },
  ghost: { background: "transparent", color: "var(--mun-ink)", borderColor: "var(--mun-line-2)" },
  danger: { background: "transparent", color: "var(--mun-red)", borderColor: soft("red", 45) },
  green: { background: soft("green", 18), color: "var(--mun-ink)", borderColor: soft("green", 55) },
  red: { background: soft("red", 16), color: "var(--mun-ink)", borderColor: soft("red", 50) },
  amber: { background: soft("amber", 16), color: "var(--mun-ink)", borderColor: soft("amber", 50) },
};

export function Btn({ kind = "soft", size = "md", className = "", style, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; size?: "sm" | "md" | "lg" }) {
  const sz = size === "lg" ? "min-h-12 px-5 text-base" : size === "sm" ? "min-h-11 px-3 text-sm" : "min-h-11 px-4 text-[15px]";
  return (
    <button
      type="button"
      {...rest}
      className={`${css.btn} inline-flex items-center justify-center gap-1.5 rounded-md border font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${sz} ${className}`}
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
      className={`${css.btn} inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border disabled:opacity-30 ${className}`}
      style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-muted)" }}
    >
      {children}
    </button>
  );
}

/** Флаг Сахарской Арабской Демократической Республики (член Африканского союза; в наборе флагов ООН его нет). */
function SahrawiFlag() {
  return (
    <svg viewBox="0 0 600 400" aria-hidden className="h-full w-full">
      <rect width="600" height="133.4" fill="#000" />
      <rect y="133.3" width="600" height="133.4" fill="#fff" />
      <rect y="266.6" width="600" height="133.4" fill="#007a3d" />
      <path d="M0 0L200 200L0 400z" fill="#c4111b" />
      <circle cx="300" cy="200" r="50" fill="#c4111b" />
      <circle cx="315" cy="200" r="42" fill="#fff" />
      <path d="M318 200l30-10-18 26v-32l18 26z" fill="#c4111b" />
    </svg>
  );
}

const FLAG_H = { xs: 14, sm: 18, md: 22, lg: 32, xl: 48, xxl: 72 } as const;
export type FlagSize = keyof typeof FLAG_H;

/**
 * Флаг делегации 3:2 (SVG из public/flags — набор country-flag-icons, MIT). Своя делегация без кода —
 * плашка с инициалами того же размера. h — своя высота (на проекторе — в vh).
 */
export function Flag({ iso, name, size = "md", h, className = "" }: { iso: string | null; name?: string; size?: FlagSize; h?: string; className?: string }) {
  const height = h ?? `${FLAG_H[size]}px`;
  const box: CSSProperties = { height, width: `calc(${height} * 1.5)` };
  if (iso === "EH") {
    return <span className={`${css.flag} ${className}`} style={box}><SahrawiFlag /></span>;
  }
  if (iso && hasFlag(iso)) {
    return (
      <span className={`${css.flag} ${className}`} style={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/flags/${iso.toLowerCase()}.svg`} alt="" aria-hidden loading="lazy" decoding="async" draggable={false} />
      </span>
    );
  }
  return (
    <span aria-hidden translate="no" className={`${css.flag} ${css.initials} ${className}`} style={{ ...box, fontSize: `calc(${height} * 0.44)` }}>
      {iso ?? initials(name ?? "?")}
    </span>
  );
}

/** Прежнее имя — для совместимости. */
export const IsoBadge = ({ iso, name, size = "md" }: { iso: string | null; name?: string; size?: "sm" | "md" | "lg" | "xl" }) => <Flag iso={iso} name={name} size={size} />;

export function Seg<T extends string>({ value, options, onChange, size = "md", label, className = "" }: { value: T; options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]; onChange: (v: T) => void; size?: "sm" | "md"; label?: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex rounded-md border p-0.5 ${className}`} style={{ borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}>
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
            className={`flex-1 whitespace-nowrap rounded-[5px] font-semibold disabled:opacity-30 ${size === "sm" ? "min-h-10 px-2.5 text-[13px]" : "min-h-11 px-3 text-sm"}`}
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
        onFocus={(e) => e.target.select()}
        className="h-11 w-16 rounded-md border bg-[var(--mun-bg)] text-center text-lg font-bold tabular-nums outline-none focus:border-[var(--mun-gold)]"
        style={{ borderColor: "var(--mun-line-2)", color: "var(--mun-ink)" }}
      />
      <IconBtn label={`${label}: больше`} onClick={() => set(value + 1)} disabled={value >= max}><I.Plus size={16} /></IconBtn>
    </div>
  );
}

export type Tone = "muted" | "gold" | "green" | "red" | "amber" | "blue";
export function Tag({ children, tone = "muted", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  const c = tone === "muted" ? "var(--mun-muted)" : `var(--mun-${tone})`;
  return (
    <span title={title} className="inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide" style={{ color: tone === "muted" ? c : "var(--mun-ink)", background: tone === "muted" ? soft("muted", 14) : soft(tone, 22), boxShadow: `inset 0 0 0 1px ${tone === "muted" ? "transparent" : soft(tone, 45)}` }}>
      {children}
    </span>
  );
}

/** Подпись поля формы. */
export function Field({ label, hint, children, className = "" }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs" style={{ color: "var(--mun-faint)" }}>{hint}</span>}
    </label>
  );
}

/** Клавиша в подсказке. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className={css.kbd}>{children}</kbd>;
}

/** Переключатель-галочка строкой (настройки). */
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--mun-gold)]" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs" style={{ color: "var(--mun-muted)" }}>{hint}</span>}
      </span>
    </label>
  );
}

/** Окно поверх пульта: Esc и нажатие мимо закрывают. На телефоне — снизу во всю ширину. */
export function Modal({ open, onClose, title, children, wide = false, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, select, textarea, button:not([data-close])");
    first?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", onKey, true);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={css.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()} data-chair-modal>
      <div ref={ref} role="dialog" aria-modal aria-label={typeof title === "string" ? title : undefined} className={`${css.sheet} ${wide ? css.sheetWide : ""}`}>
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: "var(--mun-line-2)" }}>
          <h2 className="min-w-0 truncate text-lg font-extrabold tracking-tight">{title}</h2>
          <button type="button" data-close onClick={onClose} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md" style={{ color: "var(--mun-muted)" }} aria-label="Закрыть">
            <I.Close size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t px-4 py-3" style={{ borderColor: "var(--mun-line-2)" }}>{footer}</div>}
      </div>
    </div>
  );
}

/**
 * Делегации плитками с флагами — выбрать одну (кто уступает, кто задаёт вопрос, кто предложил моушен) или отметить
 * несколько (очередь). Поиск — когда делегаций больше 12. Отсутствующие — бледнее и в конце.
 */
export function DelegationGrid({
  delegations, isOn, onPick, note, empty = "Нет делегаций.", maxH = "max-h-72", cols = "grid-cols-2 sm:grid-cols-3", autoFocus = false, dimAbsent = true,
}: {
  delegations: Delegation[];
  isOn?: (d: Delegation) => boolean;
  onPick: (d: Delegation) => void;
  note?: (d: Delegation) => ReactNode;
  empty?: string;
  maxH?: string;
  cols?: string;
  autoFocus?: boolean;
  dimAbsent?: boolean;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return delegations
      .filter((d) => !k || d.name.toLowerCase().includes(k) || (d.iso ?? "").toLowerCase() === k)
      .sort((a, b) => (dimAbsent ? Number(a.attendance === "absent") - Number(b.attendance === "absent") : 0));
  }, [delegations, q, dimAbsent]);
  if (!delegations.length) return <p className="text-sm" style={{ color: "var(--mun-muted)" }}>{empty}</p>;
  return (
    <div>
      {delegations.length > 12 && (
        <div className="mb-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Найти делегацию"
            aria-label="Найти делегацию"
            className={inputCls}
            autoFocus={autoFocus}
            translate="no"
            onKeyDown={(e) => {
              if (e.key === "Enter" && list.length === 1) {
                e.preventDefault();
                onPick(list[0]);
                setQ("");
              }
            }}
          />
        </div>
      )}
      <div className={`grid ${cols} ${maxH} gap-1.5 overflow-y-auto pr-1`}>
        {list.map((d) => {
          const on = isOn?.(d) ?? false;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onPick(d)}
              aria-pressed={isOn ? on : undefined}
              className={`${css.tile} flex min-h-11 items-center gap-2 rounded-md border px-2 text-left text-sm`}
              style={{
                borderColor: on ? "var(--mun-gold)" : "var(--mun-line-2)",
                background: on ? "var(--mun-blue-soft)" : "var(--mun-bg)",
                opacity: dimAbsent && d.attendance === "absent" ? 0.5 : 1,
              }}
            >
              <Flag iso={d.iso} name={d.name} size="sm" />
              <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{d.name}</span>
              {note?.(d)}
              {on && !note && <I.Check size={15} color="var(--mun-gold)" />}
            </button>
          );
        })}
        {list.length === 0 && <p className="col-span-full py-2 text-sm" style={{ color: "var(--mun-muted)" }}>Ничего не найдено.</p>}
      </div>
    </div>
  );
}

export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
export const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });

/** Быстрые значения времени: «45 с», «1:30», «10 мин». */
export const quickLabel = (sec: number) => (sec < 60 ? `${sec} с` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : `${sec / 60} мин`);
