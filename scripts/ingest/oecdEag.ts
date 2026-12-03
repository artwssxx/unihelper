// OECD Education at a Glance — только через SDMX API (sdmx.oecd.org); страницы oecd.org за Cloudflare не обходим.
//   npm run ingest -- oecd_eag [--file=<папка с attainment.csv>] [--dry-run]
// Факты стран (entity_type country, ISO2): tertiary_attainment — доля 25–64-летних с высшим образованием (ISCED 5–8),
// последний год в API (DSD_EAG_LSO_EA@DF_LSO_NEAC_DISTR_EA). Плата за обучение (индикатор C5) в SDMX API отсутствует —
// tuition_public_bachelor не загружается. Условия OECD прочитать не удалось (страница отвечает 403) — см. limitations.

import { attainmentFacts, attainmentUrl, ATTAIN_EXPLORER } from "@/lib/ingest/oecdEag";
import { csvRecords } from "@/lib/ingest/stream";
import { ensureSource, finishRun, recordRelease, startRun, updateReleaseCount } from "@/lib/server/ingest";
import { chunksOf, obtain, saveFacts, sha256, toRows } from "./openDataCommon";
import type { Ctx } from "./run";

const SOURCE = {
  id: "oecd_eag", name: "OECD Education at a Glance", publisher: "OECD",
  url: "https://www.oecd.org/en/topics/sub-issues/education-at-a-glance.html", api_url: "https://sdmx.oecd.org/public/rest/dataflow/OECD.EDU.IMEP/all/latest",
  geography: "global", data_categories: ["outcomes"], file_format: "SDMX CSV (API)",
  license: "Не подтверждена: страница условий oecd.org отвечает 403 (Cloudflare)",
  limitations: "Условия использования OECD не подтверждены (403); данные взяты только из SDMX API. Плата за обучение (C5) в API отсутствует. Статистика по странам, не по вузам.",
  status: "candidate",
};

export async function run(ctx: Ctx): Promise<Record<string, number>> {
  const c = { rows: 0, countries: 0, facts: 0, invalid: 0, failed: 0 };
  const url = attainmentUrl(2015);
  // Файл сохраняется под именем attainment.csv (при запуске с --file); иначе — запрос к API.
  const file = await obtain(ctx, url, "attainment.csv");
  const rows: Record<string, string>[] = [];
  for await (const r of csvRecords(chunksOf(file.buf.toString("utf8")))) rows.push(r);
  c.rows = rows.length;
  if (!rows.length || !("OBS_VALUE" in rows[0])) throw new Error(`OECD: ответ не похож на SDMX CSV (${file.from})`);
  const facts = attainmentFacts(rows, ATTAIN_EXPLORER);
  c.countries = facts.length;
  const out = facts.flatMap((f) => toRows(ctx, "country", f.country, "oecd_eag", [f.fact], c));
  ctx.log(`oecd: ${file.from}; строк ${c.rows}, стран ${c.countries}`);
  if (ctx.dryRun) {
    ctx.log("oecd примеры:", JSON.stringify(out.slice(0, 3)).slice(0, 1500));
    ctx.log("oecd все:", facts.map((f) => `${f.country} ${f.fact.value} (${f.fact.as_of})`).join(", "));
    c.facts = out.length;
    return c;
  }
  await ensureSource(SOURCE);
  const years = [...new Set(facts.map((f) => f.fact.as_of))].sort();
  const releaseId = await recordRelease("oecd_eag", { version: `DF_LSO_NEAC_DISTR_EA ${years.at(-1) ?? ""}`.trim(), released_at: null, url, checksum: sha256(file.buf), records: out.length });
  const runId = await startRun("oecd_eag", releaseId);
  try {
    c.facts = await saveFacts(out);
    await updateReleaseCount(releaseId, c.facts);
    await finishRun(runId, c.invalid ? "partial" : "ok", c);
  } catch (e) {
    await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
