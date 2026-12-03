import "server-only";
import WORLD from "@/data/world-universities.json";
import { getContent } from "./contentStore";
import type { Program } from "@/lib/types";
import { baseDomain, hostOf } from "@/lib/ingest/normalize";
import { supabaseAdmin } from "./supabase";

// Поиск вузов для автодополнения: каталог Unihelper (с оценками) + справочник вузов мира.
type Row = [name: string, country: string, web: string];
const ROWS = WORLD as Row[];
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9а-яё ]/gi, " ").replace(/\s+/g, " ").trim();
const INDEX = ROWS.map((r) => {
  const h = hostOf(r[2]);
  return { r, n: norm(r[0]), b: h ? baseDomain(h) : null };
});

// Насколько полно известно о вузе (для порядка выдачи): домен → 2 (программы, статистика, факты) / 1 (реестр) / 0,
// плюс вузы с уже собранной карточкой. Из базы одним вызовом, держим в памяти 30 минут.
type Signals = { at: number; map: Record<string, number>; profiles: Set<string> };
let SIG: Signals | null = null;
let sigLoad: Promise<void> | null = null;
async function signals(): Promise<Signals | null> {
  if (SIG && Date.now() - SIG.at < 30 * 60_000) return SIG;
  const db = supabaseAdmin();
  if (!db) return SIG;
  sigLoad ??= (async () => {
    const [sig, prof] = await Promise.all([db.rpc("directory_signals"), db.from("uni_profiles").select("name,country").limit(5000)]);
    if (sig.error) throw new Error(sig.error.message);
    SIG = { at: Date.now(), map: (sig.data ?? {}) as Record<string, number>, profiles: new Set((prof.data ?? []).map((p) => `${p.country}|${norm(p.name as string)}`)) };
  })()
    .catch((e) => console.error("[uniDirectory] signals", (e as Error).message))
    .finally(() => {
      sigLoad = null;
    });
  await sigLoad;
  return SIG;
}

export interface UniHit {
  name: string;
  country: string;
  web: string | null;
  programId: string | null; // если вуз уже есть в каталоге Unihelper
  programName?: string;
}

export async function searchUniversities(q: string, country?: string, limit = 12): Promise<UniHit[]> {
  const nq = norm(q);
  if (nq.length < 2) return [];
  const words = nq.split(" ");
  const score = (n: string) => {
    if (n.startsWith(nq)) return 0;
    if (n.split(" ").some((w) => w.startsWith(nq))) return 1;
    if (words.every((w) => n.includes(w))) return 2;
    return -1;
  };
  const catalog = (await getContent("programs")) as Program[];
  const out: UniHit[] = [];
  const seen = new Set<string>();
  for (const p of catalog) {
    const s = score(norm(p.university));
    if (s < 0 || (country && p.country !== country)) continue;
    out.push({ name: p.university, country: p.country, web: p.url, programId: p.id, programName: p.name });
    seen.add(norm(p.university));
  }
  const hits = INDEX.map((x) => ({ x, s: score(x.n) }))
    .filter(({ x, s }) => s >= 0 && (!country || x.r[1] === country) && !seen.has(x.n))
    .sort((a, b) => a.s - b.s || a.x.n.length - b.x.n.length)
    .slice(0, limit);
  for (const { x } of hits) out.push({ name: x.r[0], country: x.r[1], web: x.r[2] || null, programId: null });
  return out.slice(0, limit);
}

// ── Каталог «Все вузы мира»: постраничный просмотр справочника с фильтром по стране ──

let FACETS: { country: string; count: number }[] | null = null;

/** Страны справочника с числом вузов (для фильтра), по убыванию. */
export function countryFacets() {
  if (!FACETS) {
    const m = new Map<string, number>();
    for (const [, c] of ROWS) m.set(c, (m.get(c) ?? 0) + 1);
    FACETS = [...m].map(([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count);
  }
  return FACETS;
}

export const WORLD_TOTAL = ROWS.length;

export async function browseUniversities(o: { q: string; country?: string; page: number; size: number }) {
  const nq = norm(o.q);
  const words = nq ? nq.split(" ") : [];
  const catalog = (await getContent("programs")) as Program[];
  const inCatalog = new Map(catalog.map((p) => [norm(p.university), p]));
  const sig = await signals();
  // Сначала вузы с данными: в каталоге UniHelper → собранная карточка или программы/статистика/факты → только реестр → ничего.
  const tier = (x: (typeof INDEX)[number]) => (inCatalog.has(x.n) ? 3 : sig?.profiles.has(`${x.r[1]}|${x.n}`) ? 2 : (x.b && sig?.map[x.b]) || 0);
  const list = INDEX.filter((x) => (!o.country || x.r[1] === o.country) && words.every((w) => x.n.includes(w))).map((x) => ({ ...x, t: tier(x) }));
  // Внутри уровня — совпадение с начала названия, затем по алфавиту (без поиска — прежний порядок справочника).
  list.sort((a, b) => b.t - a.t || (nq ? Number(!a.n.startsWith(nq)) - Number(!b.n.startsWith(nq)) || a.n.localeCompare(b.n) : 0));
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / o.size));
  const page = Math.min(Math.max(1, o.page), pages);
  const items: UniHit[] = list.slice((page - 1) * o.size, page * o.size).map(({ r, n }) => {
    const p = inCatalog.get(n);
    return { name: r[0], country: r[1], web: r[2] || null, programId: p?.id ?? null, programName: p?.name };
  });
  return { items, total, page, pages };
}

/** Вуз справочника по названию (точное совпадение, затем «содержит все слова»); null — нет в справочнике. */
export function findInDirectory(name: string, country: string): { name: string; country: string; web: string | null } | null {
  const nq = norm(name);
  if (nq.length < 3) return null;
  const words = nq.split(" ");
  const inCountry = INDEX.filter((x) => x.r[1] === country);
  const hit = inCountry.find((x) => x.n === nq) ?? inCountry.filter((x) => words.every((w) => x.n.includes(w))).sort((a, b) => a.n.length - b.n.length)[0];
  return hit ? { name: hit.r[0], country: hit.r[1], web: hit.r[2] || null } : null;
}

/** Нормализованное название — чтобы не показывать один вуз дважды (каталог и общая база). */
export const uniNorm = norm;
