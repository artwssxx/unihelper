// Общее для Франции: официальный справочник вузов (UAI/Paysage → ROR) и картография Parcoursup (UAI → сайт, Paysage).
//   B=https://data.enseignementsup-recherche.gouv.fr/api/explore/v2.1/catalog/datasets
//   curl -o etablissements.json "$B/fr-esr-principaux-etablissements-enseignement-superieur/exports/json"
//   curl -o carto.json "$B/fr-esr-cartographie_formations_parcoursup/exports/json?select=annee,etab_uai,etab_nom,etab_url,commune,etablissement_id_paysage&where=annee%3D%272025%27"
// Лицензия наборов ESR — Licence Ouverte 2.0 (Etalab).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hostOf } from "@/lib/ingest/normalize";
import { frRorIndex, type ProgramRec } from "@/lib/ingest/programs";

export function frLookup(dir: string) {
  const etabs = JSON.parse(readFileSync(join(dir, "etablissements.json"), "utf8")) as Record<string, unknown>[];
  const { byUai, byPaysage } = frRorIndex(etabs);
  const carto = new Map<string, { url: string | null; paysage: string | null }>();
  const cf = join(dir, "carto.json");
  if (existsSync(cf)) {
    for (const r of JSON.parse(readFileSync(cf, "utf8")) as Record<string, unknown>[]) {
      const uai = String(r.etab_uai ?? "").toUpperCase();
      if (uai && !carto.has(uai)) carto.set(uai, { url: typeof r.etab_url === "string" ? r.etab_url : null, paysage: typeof r.etablissement_id_paysage === "string" ? r.etablissement_id_paysage : null });
    }
  }
  return {
    rorOf: (r: ProgramRec) => byUai.get(r.instKey) ?? (carto.get(r.instKey)?.paysage ? byPaysage.get(carto.get(r.instKey)!.paysage!) ?? null : null),
    hostOf: (r: ProgramRec) => hostOf(carto.get(r.instKey)?.url ?? null),
  };
}
