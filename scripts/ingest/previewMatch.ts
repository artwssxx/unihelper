// Сопоставление вузов перед savePrograms: предпросмотр для --dry-run (сколько найдётся в каталоге по ID источника, сайту,
// названию и сколько пришлось бы создать) и дополнительные названия источника (прежние имена, имя на другом языке).
// Найденные по дополнительным названиям записываются как ID источника (institution_ids), тогда savePrograms находит их «by_id»
// и не создаёт дубль. В --dry-run ничего не пишем.

import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { addInstitutionIds, aliasesOf, idsOf, institutionsOf } from "@/lib/server/ingest";
import type { Ctx } from "./run";

export type MatchInput = { instKey: string; instName: string; host: string | null; city: string | null };

export async function preMatch(ctx: Ctx, recs: MatchInput[], country: string, namespace: string, altNames?: (key: string) => string[]) {
  const byKey = new Map<string, MatchInput>();
  for (const r of recs) if (!byKey.has(r.instKey)) byKey.set(r.instKey, r);
  const known = await idsOf(namespace);
  const insts = await institutionsOf(country);
  const idx = buildIndex(insts, await aliasesOf(insts.map((i) => i.id)));
  const c = { institutions: byKey.size, by_id: 0, by_host: 0, by_domain: 0, by_name: 0, by_alt_name: 0, would_create: 0 };
  const missing: string[] = [];
  const altShown: string[] = [];
  const newIds: { institution_id: string; namespace: string; value: string }[] = [];
  for (const [key, r] of byKey) {
    if (known.has(key)) { c.by_id++; continue; }
    const m = matchInstitution(idx, { host: r.host, name: r.instName, city: r.city });
    if (m) { c[m.by === "host" ? "by_host" : m.by === "domain" ? "by_domain" : "by_name"]++; continue; }
    const alt = (altNames?.(key) ?? []).map((n) => matchInstitution(idx, { host: null, name: n, city: r.city })).find(Boolean);
    if (alt) {
      c.by_alt_name++;
      altShown.push(`${r.instName} → ${idx.info.get(alt.id)?.name}`);
      newIds.push({ institution_id: alt.id, namespace, value: key });
      continue;
    }
    c.would_create++;
    missing.push(`${r.instName}${r.host ? ` (${r.host})` : ""}`);
  }
  ctx.log(`сопоставление: ${JSON.stringify(c)}; новых вузов — ${Math.round((100 * c.would_create) / Math.max(1, c.institutions))}%`);
  if (altShown.length) ctx.log("по другим названиям:", altShown.slice(0, ctx.dryRun ? 60 : 10).join(" | "));
  if (missing.length) ctx.log("нет в каталоге (примеры):", missing.slice(0, 12).join(" | "));
  if (!ctx.dryRun && newIds.length) await addInstitutionIds(newIds);
  return c;
}
