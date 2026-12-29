import { useEffect, useState } from "react";
import type { Program } from "@/lib/types";
import type { UniFacts } from "@/lib/uniFacts";
import type { UniProfileResponse, UniRef } from "@/lib/uniProfile";
import type { CatalogProgram, DegreeLevel } from "@/lib/uniView";
import { getLang } from "~/i18n";
import { api } from "~/lib/data";

// Запросы раздела «Вузы» — те же, что у сайта (components/programs/*): справочник 10 000+ вузов, карточка вуза
// из общего кеша (собирает ИИ один раз для всех), факты каталога, программы национальных баз, «предложить в каталог».

/** Вуз из справочника «Все вузы мира» (GET /api/universities/browse). */
export type Hit = { name: string; country: string; web: string | null; programId: string | null; programName?: string; facts?: UniFacts | null };
export type BrowseRes = { items: Hit[]; total: number; page: number; pages: number; totalWorld: number; facets?: { country: string; count: number }[] };

const hitKey = (country: string, name: string) => `${country}:${name}`;
const hits = new Map<string, Hit>();

/** Запомнить вузы списка: экран вуза берёт факты отсюда, без второго запроса. */
export function rememberHits(items: Hit[]) {
  for (const h of items) hits.set(hitKey(h.country, h.name), h);
  if (hits.size > 2000) [...hits.keys()].slice(0, 500).forEach((k) => hits.delete(k));
}
export const knownHit = (country: string, name: string) => hits.get(hitKey(country, name)) ?? null;

/** Поиск по справочнику: q, страна, страница (по 24). facets — число вузов по странам (один раз). */
export async function browse(o: { q: string; country: string; page: number; facets?: boolean }, signal?: AbortSignal): Promise<BrowseRes | null> {
  const sp = new URLSearchParams({ q: o.q, country: o.country, page: String(o.page), lang: getLang(), ...(o.facets ? { facets: "1" } : {}) });
  const r = await api(`/api/universities/browse?${sp}`, { signal }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as BrowseRes | null;
  if (j) rememberHits(j.items);
  return j;
}

/** Вуз справочника по названию и стране (открыли экран вуза по ссылке, а в памяти его нет). */
export async function findHit(name: string, country: string): Promise<Hit | null> {
  const known = knownHit(country, name);
  if (known) return known;
  const r = await browse({ q: name, country, page: 1 });
  return r?.items.find((h) => h.name === name && h.country === country) ?? null;
}

// ——— Карточка вуза из общего кеша ———

export type ProfileRes = UniProfileResponse | { error: string };
const profiles = new Map<string, Promise<ProfileRes>>();

/** Профиль вуза (кеш на время работы приложения; ошибки не кешируем). */
export function loadUniProfile(ref: UniRef): Promise<ProfileRes> {
  const key = `${getLang()}:${ref.country}:${ref.name}`;
  let p = profiles.get(key);
  if (!p) {
    const sp = new URLSearchParams({ name: ref.name, country: ref.country, ...(ref.web ? { web: ref.web } : {}) });
    p = api(`/api/universities/profile?${sp}`)
      .then(async (r): Promise<ProfileRes> => (r.ok ? ((await r.json()) as UniProfileResponse) : { error: ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "failed" }))
      .catch((): ProfileRes => ({ error: "failed" }));
    profiles.set(key, p);
    p.then((r) => { if ("error" in r) profiles.delete(key); }).catch(() => {});
  }
  return p;
}

/** Профиль; если ИИ перегружен — тихо повторить (до 4 раз с паузой), как на сайте. */
export async function loadUniProfileRetry(ref: UniRef, onRetry?: (n: number) => void, isOff: () => boolean = () => false): Promise<ProfileRes> {
  for (let n = 0; ; n++) {
    const r = await loadUniProfile(ref);
    if (!("error" in r) || r.error !== "ai_unavailable" || n >= 3 || isOff()) return r;
    onRetry?.(n + 1);
    await new Promise((res) => setTimeout(res, 8000 + n * 6000));
  }
}

export function useUniProfile(ref: UniRef | null) {
  const name = ref?.name, country = ref?.country, web = ref?.web ?? null;
  const key = name && country ? `${country}:${name}` : "";
  // Ответ помечен своим вузом: пока грузится другой — показываем загрузку, а не прошлый вуз.
  const [got, setGot] = useState<{ key: string; data: UniProfileResponse | null; error: string | null } | null>(null);
  const [retry, setRetry] = useState<{ key: string; n: number } | null>(null);
  useEffect(() => {
    if (!name || !country) return;
    let off = false;
    const k = `${country}:${name}`;
    loadUniProfileRetry({ name, country, web }, (n) => { if (!off) setRetry({ key: k, n }); }, () => off).then((r) => {
      if (!off) setGot("error" in r ? { key: k, data: null, error: r.error } : { key: k, data: r, error: null });
    });
    return () => { off = true; };
  }, [name, country, web]);
  const mine = got?.key === key ? got : null;
  return { data: mine?.data ?? null, error: mine?.error ?? null, loading: Boolean(key) && !mine, retry: retry?.key === key && !mine ? retry.n : 0 };
}

// ——— Факты каталога (catalog_facts): о вузе и о стране ———

export type Fact = {
  field: string; value: unknown; unit: string | null; as_of: string | null; source_id: string; source_url: string | null;
  note: string | null; unverified: boolean; source_name: string; license: string | null;
};
export type FactsRes = { institution: Fact[]; country: Fact[] };
const facts = new Map<string, Promise<FactsRes | null>>();

export function loadFacts(instId: string | null, country: string | null): Promise<FactsRes | null> {
  const key = `${instId ?? ""}|${country ?? ""}`;
  let p = facts.get(key);
  if (!p) {
    const sp = new URLSearchParams({ ...(instId ? { id: instId } : {}), ...(country ? { country } : {}) });
    p = api(`/api/universities/facts?${sp}`).then((r) => (r.ok ? (r.json() as Promise<FactsRes>) : null)).catch(() => null);
    facts.set(key, p);
    p.then((r) => { if (!r) facts.delete(key); }).catch(() => {});
  }
  return p;
}

// ——— Программы вуза из национальных баз ———

export type ProgramsRes = { items: CatalogProgram[]; total: number; page: number; levels: Partial<Record<DegreeLevel, number>> };

export async function loadCatalogPrograms(o: { id: string; level: DegreeLevel | ""; q: string; page: number }, signal?: AbortSignal): Promise<ProgramsRes | null> {
  const sp = new URLSearchParams({ id: o.id, page: String(o.page), ...(o.level ? { level: o.level } : {}), ...(o.q.trim() ? { q: o.q.trim() } : {}) });
  const r = await api(`/api/universities/programs?${sp}`, { signal }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as ProgramsRes | null) : null;
}

/** Предложить свой вуз в общий каталог (очередь проверки эксперта). */
export async function suggestToCatalog(p: Program): Promise<boolean> {
  const r = await api("/api/universities/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ program: p }) }).catch(() => null);
  return Boolean(r?.ok);
}

/** Консультация в вузе Узбекистана: контакт уходит вузу только по кнопке и с согласием. */
export async function sendLead(body: { programId: string; profileId: string | null; profile: unknown; contact: unknown }): Promise<boolean> {
  const r = await api("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, consent: true }) }).catch(() => null);
  return Boolean(r?.ok);
}
