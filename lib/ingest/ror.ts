// ROR (Research Organization Registry, CC0): запись схемы v2 → организация для таблицы institutions.
// Берём только образовательные организации (types содержит "education") со статусом active.

import { hostOf } from "./normalize";

export interface RorName { value: string; types: string[]; lang: string | null }
export interface RorRecord {
  id: string;
  names: RorName[];
  types: string[];
  status: string;
  established: number | null;
  domains?: string[];
  links?: { type: string; value: string }[];
  locations?: { geonames_id?: number; geonames_details?: { country_code?: string; name?: string } }[];
  relationships?: { type: string; id: string; label?: string }[];
  external_ids?: { type: string; all: string[]; preferred: string | null }[];
}

export interface InstitutionRow {
  ror_id: string;
  name: string;
  country_code: string | null;
  city: string | null;
  website: string | null;
  domains: string[];
  types: string[];
  status: string;
  established: number | null;
  parent_ror: string | null;
  source_id: string;
}
export interface AliasRow { alias: string; lang: string | null; kind: "label" | "alias" | "acronym" }
export interface IdRow { namespace: string; value: string }
export interface NormalizedInstitution { row: InstitutionRow; aliases: AliasRow[]; ids: IdRow[] }

/** «https://ror.org/02d439m40» → «02d439m40». */
export const rorShort = (id: string) => id.replace(/^https?:\/\/ror\.org\//, "");

export function rorToInstitution(r: RorRecord): NormalizedInstitution | null {
  if (!r?.id || !Array.isArray(r.types) || !r.types.includes("education") || r.status !== "active") return null;
  const display = r.names.find((n) => n.types.includes("ror_display"))?.value ?? r.names.find((n) => n.types.includes("label"))?.value;
  if (!display) return null;
  const website = r.links?.find((l) => l.type === "website")?.value ?? null;
  const loc = r.locations?.[0]?.geonames_details;
  const domains = [...new Set([...(r.domains ?? []), hostOf(website)].filter((d): d is string => Boolean(d)).map((d) => d.toLowerCase().replace(/^www\./, "")))];
  const aliases: AliasRow[] = [];
  const seen = new Set([display.toLowerCase()]);
  for (const n of r.names) {
    const kind = n.types.includes("acronym") ? "acronym" : n.types.includes("label") ? "label" : n.types.includes("alias") ? "alias" : null;
    if (!kind || seen.has(n.value.toLowerCase()) || n.value.length > 300) continue;
    seen.add(n.value.toLowerCase());
    aliases.push({ alias: n.value, lang: n.lang ?? null, kind });
  }
  const ids: IdRow[] = [];
  for (const e of r.external_ids ?? []) {
    const v = e.preferred ?? e.all?.[0];
    if (v && ["wikidata", "grid", "isni", "fundref"].includes(e.type)) ids.push({ namespace: e.type, value: v });
  }
  const parent = r.relationships?.find((x) => x.type === "parent")?.id ?? null;
  return {
    row: {
      ror_id: rorShort(r.id),
      name: display,
      country_code: loc?.country_code?.toUpperCase() ?? null,
      city: loc?.name ?? null,
      website,
      domains,
      types: r.types,
      status: r.status,
      established: r.established ?? null,
      parent_ror: parent ? rorShort(parent) : null,
      source_id: "ror",
    },
    aliases,
    ids,
  };
}
