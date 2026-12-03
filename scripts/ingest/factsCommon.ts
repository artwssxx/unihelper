// Общая часть импорта фактов (catalog_facts) по вузам: найти вуз каталога (ID источника → сайт/название → другие названия),
// при необходимости создать (ror_id = null, на допроверку), записать факты с запуском импорта. В --dry-run — только подсчёт.

import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import { hostOf } from "@/lib/ingest/normalize";
import {
  addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun, upsertFacts, type SourceRow,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

/** altNames — другие названия; altHosts — другие сайты вуза (например, тот же домен в зоне .cat/.eus/.gal). */
export type InstInput = { key: string; name: string; city: string | null; website: string | null; altNames?: string[]; altHosts?: string[] };

export async function resolveInstitutions(ctx: Ctx, items: InstInput[], o: { country: string; namespace: string; sourceId: string; createMissing: boolean }) {
  const c = { institutions: items.length, by_id: 0, by_host: 0, by_domain: 0, by_name: 0, by_alt_name: 0, created: 0, would_create: 0, unmatched: 0, failed: 0 };
  const ids = new Map<string, string>();
  const known = await idsOf(o.namespace);
  const insts = await institutionsOf(o.country);
  const idx = buildIndex(insts, await aliasesOf(insts.map((i) => i.id)));
  const newIds: { institution_id: string; namespace: string; value: string }[] = [];
  const missing: string[] = [];
  const now = new Date().toISOString();
  for (const it of items) {
    let id = known.get(it.key) ?? null;
    if (id) c.by_id++;
    const host = hostOf(it.website);
    if (!id) {
      const m = matchInstitution(idx, { host, name: it.name, city: it.city });
      if (m) {
        id = m.id;
        c[m.by === "host" ? "by_host" : m.by === "domain" ? "by_domain" : "by_name"]++;
      }
    }
    if (!id) {
      const alt = [
        ...(it.altHosts ?? []).map((h) => matchInstitution(idx, { host: h, name: it.name, city: it.city })).filter((m) => m?.by === "host"),
        ...(it.altNames ?? []).map((n) => matchInstitution(idx, { host: null, name: n, city: it.city })),
      ].find(Boolean);
      if (alt) {
        id = alt.id;
        c.by_alt_name++;
      }
    }
    if (!id) {
      missing.push(`${it.name}${host ? ` (${host})` : ""}`);
      if (!o.createMissing) { c.unmatched++; continue; }
      if (ctx.dryRun) { c.would_create++; continue; }
      try {
        id = await insertInstitution({
          name: it.name, country_code: o.country, city: it.city, website: it.website, domains: host ? [host] : [],
          types: ["education"], source_id: o.sourceId, verified_at: now,
        });
        c.created++;
      } catch (e) {
        c.failed++;
        ctx.log("вуз не создан:", it.name, String(e).slice(0, 160));
        continue;
      }
    }
    ids.set(it.key, id);
    if (!known.has(it.key)) newIds.push({ institution_id: id, namespace: o.namespace, value: it.key });
  }
  const created = c.created + c.would_create;
  ctx.log(`вузы: ${JSON.stringify(c)}; новых — ${Math.round((100 * created) / Math.max(1, c.institutions))}%`);
  if (missing.length) ctx.log("нет в каталоге:", missing.slice(0, 20).join(" | "));
  if (!ctx.dryRun) await addInstitutionIds(newIds);
  return { ids, counters: c };
}

export type FactRow = {
  entity_type: "institution" | "program" | "country";
  entity_id: string;
  field: string;
  value: unknown;
  unit?: string | null;
  as_of?: string | null;
  source_url?: string | null;
  excerpt?: string | null;
  note?: string | null;
};

/** Факты одного источника: источник (если ещё нет), выпуск, запуск, upsert. */
export async function saveFacts(ctx: Ctx, source: SourceRow, release: { version: string; released_at: string | null; url: string | null }, facts: FactRow[], counters: Record<string, number> = {}) {
  const c = { ...counters, facts: facts.length, saved: 0 };
  if (ctx.dryRun) {
    ctx.log("примеры фактов:", JSON.stringify(facts.slice(0, 4)).slice(0, 1500));
    return c;
  }
  await ensureSource(source);
  const releaseId = await recordRelease(source.id, { ...release, records: facts.length });
  const runId = await startRun(source.id, releaseId);
  try {
    c.saved = await upsertFacts(facts.map((f) => ({ ...f, source_id: source.id })));
    await finishRun(runId, "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
