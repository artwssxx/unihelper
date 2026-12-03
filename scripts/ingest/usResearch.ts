// Исследовательские наборы по вузам США: факты каталога, всё — verification_status «unverified».
//   npm run ingest -- us_research [--only=oi,ods] [--file=<папка с выгрузками>] [--limit=N] [--dry-run]
//   opportunity_insights_data — CollegeAdmissions_Data.csv (Opportunity Insights, Chetty, Deming, Friedman 2023).
//     Лицензии у набора нет (страница данных opportunityinsights.org/data/ и кодбук проверены 2026-12-03: условий
//     использования не указано, просят ссылаться на статью). Публичный исследовательский агрегат → один текстовый факт
//     admission_by_income на вуз (отношение rel_att_cond_app «Top 1» / «70-80»), с ссылкой и пометкой.
//     Вуз — по OPEID (namespace opeid из College Scorecard), иначе по названию среди вузов США.
//   opendataset_us — OpenDataSet 1.0.xlsx (MIT на репозиторий; значения CDS/IPEDS 2023–24): студенты, иностранцы
//     бакалавриата, сбор за заявку, студентов на преподавателя. Рейтинг US News не берём. Вуз — по названию (в наборе нет UNITID).
//   Вузы не создаём: несопоставленные пропускаются.

import { readXlsx, rowsToRecords } from "@/lib/ingest/xlsxSheet";
import { odsCollege, oiColleges, type OdsCollege, type OiCollege } from "@/lib/ingest/usResearch";
import { csvRecords } from "@/lib/ingest/stream";
import { ensureSource, finishRun, idsOf, recordRelease, startRun, updateReleaseCount, type SourceRow } from "@/lib/server/ingest";
import { chunksOf, countryIndexes, matchIn, obtain, saveFacts, sha256, toRows } from "./openDataCommon";
import type { Ctx } from "./run";

const OI_CSV = "https://opportunityinsights.org/wp-content/uploads/2023/07/CollegeAdmissions_Data.csv";
const OI_PAGE = "https://opportunityinsights.org/data/";
const ODS_COMMIT = "3a789d66e44d7889d14960fd80751710ee126767";
const ODS_XLSX = `https://raw.githubusercontent.com/EmmettCatanese/OpenDataSet/${ODS_COMMIT}/OpenDataSet%201.0.xlsx`;
const ODS_REPO = "https://github.com/EmmettCatanese/OpenDataSet";

const SOURCES: Record<string, SourceRow> = {
  opportunity_insights_data: {
    id: "opportunity_insights_data", name: "Opportunity Insights data (college admissions data)", publisher: "Opportunity Insights (Harvard University)",
    url: OI_PAGE, api_url: OI_CSV, geography: "US", data_categories: ["admissions"], license: "Not stated for this dataset (some other OI datasets link their own licence)",
    attribution: "Cite the paper and Opportunity Insights", status: "candidate",
    limitations: "Research aggregates for 139 selective US colleges, US test-takers 2011–2015; not about international applicants.",
  },
  opendataset_us: {
    id: "opendataset_us", name: "OpenDataSet (US colleges)", publisher: "EmmettCatanese (GitHub)", url: ODS_REPO, geography: "US",
    data_categories: ["admissions"], license: "MIT on the repository; contents include CDS values extracted with a Document AI model and US News rankings (third-party)",
    attribution: "Keep MIT notice", status: "candidate",
  },
};

type Counters = Record<string, number>;

async function withRun(ctx: Ctx, sourceId: string, release: { version: string; released_at: string | null; url: string; checksum: string | null; records: number }, c: Counters, body: () => Promise<void>) {
  if (ctx.dryRun) return body();
  await ensureSource(SOURCES[sourceId]);
  const releaseId = await recordRelease(sourceId, release);
  const runId = await startRun(sourceId, releaseId);
  try {
    await body();
    await updateReleaseCount(releaseId, release.records);
    await finishRun(runId, c.failed ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
}

async function opportunityInsights(ctx: Ctx, index: ReturnType<typeof countryIndexes>): Promise<Counters> {
  const c: Counters = { rows: 0, colleges: 0, by_opeid: 0, by_host: 0, by_domain: 0, by_name: 0, unmatched: 0, facts: 0, invalid: 0, failed: 0 };
  const file = await obtain(ctx, OI_CSV);
  const rows: Record<string, string>[] = [];
  for await (const r of csvRecords(chunksOf(file.buf.toString("utf8")), ["super_opeid", "name", "par_income_lab", "rel_att_cond_app"])) rows.push(r);
  c.rows = rows.length;
  let colleges: OiCollege[] = oiColleges(rows, OI_PAGE);
  if (ctx.limit) colleges = colleges.slice(0, ctx.limit);
  c.colleges = colleges.length;
  ctx.log(`oi: ${file.from}; строк ${c.rows}, вузов с фактом ${c.colleges}`);
  if (ctx.dryRun) ctx.log("oi примеры:", JSON.stringify(colleges.slice(0, 2).map((x) => ({ name: x.name, ratio: x.ratio, fact: x.fact }))).slice(0, 1500));
  const release = { version: "2023-08-02", released_at: "2023-08-02", url: OI_CSV, checksum: sha256(file.buf), records: c.colleges };
  await withRun(ctx, "opportunity_insights_data", release, c, async () => {
    const opeid = await idsOf("opeid");
    const out: Record<string, unknown>[] = [];
    const missed: string[] = [];
    for (const x of colleges) {
      let id = x.opeid8 ? opeid.get(x.opeid8) ?? null : null;
      if (id) c.by_opeid++;
      else {
        const m = await matchIn(index, { country: "US", host: null, name: x.name, city: null });
        if (m) {
          id = m.id;
          c[`by_${m.by}`]++;
          if (ctx.dryRun) ctx.log(`oi по названию: ${x.name} → ${m.catalogName}`);
        }
      }
      if (!id) { c.unmatched++; missed.push(`${x.opeid} ${x.name}`); continue; }
      out.push(...toRows(ctx, "institution", id, "opportunity_insights_data", [x.fact], c as { invalid: number }));
    }
    if (missed.length) ctx.log(`oi: не сопоставлено ${missed.length}:`, missed.join("; "));
    c.facts = ctx.dryRun ? out.length : await saveFacts(out);
  });
  return c;
}

async function openDataSet(ctx: Ctx, index: ReturnType<typeof countryIndexes>): Promise<Counters> {
  const c: Counters = { rows: 0, colleges: 0, by_host: 0, by_domain: 0, by_name: 0, unmatched: 0, duplicate: 0, facts: 0, invalid: 0, failed: 0 };
  const file = await obtain(ctx, ODS_XLSX, "OpenDataSet 1.0.xlsx");
  const recs = rowsToRecords(readXlsx(file.buf));
  c.rows = recs.length;
  let colleges = recs.map((r) => odsCollege(r, ODS_REPO)).filter((x): x is OdsCollege => x != null && x.facts.length > 0);
  if (ctx.limit) colleges = colleges.slice(0, ctx.limit);
  c.colleges = colleges.length;
  ctx.log(`ods: ${file.from}; строк ${c.rows}, вузов с фактами ${c.colleges}`);
  if (ctx.dryRun) ctx.log("ods примеры:", JSON.stringify(colleges.slice(0, 1)).slice(0, 1500));
  const release = { version: `git-${ODS_COMMIT.slice(0, 7)}`, released_at: "2025-12-22", url: ODS_REPO, checksum: sha256(file.buf), records: c.colleges };
  await withRun(ctx, "opendataset_us", release, c, async () => {
    const out: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const missed: string[] = [];
    for (const x of colleges) {
      const m = await matchIn(index, { country: "US", host: null, name: x.name, city: null });
      if (!m) { c.unmatched++; missed.push(x.name); continue; }
      if (seen.has(m.id)) { c.duplicate++; continue; }
      seen.add(m.id);
      c[`by_${m.by}`]++;
      if (ctx.dryRun && m.catalogName !== x.name) ctx.log(`ods: ${x.name} → ${m.catalogName}`);
      out.push(...toRows(ctx, "institution", m.id, "opendataset_us", x.facts, c as { invalid: number }));
    }
    if (missed.length) ctx.log(`ods: не сопоставлено ${missed.length}:`, missed.join("; "));
    c.facts = ctx.dryRun ? out.length : await saveFacts(out);
  });
  return c;
}

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const only = (process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? "oi,ods").split(",").map((s) => s.trim());
  const index = countryIndexes();
  const out: Record<string, number> = {};
  const steps: [string, (ctx: Ctx, index: ReturnType<typeof countryIndexes>) => Promise<Counters>][] = [["oi", opportunityInsights], ["ods", openDataSet]];
  for (const [name, step] of steps) {
    if (!only.includes(name)) continue;
    const c = await step(ctx, index);
    ctx.log(name, JSON.stringify(c));
    for (const [k, v] of Object.entries(c)) out[`${name}_${k}`] = v;
  }
  return out;
}
