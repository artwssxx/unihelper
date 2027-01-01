"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import * as I from "@/components/icons";
import { P5, PRESETS, UN_MEMBERS, UN_OBSERVERS, findNation, searchNations, type Nation, type Preset } from "@/lib/munNations";
import { Btn, Flag, inputCls, soft } from "./ui";
import css from "./chair.module.css";

// Состав комитета как в MUN Command: наборы в одно нажатие (Совет Безопасности — P5 и 10 непостоянных на выбор,
// Генеральная Ассамблея, ЕС, НАТО, Африканский союз), сетка всех стран ООН с флагами (нажатие — добавить или убрать),
// поиск (английские названия, сокращения, по-русски через Intl.DisplayNames) и свои делегации без флага —
// исторические комитеты, персоны кризисного комитета (значок с инициалами).

export type NewDelegation = { name: string; iso: string | null; observer: boolean };

let ruNames: Intl.DisplayNames | null | undefined;
export function ruName(iso: string): string | null {
  if (ruNames === undefined) {
    try {
      ruNames = new Intl.DisplayNames(["ru"], { type: "region" });
    } catch {
      ruNames = null;
    }
  }
  try {
    return ruNames?.of(iso) ?? null;
  } catch {
    return null;
  }
}

const GRID: Nation[] = [...UN_MEMBERS, ...UN_OBSERVERS.map((n) => ({ ...n, observer: true }))];

export default function DelegationPicker({
  selected, onToggle, onAddCustom, onPreset, banner, activePreset,
}: {
  selected: { name: string; iso: string | null; observer?: boolean }[];
  /** Страна из списка: добавить, а если уже есть — убрать. */
  onToggle: (n: Nation, on: boolean) => void;
  onAddCustom: (item: NewDelegation) => void;
  onPreset?: (p: Preset) => void;
  /** Подсказка над сеткой (счётчик непостоянных членов СБ). */
  banner?: ReactNode;
  activePreset?: string | null;
}) {
  const [q, setQ] = useState("");
  const [observer, setObserver] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const have = useMemo(() => new Set(selected.map((x) => x.name.toLowerCase())), [selected]);
  const hits = useMemo(() => searchNations(q, ruName, 24), [q]);
  const exact = q.trim() ? findNation(q) : null;
  const grid = q.trim() ? hits : onlyMine ? GRID.filter((n) => have.has(n.name.toLowerCase())) : GRID;
  const customs = selected.filter((x) => !findNation(x.name));

  const addCustom = () => {
    const name = q.trim();
    if (!name) return;
    const n = exact ?? null;
    if (n) {
      if (!have.has(n.name.toLowerCase())) onToggle(n, true);
    } else if (!have.has(name.toLowerCase())) onAddCustom({ name, iso: null, observer });
    setQ("");
    input.current?.focus();
  };

  return (
    <div className="space-y-3">
      {onPreset && (
        <div>
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Набор в одно нажатие</div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
            {PRESETS.map((p) => {
              const on = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPreset(p)}
                  aria-pressed={on}
                  className={`${css.tile} flex min-h-[4.5rem] flex-col items-start gap-1 rounded-md border px-2.5 py-2 text-left`}
                  style={on ? { borderColor: "var(--mun-gold)", background: soft("gold", 12) } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
                >
                  <span className="flex gap-1">
                    {p.isos.slice(0, 3).map((iso) => <Flag key={iso} iso={iso} size="xs" />)}
                  </span>
                  <span className="text-[13px] font-bold leading-tight">{p.label}</span>
                  <span className="block text-[11px] leading-tight" style={{ color: "var(--mun-muted)" }}>{p.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {banner}

      {/* Не <form>: пикер стоит и внутри формы «Новое заседание» (вложенные формы запрещены) — Enter ловим сами. */}
      <div className="flex gap-2">
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Страна или своя делегация: Hogwarts, Winston Churchill"
          aria-label="Найти страну или добавить свою делегацию"
          className={inputCls}
          autoComplete="off"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (exact || hits.length === 0) addCustom();
              else if (hits[0] && !have.has(hits[0].name.toLowerCase())) {
                onToggle(hits[0], true);
                setQ("");
              }
            }
          }}
          translate="no"
        />
        <Btn kind="gold" type="button" disabled={!q.trim()} onClick={addCustom} aria-label="Добавить">
          <I.Plus size={16} /> <span className="hidden sm:inline">Добавить</span>
        </Btn>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--mun-muted)" }}>
        <span>{q.trim() ? "Найдено — нажмите, чтобы добавить или убрать" : "Все члены ООН и наблюдатели — нажмите, чтобы добавить или убрать"}</span>
        <span className="flex items-center gap-3">
          {!q.trim() && selected.length > 0 && (
            <button type="button" className="min-h-9 font-semibold underline underline-offset-2" onClick={() => setOnlyMine((v) => !v)}>
              {onlyMine ? "Показать все" : "Только выбранные"}
            </button>
          )}
          <span className="font-bold" style={{ color: "var(--mun-ink)" }}>Выбрано: {selected.length}</span>
        </span>
      </div>

      <div className="grid max-h-[24rem] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4" role="listbox" aria-multiselectable aria-label="Страны">
        {grid.map((n) => {
          const added = have.has(n.name.toLowerCase());
          return (
            <button
              key={n.iso}
              type="button"
              role="option"
              aria-selected={added}
              onClick={() => onToggle(n, !added)}
              className={`${css.tile} flex min-h-11 items-center gap-2 rounded-md border px-2 text-left text-sm`}
              style={added ? { borderColor: "var(--mun-gold)", background: "var(--mun-blue-soft)" } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
            >
              <Flag iso={n.iso} size="sm" />
              <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{n.name}</span>
              {added ? <I.Check size={16} color="var(--mun-gold)" /> : n.observer ? <span className="text-[10px] font-bold uppercase" style={{ color: "var(--mun-faint)" }}>obs</span> : P5.includes(n.iso) ? <span className="text-[10px] font-bold" style={{ color: "var(--mun-faint)" }}>P5</span> : null}
            </button>
          );
        })}
        {q.trim() && !exact && (
          <button
            type="button"
            onClick={addCustom}
            className={`${css.tile} col-span-2 flex min-h-11 items-center gap-2 rounded-md border border-dashed px-2.5 text-left text-sm sm:col-span-3 lg:col-span-4`}
            style={{ borderColor: "var(--mun-line)" }}
          >
            <Flag iso={null} name={q.trim()} size="sm" />
            <span className="min-w-0 flex-1 truncate">
              Своя делегация: <b translate="no">{q.trim()}</b>{observer ? " (наблюдатель)" : ""}
            </span>
            <I.Plus size={16} />
          </button>
        )}
        {onlyMine && !q.trim() && grid.length === 0 && <p className="col-span-full py-2 text-sm">Из списка ООН пока ничего не выбрано.</p>}
      </div>

      {customs.length > 0 && (
        <div>
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: "var(--mun-muted)" }}>Свои делегации</div>
          <div className="flex flex-wrap gap-1.5">
            {customs.map((c) => (
              <span key={c.name} className="inline-flex min-h-10 items-center gap-2 rounded-md border pl-2 text-sm" style={{ borderColor: "var(--mun-gold)", background: "var(--mun-blue-soft)" }}>
                <Flag iso={null} name={c.name} size="sm" />
                <span className="font-semibold" translate="no">{c.name}</span>
                {c.observer && <span className="text-[10px] font-bold uppercase" style={{ color: "var(--mun-faint)" }}>obs</span>}
                <button type="button" className="inline-flex h-10 w-10 items-center justify-center" aria-label={`Убрать ${c.name}`} onClick={() => onToggle({ name: c.name, iso: "" }, false)}>
                  <I.Close size={14} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm" style={{ color: "var(--mun-muted)" }}>
        <input type="checkbox" checked={observer} onChange={(e) => setObserver(e.target.checked)} className="h-4 w-4 accent-[var(--mun-gold)]" />
        Своя делегация — наблюдатель (голосует только по процедуре)
      </label>
    </div>
  );
}
