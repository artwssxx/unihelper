// Реестр источников из аудита (docs/data-sources/sources_catalog.json) → data_sources.
// Новые источники — со статусом допроверки «pending»; у существующих поля допроверки не трогаем (их меняет админка).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { upsertSources, type SourceRow } from "@/lib/server/ingest";
import type { Ctx } from "./run";

const yn = z.enum(["yes", "no", "unknown"]).catch("unknown");
const sourceSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{2,60}$/),
  name: z.string().min(1).max(300),
  publisher: z.string().max(300).nullish(),
  url: z.string().max(500).nullish(),
  api_url: z.string().max(500).nullish(),
  geography: z.string().max(40).nullish(),
  degree_levels: z.array(z.string()).nullish(),
  data_categories: z.array(z.string()).nullish(),
  file_format: z.string().max(200).nullish(),
  update_frequency: z.string().max(200).nullish(),
  latest_release: z.string().max(200).nullish(),
  coverage: z.string().max(1000).nullish(),
  license: z.string().max(300).nullish(),
  commercial_use: yn,
  redistribution: yn,
  rag_use: yn,
  training_use: yn,
  attribution: z.string().max(500).nullish(),
  auth: z.string().max(300).nullish(),
  rate_limits: z.string().max(300).nullish(),
  cost: z.string().max(300).nullish(),
  reliability: z.string().max(40).nullish(),
  limitations: z.string().max(2000).nullish(),
  ingestion_method: z.string().max(1000).nullish(),
  priority: z.number().int().nullish(),
  status: z.enum(["active", "candidate", "blocked", "paid", "unavailable"]).catch("candidate"),
  http_status: z.number().int().nullish(),
  verification_status: z.enum(["verified", "unverified", "conflicting"]).catch("unverified"),
  review_status: z.enum(["pending", "approved", "flagged"]).catch("pending"),
  review_note: z.string().max(1000).nullish(),
  verified_at: z.string().max(40).nullish(),
});

export async function run(ctx: Ctx) {
  const path = ctx.file ?? join(process.cwd(), "docs/data-sources/sources_catalog.json");
  const arr = JSON.parse(readFileSync(path, "utf8")) as unknown[];
  const c = { records: arr.length, valid: 0, skipped: 0, inserted: 0, updated: 0 };
  const rows: SourceRow[] = [];
  for (const raw of arr) {
    const p = sourceSchema.safeParse(raw);
    if (!p.success) {
      c.skipped++;
      ctx.log("пропуск:", (raw as { id?: string })?.id, p.error.issues.slice(0, 2).map((i) => `${i.path.join(".")} — ${i.message}`).join("; "));
      continue;
    }
    rows.push({ ...p.data, review_status: "pending" } as SourceRow);
  }
  c.valid = rows.length;
  const list = ctx.limit ? rows.slice(0, ctx.limit) : rows;
  if (ctx.dryRun) {
    ctx.log("пример:", JSON.stringify(list[0] ?? null).slice(0, 800));
    return c;
  }
  const r = await upsertSources(list);
  c.inserted = r.inserted;
  c.updated = r.updated;
  return c;
}
