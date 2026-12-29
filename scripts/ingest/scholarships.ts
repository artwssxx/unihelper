// Стипендии из официальных страниц: data/catalog/scholarships/*.json → scholarships + catalog_deadlines + field_evidence.
// Запись без доказательства для суммы, права участия, покрытия или сроков — пропускается с причиной.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { scholarshipFileSchema, scholarshipProblems, scholarshipRows } from "@/lib/ingest/scholarship";
import { ensureSource, finishRun, recordRelease, startRun, upsertScholarship } from "@/lib/server/ingest";
import type { Ctx } from "./run";

export const OFFICIAL_SOURCE = {
  id: "official_pages",
  name: "Официальные страницы программ и стипендий",
  publisher: "правительства, фонды и вузы (по каждой записи — своя ссылка)",
  geography: "global",
  data_categories: ["scholarships", "deadlines", "requirements"],
  file_format: "HTML (ручная выборка с цитатами)",
  update_frequency: "раз в цикл приёма",
  license: "факты с официальных страниц; цитаты короткие, со ссылкой",
  ingestion_method: "data/catalog/scholarships/*.json → scripts/ingest/scholarships.ts",
  priority: 11,
  status: "active",
};

/** --file — папка или один файл (например, только новые записи: data/catalog/scholarships/added.json). */
function inputFiles(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).filter((f) => f.endsWith(".json")).sort().map((f) => join(path, f));
}

export async function run(ctx: Ctx) {
  const files = inputFiles(ctx.file ?? join(process.cwd(), "data/catalog/scholarships"));
  const c = { files: files.length, records: 0, valid: 0, skipped: 0, saved: 0, failed: 0 };
  const items: ReturnType<typeof scholarshipRows>[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    const f = basename(file);
    const arr = JSON.parse(readFileSync(file, "utf8")) as unknown[];
    for (const raw of arr) {
      c.records++;
      const p = scholarshipFileSchema.safeParse(raw);
      const id = (raw as { id?: string })?.id ?? "?";
      if (!p.success) {
        c.skipped++;
        ctx.log(`пропуск ${f}:${id}:`, p.error.issues.slice(0, 3).map((i) => `${i.path.join(".")} — ${i.message}`).join("; "));
        continue;
      }
      const problems = scholarshipProblems(p.data);
      if (problems.length || seen.has(p.data.id)) {
        c.skipped++;
        ctx.log(`пропуск ${f}:${id}:`, seen.has(p.data.id) ? "повтор id" : problems.join("; "));
        continue;
      }
      seen.add(p.data.id);
      c.valid++;
      items.push(scholarshipRows(p.data, OFFICIAL_SOURCE.id));
      if (ctx.limit && c.valid >= ctx.limit) break;
    }
  }
  if (ctx.dryRun) {
    ctx.log("пример:", JSON.stringify(items[0] ?? null).slice(0, 1200));
    return c;
  }
  await ensureSource(OFFICIAL_SOURCE);
  const releaseId = await recordRelease(OFFICIAL_SOURCE.id, { version: `scholarships-${new Date().toISOString().slice(0, 10)}`, released_at: new Date().toISOString(), records: items.length });
  const runId = await startRun(OFFICIAL_SOURCE.id, releaseId);
  for (const it of items) {
    try {
      await upsertScholarship(it.row, it.deadlines, it.evidence.map((e) => ({ ...e, release_id: releaseId })));
      c.saved++;
    } catch (e) {
      c.failed++;
      ctx.log("ошибка:", it.row.id, String(e).slice(0, 200));
    }
  }
  await finishRun(runId, c.failed ? "partial" : "ok", c);
  return c;
}
