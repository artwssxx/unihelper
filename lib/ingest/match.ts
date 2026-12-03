// Сопоставление записей национальных выгрузок с вузами каталога (ROR): сначала домен сайта, потом название.
// Неоднозначность (несколько кандидатов) не угадываем — возвращаем null, запись создаётся отдельно и уходит на допроверку.

import { baseDomain, hostOf, normName } from "./normalize";

export type IndexInst = { id: string; name: string; city: string | null; website: string | null; domains: string[] };
export interface InstIndex {
  byHost: Map<string, Set<string>>;
  byBase: Map<string, Set<string>>;
  byName: Map<string, Set<string>>;
  info: Map<string, IndexInst>;
}

const add = (m: Map<string, Set<string>>, k: string | null, id: string) => {
  if (!k) return;
  const s = m.get(k) ?? new Set<string>();
  s.add(id);
  m.set(k, s);
};

export function buildIndex(insts: IndexInst[], aliases: { institution_id: string; alias: string }[] = []): InstIndex {
  const idx: InstIndex = { byHost: new Map(), byBase: new Map(), byName: new Map(), info: new Map() };
  for (const i of insts) {
    idx.info.set(i.id, i);
    for (const h of new Set([...i.domains.map((d) => hostOf(d)), hostOf(i.website)])) {
      if (!h) continue;
      add(idx.byHost, h, i.id);
      add(idx.byBase, baseDomain(h), i.id);
    }
    add(idx.byName, normName(i.name), i.id);
  }
  for (const a of aliases) add(idx.byName, normName(a.alias), a.institution_id);
  return idx;
}

/**
 * Несколько записей выгрузки сопоставились с одним вузом (кампусы с общим сайтом): оставляем ту, чьё название
 * совпадает с названием вуза, иначе самую крупную; остальные — отдельные вузы.
 */
export function resolveDuplicates<T extends { name: string; size: number | null }>(idx: InstIndex, matches: { rec: T; id: string }[]): { kept: { rec: T; id: string }[]; dropped: T[] } {
  const groups = new Map<string, { rec: T; id: string }[]>();
  for (const m of matches) groups.set(m.id, [...(groups.get(m.id) ?? []), m]);
  const kept: { rec: T; id: string }[] = [];
  const dropped: T[] = [];
  for (const [id, g] of groups) {
    if (g.length === 1) { kept.push(g[0]); continue; }
    const n = normName(idx.info.get(id)?.name ?? "");
    const best = g.find((m) => normName(m.rec.name) === n) ?? [...g].sort((a, b) => (b.rec.size ?? 0) - (a.rec.size ?? 0))[0];
    kept.push(best);
    dropped.push(...g.filter((m) => m !== best).map((m) => m.rec));
  }
  return { kept, dropped };
}

/** Один кандидат из набора: единственный, либо единственный с тем же названием или городом. */
function pick(idx: InstIndex, ids: Set<string> | undefined, name: string, city: string | null): string | null {
  if (!ids?.size) return null;
  if (ids.size === 1) return [...ids][0];
  const n = normName(name);
  const sameName = [...ids].filter((id) => normName(idx.info.get(id)!.name) === n);
  if (sameName.length === 1) return sameName[0];
  if (city) {
    const c = normName(city);
    const sameCity = [...ids].filter((id) => normName(idx.info.get(id)!.city ?? "") === c);
    if (sameCity.length === 1) return sameCity[0];
  }
  return null;
}

export function matchInstitution(idx: InstIndex, rec: { host: string | null; name: string; city: string | null }): { id: string; by: "host" | "domain" | "name" } | null {
  if (rec.host) {
    const h = pick(idx, idx.byHost.get(rec.host), rec.name, rec.city);
    if (h) return { id: h, by: "host" };
    // Общий домен (кампусы, подсайты) — только при совпадении названия, иначе кампус «прилипнет» к головному вузу.
    const n = normName(rec.name);
    const b = [...(idx.byBase.get(baseDomain(rec.host)) ?? [])].filter((id) => normName(idx.info.get(id)!.name) === n);
    if (b.length === 1) return { id: b[0], by: "domain" };
  }
  const n = pick(idx, idx.byName.get(normName(rec.name)), rec.name, rec.city);
  return n ? { id: n, by: "name" } : null;
}
