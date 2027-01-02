"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as I from "@/components/icons";
import { findPeople, matchPerson, personIdFor, type MunPersonRecord } from "@/lib/muns";

type Obj = Record<string, unknown>;

// Одна загрузка базы на все списки формы; после создания человека — заново.
let cache: Promise<MunPersonRecord[]> | null = null;
function loadPeople(): Promise<MunPersonRecord[]> {
  cache ??= fetch("/api/admin/content?kind=munPeople", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { items: { data: Obj | null; source: string }[] }) => j.items.filter((i) => i.source !== "deleted" && i.data).map((i) => i.data as unknown as MunPersonRecord))
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** «Из базы» — добавить в список MUN человека из базы чеиров (или сразу завести нового). */
export default function MunPersonPicker({ add, items, role }: { add: (item: Obj) => void; items: Obj[]; role: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<MunPersonRecord[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    loadPeople().then(setPeople, () => setErr("Не получилось загрузить базу чеиров"));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const inList = useMemo(() => new Set(items.map((i) => i.personId).filter(Boolean) as string[]), [items]);
  const found = people ? findPeople(people, q, 40) : [];
  const exists = people && q.trim().length >= 2 ? matchPerson(people, q) : null;
  // «Новый человек» — когда никого не нашлось или введено полное имя (два слова), которого в базе нет.
  const canCreate = Boolean(people && q.trim().length >= 2 && !exists && (found.length === 0 || /\S\s+\S/.test(q.trim())));

  const pick = (p: MunPersonRecord) => {
    add({ name: p.name, role, photo: null, bio: "", personId: p.id });
    setOpen(false);
    setQ("");
  };

  async function create() {
    if (!people) return;
    const name = q.trim().replace(/\s+/g, " ");
    const rec: MunPersonRecord = { id: personIdFor(name, people.map((p) => p.id)), name, aliases: [], photo: null, bio: "", telegram: null };
    setBusy(true);
    setErr("");
    const r = await fetch("/api/admin/content", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "munPeople", data: rec }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      const j = await r?.json().catch(() => null);
      setErr(j?.message || "Не получилось сохранить в базу");
      return;
    }
    cache = null;
    setPeople([...people, rec]);
    pick(rec);
  }

  return (
    <span className="relative">
      <button type="button" className="btn btn-ghost inline-flex min-h-9 flex-row items-center gap-1.5 whitespace-nowrap px-3 text-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <I.Users size={16} /> Из базы
      </button>
      {open && (
        <>
          <button type="button" className="fixed inset-0 z-40 cursor-default" aria-label="Закрыть" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-50 mt-1 w-[min(92vw,380px)] rounded-2xl border border-line bg-surface-solid p-2 shadow-xl" role="dialog" aria-label="База чеиров">
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Имя, фамилия или @telegram"
              className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-primary"
            />
            {err && <p className="px-1 pt-2 text-xs font-semibold text-red">{err}</p>}
            <ul className="mt-2 max-h-[320px] overflow-y-auto">
              {!people && !err && <li className="px-2 py-3 text-sm text-muted">Загружаю базу…</li>}
              {people && found.length === 0 && <li className="px-2 py-3 text-sm text-muted">Никого не нашлось</li>}
              {found.map((p) => {
                const here = inList.has(p.id);
                return (
                  <li key={p.id}>
                    <button type="button" disabled={here} onClick={() => pick(p)} className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-primary-soft disabled:opacity-45 disabled:hover:bg-transparent">
                      {p.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.photo} alt="" className="h-9 w-9 flex-none rounded-full bg-primary-soft object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-ink">{initials(p.name)}</span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold" translate="no">{p.name}</span>
                        {(p.aliases.length > 0 || p.telegram) && (
                          <span className="block truncate text-xs text-muted" translate="no">{[...p.aliases, p.telegram].filter(Boolean).join(" · ")}</span>
                        )}
                      </span>
                      {here && <span className="flex-none text-xs font-semibold text-muted">уже в списке</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {canCreate && (
              <button type="button" disabled={busy} onClick={create} className="mt-1 flex min-h-10 w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 text-left text-sm font-semibold hover:bg-primary-soft disabled:opacity-50">
                <I.UserPlus size={16} /> {busy ? "Сохраняю…" : <>Новый человек в базе: <b translate="no">{q.trim()}</b></>}
              </button>
            )}
          </div>
        </>
      )}
    </span>
  );
}
