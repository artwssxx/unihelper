// College Scorecard по направлениям (США): бакалаврские программы каждого вуза, выпуск, медианный доход и долг.
//   curl -L -o fos.zip https://ed-public-download.scorecard.network/downloads/Most-Recent-Cohorts-Field-of-Study_10152026.zip && unzip fos.zip
//   npm run ingest -- scorecard_fos --file=Most-Recent-Cohorts-Field-of-Study.csv [--release=2026-10-15] [--dry-run]
// Вуз — по UNITID, связанному при импорте College Scorecard (institution_ids, namespace ipeds); новых вузов не создаём.

import { createReadStream } from "node:fs";
import { FOS_COLUMNS, fosRow, type ProgramRec } from "@/lib/ingest/programs";
import { csvRecords } from "@/lib/ingest/stream";
import { idsOf } from "@/lib/server/ingest";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<Most-Recent-Cohorts-Field-of-Study.csv>");
  const release = process.argv.find((a) => a.startsWith("--release="))?.split("=")[1] ?? "2026-10-15";
  // Только вузы, уже связанные по IPEDS (4-летние, действующие) — без них программа не к чему привязать.
  const linked = ctx.dryRun ? null : await idsOf("ipeds");
  const recs: ProgramRec[] = [];
  let rows = 0;
  for await (const r of csvRecords(createReadStream(ctx.file, { encoding: "utf8", highWaterMark: 1 << 20 }), FOS_COLUMNS)) {
    rows++;
    const rec = fosRow(r);
    if (!rec || (linked && !linked.has(rec.unitid))) continue;
    recs.push(rec);
    if (ctx.limit && recs.length >= ctx.limit) break;
  }
  ctx.log(`строк: ${rows}, бакалаврских программ у связанных вузов: ${recs.length}`);
  return savePrograms(ctx, recs, {
    source: { id: "college_scorecard", name: "College Scorecard", publisher: "U.S. Department of Education", url: "https://collegescorecard.ed.gov/data/", geography: "US", license: "U.S. Government Work (public domain)", status: "active" },
    release: { version: `field-of-study-${release}`, released_at: release, url: "https://collegescorecard.ed.gov/data/" },
    country: "US",
    idNamespace: "ipeds",
    createMissing: false,
  });
}
