// College Scorecard (U.S. Department of Education): приём, SAT/ACT, стоимость, выпуск, доход — по 4-летним вузам США.
//   curl -L -o sc.zip https://ed-public-download.scorecard.network/downloads/Most-Recent-Cohorts-Institution_11022026.zip && unzip sc.zip
//   node --conditions=react-server --import tsx scripts/ingest/run.ts scorecard --file=Most-Recent-Cohorts-Institution.csv [--release=2026-11-02]
// Вузы сопоставляются с ROR по домену и названию; несопоставленные создаются (ror_id = null) и уходят на допроверку.

import { createReadStream } from "node:fs";
import { buildIndex, matchInstitution, resolveDuplicates } from "@/lib/ingest/match";
import { SCORECARD_COLUMNS, scorecardRow, type ScorecardRecord } from "@/lib/ingest/scorecard";
import { csvRecords } from "@/lib/ingest/stream";
import {
  addInstitutionIds, aliasesOf, ensureSource, finishRun, idsOf, insertInstitution, institutionsOf, recordRelease, startRun,
  updateReleaseCount, upsertAdmissionStats, upsertCosts,
} from "@/lib/server/ingest";
import type { Ctx } from "./run";

export const SCORECARD_SOURCE = {
  id: "college_scorecard",
  name: "College Scorecard",
  publisher: "U.S. Department of Education",
  url: "https://collegescorecard.ed.gov/data/",
  api_url: "https://api.data.gov/ed/collegescorecard/v1/schools",
  geography: "US",
  degree_levels: ["bachelor"],
  data_categories: ["admissions", "costs", "outcomes"],
  file_format: "CSV (zip)",
  update_frequency: "несколько раз в год",
  license: "U.S. Government Work (public domain)",
  commercial_use: "yes",
  redistribution: "yes",
  ingestion_method: "Most-Recent-Cohorts-Institution CSV → scripts/ingest/scorecard.ts",
  priority: 2,
  status: "active",
};

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<Most-Recent-Cohorts-Institution.csv>");
  const release = process.argv.find((a) => a.startsWith("--release="))?.split("=")[1] ?? "2026-11-02";
  const c = { rows: 0, kept: 0, by_ipeds: 0, by_host: 0, by_domain: 0, by_name: 0, campuses_split: 0, created: 0, stats: 0, costs: 0, failed: 0 };
  const recs: ScorecardRecord[] = [];
  for await (const r of csvRecords(createReadStream(ctx.file, { encoding: "utf8", highWaterMark: 1 << 20 }), SCORECARD_COLUMNS)) {
    c.rows++;
    const rec = scorecardRow(r);
    if (!rec) continue;
    recs.push(rec);
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  c.kept = recs.length;
  if (ctx.dryRun) {
    ctx.log("примеры:", JSON.stringify(recs.slice(0, 2)).slice(0, 1200));
    return c;
  }
  await ensureSource(SCORECARD_SOURCE);
  const releaseId = await recordRelease("college_scorecard", { version: `most-recent-${release}`, released_at: release, url: SCORECARD_SOURCE.url, records: recs.length });
  const runId = await startRun("college_scorecard", releaseId);
  try {
    const insts = await institutionsOf("US");
    const idx = buildIndex(insts, await aliasesOf(insts.map((i) => i.id)));
    const ipeds = await idsOf("ipeds");
    ctx.log(`вузов США в каталоге: ${insts.length}, уже связано по IPEDS: ${ipeds.size}`);
    const verifiedAt = new Date().toISOString();
    // 1. Сопоставление без записи: IPEDS (прошлый импорт) → домен → название.
    const matched: { rec: ScorecardRecord & { size: number | null }; id: string }[] = [];
    const unmatched: ScorecardRecord[] = [];
    for (const rec of recs) {
      const r = { ...rec, size: rec.stats.enrolled };
      const prev = ipeds.get(rec.unitid);
      if (prev) { c.by_ipeds++; matched.push({ rec: r, id: prev }); continue; }
      const m = matchInstitution(idx, rec);
      if (!m) { unmatched.push(rec); continue; }
      c[m.by === "host" ? "by_host" : m.by === "domain" ? "by_domain" : "by_name"]++;
      matched.push({ rec: r, id: m.id });
    }
    // 2. Кампусы с общим сайтом: к вузу ROR привязываем одну запись, остальные — отдельные вузы.
    const { kept, dropped } = resolveDuplicates(idx, matched);
    c.campuses_split = dropped.length;
    const pairs: { rec: ScorecardRecord; id: string }[] = kept;
    for (const rec of [...unmatched, ...dropped]) {
      try {
        const id = await insertInstitution({
          name: rec.name, country_code: "US", city: rec.city, website: rec.website, domains: rec.host ? [rec.host] : [],
          types: ["education"], source_id: "college_scorecard", verified_at: verifiedAt,
        });
        c.created++;
        pairs.push({ rec, id });
      } catch (e) {
        c.failed++;
        ctx.log("ошибка:", rec.unitid, String(e).slice(0, 200));
      }
    }
    // 3. ID, статистика, стоимость.
    const ids: { institution_id: string; namespace: string; value: string }[] = [];
    const stats: Record<string, unknown>[] = [];
    const costs: Record<string, unknown>[] = [];
    for (const { rec, id } of pairs) {
      ids.push({ institution_id: id, namespace: "ipeds", value: rec.unitid });
      if (rec.opeid) ids.push({ institution_id: id, namespace: "opeid", value: rec.opeid });
      stats.push({
        institution_id: id, source_id: "college_scorecard", reporting_year: "most_recent", applicant_category: "all",
        ...rec.stats, extra: { ...rec.stats.extra, release, unitid: rec.unitid }, verified_at: verifiedAt, updated_at: verifiedAt,
      });
      for (const k of rec.costs) {
        costs.push({ institution_id: id, program_id: null, source_id: "college_scorecard", academic_year: "most_recent", applicant_category: k.applicant_category, cost_type: k.cost_type, amount_min: k.amount, amount_max: k.amount, currency: "USD", period: "year", note: k.note, verified_at: verifiedAt });
      }
    }
    const uniqStats = stats;
    const uniqCosts = costs;
    await addInstitutionIds(ids);
    await upsertAdmissionStats(uniqStats);
    await upsertCosts(uniqCosts);
    c.stats = uniqStats.length;
    c.costs = uniqCosts.length;
    await updateReleaseCount(releaseId, recs.length);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
