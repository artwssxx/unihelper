// DegreeAtlas (degreeatlas.org, REST /api/v1, OpenAPI 3.1 — бета по ключу): программы вузов Великобритании из набора Discover Uni
// (HESA, CC BY 4.0), которые DegreeAtlas отдаёт по каждому вузу. У каждого значения — свой набор и лицензия (блок `sources`);
// берём только открытые лицензии. Австралию (CRICOS) и США (Scorecard/IPEDS) не берём — они уже загружены из первоисточников.
// Чистые функции: разбор ответа (форма описана в OpenAPI словами, поэтому читаем терпимо к именам полей), лицензия, уровень.

import type { DegreeLevel, ProgramRec } from "./programs";

export const DA_SOURCE = "degreeatlas";
export const DA_API = "https://degreeatlas.org/api/v1";

/** Наборы DegreeAtlas, которые берём (id набора → страна). Остальные (cricos, scorecard, ipeds …) — из первоисточников. */
export const DA_DATASETS: Record<string, string> = { "uk-discover-uni-kis": "GB" };

export type DaSource = { id: string; dataset: string | null; publisher: string | null; licence: string | null; licence_url: string | null; attribution: string | null; year: string | null };
export type DaItem = { id: string; title: string; qualification: string | null; source: string | null; year: string | null; page: string | null };

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const pick = (o: Record<string, unknown>, keys: string[]) => keys.map((k) => str(o[k])).find(Boolean) ?? null;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Блок `sources` ответа: объект «id → описание» или массив описаний с полем id. */
export function daSources(body: unknown): Map<string, DaSource> {
  const out = new Map<string, DaSource>();
  const raw = obj(body)?.sources;
  const entries: [string, Record<string, unknown>][] = Array.isArray(raw)
    ? raw.map((s) => obj(s)).filter((s): s is Record<string, unknown> => Boolean(s && str(s.id))).map((s) => [str(s.id)!, s])
    : Object.entries(obj(raw) ?? {}).map(([k, v]) => [k, obj(v) ?? {}]);
  for (const [id, s] of entries) {
    const lic = obj(s.licence) ?? obj(s.license);
    out.set(id, {
      id,
      dataset: pick(s, ["dataset", "name", "title"]),
      publisher: pick(s, ["publisher"]),
      licence: (lic ? pick(lic, ["name", "title", "id", "spdx"]) : null) ?? pick(s, ["licence", "license", "licence_name", "license_name"]),
      licence_url: (lic ? pick(lic, ["url", "href"]) : null) ?? pick(s, ["licence_url", "license_url"]),
      attribution: pick(s, ["attribution", "attribution_text"]),
      year: pick(s, ["year", "vintage", "release_year"]),
    });
  }
  return out;
}

/** Открытая лицензия, допускающая коммерческое использование и переработку: CC0, CC BY, OGL, Licence Ouverte, общественное достояние. */
export function openLicence(licence: string | null | undefined): boolean {
  const l = (licence ?? "").trim();
  if (!l || /\b(NC|ND|SA)\b|non-?commercial|no-?deriv|share-?alike|all rights reserved|proprietary|unknown|not (yet )?confirmed/i.test(l)) return false;
  return /\bCC0\b|public domain|\bCC[- ]BY\b|creative commons attribution|open government licen[cs]e|\bOGL\b|licence ouverte|open licen[cs]e/i.test(l);
}

/** Элементы списка программ вуза: массив в items / programs / courses / data / results. */
export function daItems(body: unknown): DaItem[] {
  const b = obj(body) ?? {};
  const arr = [b.items, b.programs, b.courses, b.data, b.results].find(Array.isArray) as unknown[] | undefined;
  const out: DaItem[] = [];
  for (const x of arr ?? []) {
    const o = obj(x);
    if (!o) continue;
    const page = pick(o, ["page", "url", "page_url", "href", "path"]);
    const id = pick(o, ["id", "key", "course_key"]) ?? (page ? page.replace(/\/+$/, "").split("/").pop() ?? null : null);
    const title = pick(o, ["title", "name", "course_title"]);
    if (!id || !title) continue;
    const src = o.source ?? o.dataset ?? o.dataset_id;
    out.push({
      id,
      title,
      qualification: pick(o, ["qualification", "credential", "award", "qualification_title"]),
      source: str(src) ?? (obj(src) ? pick(obj(src)!, ["id", "dataset"]) : null),
      year: pick(o, ["year", "vintage"]),
      page,
    });
  }
  return out;
}

/**
 * Уровень по квалификации Discover Uni (все курсы — бакалаврский вход после школы): BA/BSc/LLB/MBBS… — бакалавриат;
 * интегрированная магистратура (MEng, MSci, MPharm…) — тоже вход после школы, уровень «бакалавриат» с пометкой;
 * Foundation degree, HND/HNC, CertHE/DipHE — «другое».
 */
export function ukLevel(q: string | null | undefined): { level: DegreeLevel; integrated: boolean } | null {
  const s = (q ?? "").trim();
  if (!s) return null;
  if (/foundation degree|\bFd[A-Z]|\bHN[CD]\b|higher national|cert ?HE|certificate of higher|dip ?HE|diploma of higher|foundation (year|certificate)/i.test(s)) return { level: "other", integrated: false };
  if (/^M(Eng|Sci|Chem|Phys|Math|Maths|Pharm|Arch|Comp|Geol|Biol|Biochem|Des|Art|Plan|Ost|Chiro|Nurs|Mus|ESci|Env|Ocean|Geog|Eng)\b|integrated master/i.test(s)) return { level: "bachelor", integrated: true };
  if (/^(B[A-Z][A-Za-z]*|LLB|MB ?Ch ?B|MB ?B ?S|BM ?B ?S|BDS|BVSc|BVetMed)\b|^MA \(?Hons\b|bachelor|honours degree|degree apprenticeship/i.test(s)) return { level: "bachelor", integrated: false };
  return null;
}

/** Программа из элемента списка: только наборы DA_DATASETS с открытой лицензией. Причина отказа — для счётчиков. */
export function daProgram(
  item: DaItem,
  inst: { ror: string; name: string },
  sources: Map<string, DaSource>,
): { rec: ProgramRec } | { skip: "dataset" | "licence" | "level" } {
  const country = item.source ? DA_DATASETS[item.source] : undefined;
  if (!country) return { skip: "dataset" };
  const src = sources.get(item.source!);
  if (!openLicence(src?.licence)) return { skip: "licence" };
  const lv = ukLevel(item.qualification);
  if (!lv) return { skip: "level" };
  const name = item.title.replace(/\s+/g, " ").trim().slice(0, 300);
  return {
    rec: {
      // ID вуза в DegreeAtlas — «da.ror.<ROR>» (institution_ids, namespace degreeatlas).
      instKey: `da.ror.${inst.ror}`,
      instName: inst.name,
      city: null,
      host: null,
      row: {
        external_key: `${DA_SOURCE}:${item.id}`,
        source_id: DA_SOURCE,
        institution_name: inst.name,
        country_code: country,
        city: null,
        name,
        degree_level: lv.level,
        field: null,
        languages: country === "GB" ? ["en"] : [],
        duration_months: null,
        study_mode: null,
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: null,
        extra: {
          qualification: item.qualification,
          integrated_master: lv.integrated || undefined,
          dataset: item.source,
          dataset_name: src?.dataset ?? null,
          publisher: src?.publisher ?? null,
          license: src?.licence ?? null,
          license_url: src?.licence_url ?? null,
          attribution: src?.attribution ?? null,
          year: item.year ?? src?.year ?? null,
          via: "DegreeAtlas API v1",
          page: item.page ? (/^https?:\/\//.test(item.page) ? item.page : `https://degreeatlas.org${item.page.startsWith("/") ? "" : "/"}${item.page}`) : null,
        },
      },
    },
  };
}
