// Parcoursup (Франция): программы бакалавриата, BUT, инженерные школы и школы бизнеса со статистикой приёма сессии.
//   curl -o parcoursup-2025.json "$B/fr-esr-parcoursup/exports/json"   (+ etablissements.json и carto.json — см. frShared.ts)
//   npm run ingest -- parcoursup --file=<папка с файлами> [--dry-run]

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parcoursupRow, type ProgramRec } from "@/lib/ingest/programs";
import { frLookup } from "./frShared";
import { savePrograms } from "./programsCommon";
import type { Ctx } from "./run";

export async function run(ctx: Ctx) {
  if (!ctx.file) throw new Error("--file=<папка с parcoursup-2025.json, etablissements.json, carto.json>");
  const raw = JSON.parse(readFileSync(join(ctx.file, "parcoursup-2025.json"), "utf8")) as Record<string, unknown>[];
  const recs = raw.map(parcoursupRow).filter((r): r is ProgramRec => r != null).slice(0, ctx.limit ?? undefined);
  const session = String(raw[0]?.session ?? "2025");
  const fr = frLookup(ctx.file);
  return savePrograms(ctx, recs, {
    source: { id: "parcoursup", name: "Parcoursup — vœux et réponses des établissements", publisher: "Ministère de l'Enseignement supérieur et de la Recherche", url: "https://data.enseignementsup-recherche.gouv.fr/explore/dataset/fr-esr-parcoursup/", geography: "FR", license: "Licence Ouverte 2.0 (Etalab)", status: "active" },
    release: { version: `session-${session}`, released_at: null, url: "https://data.enseignementsup-recherche.gouv.fr/explore/dataset/fr-esr-parcoursup/" },
    country: "FR",
    idNamespace: "uai",
    rorOf: fr.rorOf,
    hostOf: fr.hostOf,
    createMissing: true,
  });
}
