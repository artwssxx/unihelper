"use client";

import { useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import { P5, UN_MEMBERS, UN_OBSERVERS, findNation, searchNations, type Nation } from "@/lib/munNations";
import { Btn, IsoBadge, inputCls } from "./ui";

// Добавить делегации как в MUN Command: сетка всех стран ООН с флагами (нажатие — добавить/убрать), поиск по названию
// (английские, сокращения, по-русски через Intl.DisplayNames), своя делегация (историческая или кризисная) и наборы:
// P5, все члены ООН, наблюдатели.

export type NewDelegation = { name: string; iso: string | null; observer: boolean };

let ruNames: Intl.DisplayNames | null | undefined;
function ruName(iso: string): string | null {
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

export default function DelegationPicker({ existing, onAdd, onRemove }: { existing: string[]; onAdd: (items: NewDelegation[]) => void; onRemove?: (name: string) => void }) {
  const [q, setQ] = useState("");
  const [observer, setObserver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const have = useMemo(() => new Set(existing.map((x) => x.toLowerCase())), [existing]);
  const hits = useMemo(() => searchNations(q, ruName, 12), [q]);
  // Без поиска — весь список ООН с флагами (как в MUN Command): нажатие добавляет или убирает делегацию.
  const all = useMemo(() => [...UN_MEMBERS, ...UN_OBSERVERS.map((n) => ({ ...n, observer: true }))], []);
  const grid = q.trim() ? hits : all;
  const toggle = (n: Nation) => (have.has(n.name.toLowerCase()) ? onRemove?.(n.name) : addOne(n));

  const addOne = (n: Nation | null, raw?: string) => {
    const name = n?.name ?? (raw ?? "").trim();
    if (!name || have.has(name.toLowerCase())) return;
    onAdd([{ name, iso: n?.iso ?? null, observer: observer || Boolean(n?.observer) }]);
    setQ("");
    input.current?.focus();
  };
  const addSet = (list: Nation[], confirmText?: string) => {
    const items = list.filter((n) => !have.has(n.name.toLowerCase())).map((n) => ({ name: n.name, iso: n.iso, observer: Boolean(n.observer) }));
    if (!items.length) return;
    if (confirmText && !window.confirm(confirmText.replace("#", String(items.length)))) return;
    onAdd(items);
  };
  const exact = q.trim() ? findNation(q) : null;

  return (
    <div className="space-y-3">
      {/* Не <form>: пикер стоит и внутри формы «Новое заседание» (вложенные формы запрещены) — Enter ловим сами. */}
      <div className="flex gap-2">
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск страны или своя делегация"
          aria-label="Название делегации"
          className={inputCls}
          autoComplete="off"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addOne(exact ?? hits[0] ?? null, q);
            }
          }}
          translate="no"
        />
        <Btn kind="gold" type="button" disabled={!q.trim()} onClick={() => addOne(exact ?? hits[0] ?? null, q)}>
          <I.Plus size={16} /> Добавить
        </Btn>
      </div>
      <div className="flex items-center justify-between text-xs" style={{ color: "var(--mun-muted)" }}>
        <span>{q.trim() ? "Найдено" : "Все члены ООН и наблюдатели"} · нажми, чтобы добавить или убрать</span>
        <span className="font-semibold" style={{ color: "var(--mun-ink)" }}>Выбрано: {existing.length}</span>
      </div>
      <div className="grid max-h-[22rem] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4" role="listbox" aria-multiselectable aria-label="Страны">
        {grid.map((n) => {
          const added = have.has(n.name.toLowerCase());
          return (
            <button
              key={n.iso}
              type="button"
              role="option"
              aria-selected={added}
              onClick={() => toggle(n)}
              disabled={added && !onRemove}
              className="flex min-h-11 items-center gap-2 rounded-md border px-2 text-left text-sm transition-colors"
              style={added ? { borderColor: "var(--mun-gold)", background: "var(--mun-blue-soft)" } : { borderColor: "var(--mun-line-2)", background: "var(--mun-bg)" }}
            >
              <IsoBadge iso={n.iso} size="sm" />
              <span className="min-w-0 flex-1 truncate font-semibold" translate="no">{n.name}</span>
              {added ? <I.Check size={16} color="var(--mun-gold)" /> : n.observer ? <span className="text-[10px] font-bold uppercase" style={{ color: "var(--mun-faint)" }}>obs</span> : null}
            </button>
          );
        })}
        {q.trim() && !exact && (
          <button
            type="button"
            onClick={() => addOne(null, q)}
            className="col-span-2 flex min-h-11 items-center gap-2 rounded-md border border-dashed px-2.5 text-left text-sm sm:col-span-3 lg:col-span-4"
            style={{ borderColor: "var(--mun-line)" }}
          >
            <I.Plus size={16} />
            <span className="min-w-0 flex-1 truncate">
              Своя делегация: <b translate="no">{q.trim()}</b>
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm" style={{ color: "var(--mun-muted)" }}>
          <input type="checkbox" checked={observer} onChange={(e) => setObserver(e.target.checked)} className="h-4 w-4 accent-[var(--mun-gold)]" />
          Наблюдатель
        </label>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--mun-line-2)" }} />
        <Btn size="sm" kind="ghost" onClick={() => addSet(UN_MEMBERS.filter((n) => P5.includes(n.iso)))}>P5</Btn>
        <Btn size="sm" kind="ghost" onClick={() => addSet(UN_OBSERVERS)}>Наблюдатели ООН</Btn>
        <Btn size="sm" kind="ghost" onClick={() => addSet(UN_MEMBERS, "Добавить # государств — членов ООН?")}>Все члены ООН</Btn>
      </div>
    </div>
  );
}
