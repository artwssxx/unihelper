// Общая часть импорта программ национальных баз: сопоставить вуз записи (ID источника → ROR → домен/название),
// недостающие вузы создать (ror_id = null, на допроверку), записать программы в catalog_programs.

import { buildIndex, matchInstitution } from "@/lib/ingest/match";
import type { ProgramRec } from "@/lib/ingest/programs";
import {
  addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsByRor, institutionsOf, recordRelease, startRun,
  updateReleaseCount, upsertPrograms, type SourceRow,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

export interface SaveOpts {
  source: SourceRow;
  release: { version: string; released_at: string | null; url: string | null };
  country: string;
  /** Пространство ID вуза в источнике: uai, cricos, ipeds. */
  idNamespace: string;
  /** ROR вуза по записи (официальный справочник страны), если известен. */
  rorOf?: (rec: ProgramRec) => string | null;
  /** Сайт вуза по записи, если в самой записи его нет. */
  hostOf?: (rec: ProgramRec) => string | null;
  /** Создавать вузы, которых нет в каталоге. */
  createMissing: boolean;
}

export async function savePrograms(ctx: Ctx, recs: ProgramRec[], o: SaveOpts) {
  const c = { programs: recs.length, institutions: 0, by_id: 0, by_ror: 0, by_host: 0, by_domain: 0, by_name: 0, created: 0, skipped_no_inst: 0, saved: 0, failed: 0 };
  // Вуз — по ключу источника: одна запись на ключ.
  const byKey = new Map<string, ProgramRec>();
  for (const r of recs) if (!byKey.has(r.instKey)) byKey.set(r.instKey, { ...r, host: r.host ?? o.hostOf?.(r) ?? null });
  c.institutions = byKey.size;
  if (ctx.dryRun) {
    const keys = [...byKey.values()];
    ctx.log("примеры:", JSON.stringify(recs.slice(0, 2).map((r) => r.row)).slice(0, 1500));
    ctx.log(`вузов с ROR по справочнику страны: ${keys.filter((r) => o.rorOf?.(r)).length}, с сайтом: ${keys.filter((r) => r.host).length} из ${keys.length}`);
    return c;
  }
  await ensureSource(o.source);
  const releaseId = await recordRelease(o.source.id, { ...o.release, records: recs.length });
  const runId = await startRun(o.source.id, releaseId);
  try {
    const verifiedAt = new Date().toISOString();
    const known = await idsOf(o.idNamespace);
    const rorIds = o.rorOf ? await institutionsByRor([...byKey.values()].map((r) => o.rorOf!(r)).filter((x): x is string => Boolean(x))) : new Map<string, string>();
    const insts = await institutionsOf(o.country);
    const idx = buildIndex(insts, await aliasesOf(insts.map((i) => i.id)));
    const instOf = new Map<string, string>();
    const newIds: { institution_id: string; namespace: string; value: string }[] = [];
    for (const [key, r] of byKey) {
      let id = known.get(key) ?? null;
      if (id) c.by_id++;
      if (!id) {
        const ror = o.rorOf?.(r);
        id = ror ? rorIds.get(ror) ?? null : null;
        if (id) c.by_ror++;
      }
      if (!id) {
        const m = matchInstitution(idx, { host: r.host, name: r.instName, city: r.city });
        if (m) {
          id = m.id;
          c[m.by === "host" ? "by_host" : m.by === "domain" ? "by_domain" : "by_name"]++;
        }
      }
      if (!id && o.createMissing) {
        try {
          id = await insertInstitution({
            name: r.instName, country_code: o.country, city: r.city, website: r.host ? `https://${r.host}` : null, domains: r.host ? [r.host] : [],
            types: ["education"], source_id: o.source.id, verified_at: verifiedAt,
          });
          c.created++;
        } catch (e) {
          c.failed++;
          ctx.log("вуз не создан:", key, String(e).slice(0, 160));
        }
      }
      if (!id) continue;
      instOf.set(key, id);
      if (!known.has(key)) newIds.push({ institution_id: id, namespace: o.idNamespace, value: key });
    }
    await addInstitutionIds(newIds);
    const rows = [];
    for (const r of recs) {
      const id = instOf.get(r.instKey);
      if (!id) { c.skipped_no_inst++; continue; }
      rows.push({ ...r.row, institution_id: id, verified_at: verifiedAt, updated_at: verifiedAt });
    }
    // Один external_key — одна строка (в выгрузках бывают повторы).
    const uniq = [...new Map(rows.map((r) => [r.external_key, r])).values()];
    c.saved = await upsertPrograms(uniq, (n) => n % 5000 === 0 && ctx.log(`сохранено ${n}`));
    await updateReleaseCount(releaseId, uniq.length);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
