// ROR: образовательные организации мира (CC0). Файл — JSON из дампа на Zenodo:
//   curl -L -o ror.zip "https://zenodo.org/api/records/24378467/files/v2.16-2026-11-19-ror-data.zip/content" && unzip ror.zip
//   node --conditions=react-server --import tsx scripts/ingest/run.ts ror --file=v2.16-2026-11-19-ror-data.json

import { createReadStream } from "node:fs";
import { basename } from "node:path";
import { rorToInstitution, type NormalizedInstitution, type RorRecord } from "@/lib/ingest/ror";
import { splitJsonArray } from "@/lib/ingest/stream";
import { ensureSource, finishRun, recordRelease, startRun, updateReleaseCount, upsertInstitutions } from "@/lib/server/ingest";
import type { Ctx } from "./run";

export const ROR_SOURCE = {
  id: "ror",
  name: "Research Organization Registry (ROR)",
  publisher: "Research Organization Registry",
  url: "https://ror.org/",
  api_url: "https://api.ror.org/v2/organizations",
  geography: "global",
  data_categories: ["institutions"],
  file_format: "JSON/CSV (zip)",
  update_frequency: "ежемесячно",
  license: "CC0 1.0",
  commercial_use: "yes",
  redistribution: "yes",
  rag_use: "yes",
  training_use: "yes",
  ingestion_method: "дамп с Zenodo → scripts/ingest/ror.ts",
  priority: 1,
  status: "active",
};

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<путь к JSON дампа ROR>");
  const m = basename(ctx.file).match(/v(\d+\.\d+)-(\d{4}-\d{2}-\d{2})/);
  const version = m ? `v${m[1]}` : basename(ctx.file);
  const releasedAt = m ? m[2] : null;
  const c = { records: 0, education_active: 0, upserted: 0, aliases: 0, ids: 0, batches_failed: 0 };
  let runId: string | null = null;
  let releaseId: string | null = null;
  if (!ctx.dryRun) {
    await ensureSource(ROR_SOURCE);
    releaseId = await recordRelease("ror", { version, released_at: releasedAt, url: "https://zenodo.org/records/24378467" });
    runId = await startRun("ror", releaseId);
  }
  const verifiedAt = new Date().toISOString();
  let batch: NormalizedInstitution[] = [];
  let firstError: string | null = null;
  const flush = async () => {
    if (!batch.length) return;
    const b = batch;
    batch = [];
    if (ctx.dryRun) return;
    try {
      const map = await upsertInstitutions(b, verifiedAt);
      c.upserted += map.size;
      c.aliases += b.reduce((s, x) => s + x.aliases.length, 0);
      c.ids += b.reduce((s, x) => s + x.ids.length + 1, 0);
    } catch (e) {
      c.batches_failed++;
      firstError ??= String(e).slice(0, 500);
      ctx.log("ошибка пачки:", String(e).slice(0, 200));
    }
    if (c.upserted % 5000 < 500) ctx.log(`сохранено ${c.upserted}`);
  };
  try {
    const stream = createReadStream(ctx.file, { encoding: "utf8", highWaterMark: 1 << 20 });
    for await (const text of splitJsonArray(stream)) {
      c.records++;
      const n = rorToInstitution(JSON.parse(text) as RorRecord);
      if (!n) continue;
      c.education_active++;
      if (ctx.dryRun && c.education_active <= 2) ctx.log("пример:", JSON.stringify(n).slice(0, 600));
      batch.push(n);
      if (batch.length >= 500) await flush();
      if (ctx.limit && c.education_active >= ctx.limit) break;
    }
    await flush();
    if (runId) {
      await updateReleaseCount(releaseId!, c.education_active);
      await finishRun(runId, c.batches_failed ? "partial" : "ok", c, firstError);
    }
  } catch (e) {
    if (runId) await finishRun(runId, "failed", c, String(e).slice(0, 500));
    throw e;
  }
  return c;
}
