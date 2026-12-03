// Факты стран с официальных порталов («все права защищены»: только отдельные факты с цитатой и ссылкой, без выгрузки баз):
// data/catalog/country_facts/*.json (по файлу на регион) → catalog_facts (entity_type = country, entity_id = ISO2).
// Запись без ссылки, без дословной цитаты (≤ 250 символов), с полем не из словаря или с неверным видом значения — пропускается с причиной.
//
//   npm run -s ingest -- country_facts [--dry-run] [--limit=N] [--file=папка|файл.json]

import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { checkCountryFact, countryFactKey, countryFactRow, type CountryFact } from "@/lib/ingest/countryFacts";
import { ensureSource, finishRun, recordRelease, startRun, upsertFacts, type SourceRow } from "@/lib/server/ingest";
import { OFFICIAL_SOURCE } from "./scholarships";
import type { Ctx } from "./run";

function inputFiles(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).filter((f) => f.endsWith(".json")).sort().map((f) => join(path, f));
}

/** Карточка источника для ensureSource: из реестра аудита, official_pages — как у стипендий. */
function sourceCard(id: string, catalog: Map<string, SourceRow>): SourceRow {
  if (id === OFFICIAL_SOURCE.id) return OFFICIAL_SOURCE;
  const card = catalog.get(id);
  if (!card) throw new Error(`источник ${id} не найден в docs/data-sources/sources_catalog.json — используйте official_pages`);
  return { ...card, review_status: "pending" };
}

export async function run(ctx: Ctx) {
  const files = inputFiles(ctx.file ?? join(process.cwd(), "data/catalog/country_facts"));
  const catalog = new Map((JSON.parse(readFileSync(join(process.cwd(), "docs/data-sources/sources_catalog.json"), "utf8")) as SourceRow[]).map((s) => [s.id, s]));
  const c = { files: files.length, records: 0, valid: 0, skipped: 0, duplicates: 0, countries: 0, sources: 0, saved: 0, failed: 0 };
  const facts: CountryFact[] = [];
  const seen = new Set<string>();
  read: for (const file of files) {
    const arr = JSON.parse(readFileSync(file, "utf8")) as unknown[];
    if (!Array.isArray(arr)) throw new Error(`${basename(file)}: нужен JSON-массив фактов`);
    for (const [i, raw] of arr.entries()) {
      c.records++;
      const where = `${basename(file)}#${i}`;
      const r = checkCountryFact(raw);
      if (!r.ok) {
        c.skipped++;
        ctx.log(`пропуск ${where}:`, r.reason);
        continue;
      }
      const key = countryFactKey(r.fact);
      if (seen.has(key)) {
        c.duplicates++;
        ctx.log(`пропуск ${where}: повтор ${key}`);
        continue;
      }
      if (r.fact.source_id !== OFFICIAL_SOURCE.id && !catalog.has(r.fact.source_id)) {
        c.skipped++;
        ctx.log(`пропуск ${where}: источник ${r.fact.source_id} не из реестра (для государственных сайтов вне реестра — official_pages)`);
        continue;
      }
      seen.add(key);
      facts.push(r.fact);
      c.valid++;
      if (ctx.limit && c.valid >= ctx.limit) break read;
    }
  }

  const byCountry = new Map<string, string[]>();
  for (const f of facts) byCountry.set(f.country, [...(byCountry.get(f.country) ?? []), f.field]);
  const bySource = new Map<string, CountryFact[]>();
  for (const f of facts) bySource.set(f.source_id, [...(bySource.get(f.source_id) ?? []), f]);
  c.countries = byCountry.size;
  c.sources = bySource.size;
  for (const [country, fields] of byCountry) ctx.log(`${country}: ${fields.length} — ${[...new Set(fields)].join(", ")}`);

  if (ctx.dryRun) {
    ctx.log("пример:", JSON.stringify(facts[0] ? countryFactRow(facts[0]) : null).slice(0, 1200));
    return c;
  }

  const version = `country-facts-${new Date().toISOString().slice(0, 10)}`;
  for (const [sourceId, list] of bySource) {
    await ensureSource(sourceCard(sourceId, catalog));
    const releaseId = await recordRelease(sourceId, { version, released_at: new Date().toISOString(), records: list.length });
    const runId = await startRun(sourceId, releaseId);
    const sc = { facts: list.length, saved: 0, failed: 0 };
    try {
      sc.saved = await upsertFacts(list.map(countryFactRow));
      c.saved += sc.saved;
      await finishRun(runId, "ok", sc);
    } catch (e) {
      sc.failed = list.length;
      c.failed += list.length;
      ctx.log("ошибка:", sourceId, String(e).slice(0, 300));
      await finishRun(runId, "failed", sc, String(e).slice(0, 500));
    }
  }
  return c;
}
