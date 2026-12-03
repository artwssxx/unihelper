// Mon Master (Франция): магистратура — места, кандидаты и предложения по последней сессии каждого парcours.
//   curl -o mon_master.json "$B/fr-esr-mon_master/exports/json"   (+ etablissements.json и carto.json — см. frShared.ts)
//   npm run ingest -- mon_master --file=<папка с файлами> [--dry-run]

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { monMasterRows } from "@/lib/ingest/programs";
import { frLookup } from "./frShared";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<папка с mon_master.json, etablissements.json, carto.json>");
  const raw = JSON.parse(readFileSync(join(ctx.file, "mon_master.json"), "utf8")) as Record<string, unknown>[];
  const recs = monMasterRows(raw).slice(0, ctx.limit ?? undefined);
  const last = Math.max(...raw.map((r) => Number(r.session) || 0));
  const fr = frLookup(ctx.file);
  return savePrograms(ctx, recs, {
    source: { id: "mon_master", name: "Mon Master — vœux et réponses en master", publisher: "Ministère de l'Enseignement supérieur et de la Recherche", url: "https://data.enseignementsup-recherche.gouv.fr/explore/dataset/fr-esr-mon_master/", geography: "FR", license: "Licence Ouverte 2.0 (Etalab)", status: "active" },
    release: { version: `sessions-2024-${last}`, released_at: null, url: "https://data.enseignementsup-recherche.gouv.fr/explore/dataset/fr-esr-mon_master/" },
    country: "FR",
    idNamespace: "uai",
    rorOf: fr.rorOf,
    hostOf: fr.hostOf,
    createMissing: true,
  });
}
