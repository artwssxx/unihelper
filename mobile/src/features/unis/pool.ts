import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { Major, Program } from "@/lib/types";
import { withOfficialFacts, type UniFacts } from "@/lib/uniFacts";
import { poolProgram, type UniProfile, type UniRef } from "@/lib/uniProfile";
import { getLang } from "~/i18n";
import { api } from "~/lib/data";

// Общая база вузов по странам ученика (GET /api/universities/pool) — как lib/useUniPool.ts у сайта:
// карточки, собранные ИИ один раз для всех, и официальные факты к ним. Пока база по стране пополняется,
// раз в 40 секунд подтягиваем новые карточки (до 3 раз). Кеш общий для всех экранов (вкладка, программа, сравнение).

type Item = { ref: UniRef; profile: UniProfile; facts?: UniFacts | null };
type Entry = { at: number; items: Item[]; growing: boolean; loading: boolean };
const TTL = 5 * 60_000;
const mem = new Map<string, Entry>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const inflight = new Set<string>();

const keyOf = (countries: string[]) => `${getLang()}:${[...countries].sort().join(",")}`;

async function load(key: string, countries: string[], force: boolean, tries: number) {
  const c = mem.get(key);
  if (inflight.has(key) || (c && !force && !c.loading && Date.now() - c.at < TTL)) return;
  inflight.add(key);
  if (!c) { mem.set(key, { at: 0, items: [], growing: false, loading: true }); emit(); }
  const r = await api(`/api/universities/pool?countries=${encodeURIComponent(countries.join(","))}`).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { items?: Item[]; growing?: boolean } | null) : null;
  inflight.delete(key);
  const prev = mem.get(key);
  // Нет связи — оставляем прошлые карточки (если были), не стираем подбор.
  const next: Entry = j ? { at: Date.now(), items: j.items ?? [], growing: Boolean(j.growing), loading: false } : { at: prev?.at ?? 0, items: prev?.items ?? [], growing: false, loading: false };
  mem.set(key, next);
  emit();
  if (next.growing && tries < 3 && !timers.has(key)) {
    timers.set(key, setTimeout(() => { timers.delete(key); void load(key, countries, true, tries + 1); }, 40_000));
  }
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const NONE: Entry = { at: 0, items: [], growing: false, loading: true };

/** Вузы общей базы → программы для подбора (официальные цифры важнее черновика ИИ — как в «Добавить и оценить»). */
export function useUniPool(countries: string[], major: Major): { programs: Program[]; loading: boolean; growing: boolean } {
  const key = keyOf(countries);
  // Снимок — сама запись кеша: новая запись при каждой загрузке, иначе та же (без лишних перерисовок).
  const entry = useSyncExternalStore(subscribe, () => mem.get(key) ?? NONE, () => mem.get(key) ?? NONE);
  const list = countries.join(",");
  useEffect(() => {
    if (!list) return;
    void load(key, list.split(","), false, 0);
  }, [key, list]);
  const items = entry.items;
  const programs = useMemo(() => items.map((i) => withOfficialFacts(poolProgram(i.ref, i.profile, major), i.facts)), [items, major]);
  return { programs, loading: countries.length > 0 && entry.loading, growing: entry.growing };
}

/** Обновить базу сейчас (потянули список вниз). */
export function refreshPool(countries: string[]) {
  if (countries.length) void load(keyOf(countries), countries, true, 3);
}
