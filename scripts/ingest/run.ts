// Импорт внешних данных в каталог (миграция 0024): fetch → parse → normalize → validate → upsert → report.
//
//   node --conditions=react-server --import tsx scripts/ingest/run.ts <источник> [--dry-run] [--limit=N] [--file=путь]
//
// Источники: sources (реестр из docs/data-sources/sources_catalog.json), ror (дамп ROR JSON), scorecard (College Scorecard CSV),
// scholarships (data/catalog/scholarships/*.json), parcoursup и mon_master (Франция), cricos (Австралия),
// scorecard_fos (программы вузов США). --dry-run ничего не пишет в базу, только считает и показывает примеры.
// Ключи — из .env.local (service role используется только через lib/server). Файлы выгрузок не коммитятся.

import { readFileSync } from "node:fs";
import { join } from "node:path";

for (const line of readFileSync(join(process.cwd(), ".env.local"), "utf8").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0 && !line.startsWith("#")) process.env[line.slice(0, i).trim()] ??= line.slice(i + 1).trim();
}

export interface Ctx {
  dryRun: boolean;
  limit: number | null;
  file: string | null;
  log: (...a: unknown[]) => void;
}

const ADAPTERS: Record<string, () => Promise<{ run: (ctx: Ctx) => Promise<Record<string, number>> }>> = {
  sources: () => import("./sources"),
  ror: () => import("./ror"),
  scorecard: () => import("./scorecard"),
  scholarships: () => import("./scholarships"),
  parcoursup: () => import("./parcoursup"),
  mon_master: () => import("./monmaster"),
  cricos: () => import("./cricos"),
  scorecard_fos: () => import("./scorecardFos"),
  // Источники-кандидаты аудита (факты — catalog_facts, программы — catalog_programs).
  kr_academyinfo: () => import("./krAcademyinfo"),
  degreeatlas: () => import("./degreeatlas"),
  pl_radon: () => import("./plRadon"),
  nl_duo: () => import("./nlDuo"),
  studyinfo: () => import("./studyinfo"),
  it_ustat: () => import("./itUstat"),
  es_ruct: () => import("./esRuct"),
  erasmus_mundus: () => import("./erasmusMundus"),
  onisep: () => import("./onisep"),
  open_institutions: () => import("./openInstitutions"),
  recognition: () => import("./recognition"),
  oecd_eag: () => import("./oecdEag"),
  us_research: () => import("./usResearch"),
  country_facts: () => import("./countryFacts"),
  // Источники владельца (Узбекистан, Центральная Азия, Европа, Азия): часть — флагом --part=<id>.
  uzbekistan: () => import("./uzbekistan"),
  central_asia: () => import("./centralAsia"),
  europe_registers: () => import("./europeRegisters"),
  europe_national: () => import("./europeNational"),
  asia_open: () => import("./asiaOpen"),
};

async function main() {
  const [source, ...flags] = process.argv.slice(2);
  const flag = (name: string) => flags.find((f) => f.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? null;
  if (!source || !ADAPTERS[source]) {
    console.error(`Источник: ${Object.keys(ADAPTERS).join(" | ")}`);
    process.exit(1);
  }
  const ctx: Ctx = {
    dryRun: flags.includes("--dry-run"),
    limit: flag("limit") ? Number(flag("limit")) : null,
    file: flag("file"),
    log: (...a) => console.log(`[${source}]`, ...a),
  };
  const t0 = Date.now();
  const counters = await (await ADAPTERS[source]()).run(ctx);
  ctx.log(ctx.dryRun ? "DRY RUN — в базу ничего не записано" : "готово", JSON.stringify(counters), `${Math.round((Date.now() - t0) / 1000)} с`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
