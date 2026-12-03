// Erasmus Mundus Joint Masters → catalog_programs. Список текущих программ — каталог EACEA (страницы списка: название,
// сайт консорциума, ссылка на проект), консорциум — карточка проекта в Erasmus+ Project Results (координатор, партнёры,
// страны, сроки финансирования), направления и длительность — RSS каталога (там последние 30 программ).
// Стипендия EMJM — общий факт программы со ссылкой на официальную страницу ЕС; сумм на ней нет — сумм не пишем.
// Контент ЕС — CC BY 4.0 (Commission legal notice; решение 2011/833/EU). Чистые функции; запись — scripts/ingest/erasmusMundus.ts.

import { hostOf } from "./normalize";
import type { ProgramRec } from "./programs";

export const EM_CATALOGUE_URL = "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en";
export const EM_RSS_URL = "https://www.eacea.ec.europa.eu/node/253/rss_en";
export const EM_PRP_SEARCH = "https://ec.europa.eu/programmes/service/search/project/search";
export const EM_PRP_DETAILS = "https://erasmus-plus.ec.europa.eu/projects/search/details/";
export const EM_PAGE_URL = "https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters";

const EU_LICENSE = "CC BY 4.0 (Commission legal notice, commission.europa.eu/legal-notice_en; Commission Decision 2011/833/EU on reuse)";
export const EM_SOURCES = {
  catalogue: {
    id: "eacea_erasmus_mundus_catalogue",
    name: "Erasmus Mundus Catalogue (EACEA)",
    publisher: "European Education and Culture Executive Agency (EACEA)",
    url: EM_CATALOGUE_URL,
    api_url: EM_RSS_URL,
    geography: "EU",
    license: EU_LICENSE,
    attribution: "© European Union, 1995-2026 — EACEA Erasmus Mundus Catalogue and Erasmus+ Project Results Platform; CC BY 4.0; изменено: отобраны и переведены поля",
    limitations: "Сроки, требования и наличие стипендии — на сайте каждого консорциума; не у всех программ каталога есть стипендии Erasmus Mundus.",
    status: "active",
  },
  page: {
    id: "erasmus_mundus",
    name: "Erasmus Mundus Joint Masters (Erasmus+ portal)",
    publisher: "European Commission",
    url: EM_PAGE_URL,
    geography: "EU",
    license: EU_LICENSE,
    attribution: "© European Union, 1995-2026; CC BY 4.0; indicate changes",
    status: "active",
  },
} as const;

/** Дословные цитаты официальных страниц ЕС (≤ 250 символов) — основание для extra.scholarship. */
export const EM_QUOTES = {
  scholarship: "Masters may also offer full scholarships to the best-ranked students worldwide. Scholarships cover your participation costs and contribute to travel, visa, a living allowance",
  caveat: "While many programs offer Erasmus Mundus scholarships, some do not, as they may be reaching the end of their funding period or have been granted a temporary use of the Erasmus Mundus name after funding.",
  apply: "In most cases, you should submit your application between October and January for courses starting the following academic year.",
} as const;

export const EM_APPLY_NOTE =
  "Заявку подают напрямую в консорциум программы на его сайте; обычно с октября по январь на следующий учебный год. Стипендия Erasmus Mundus — для лучших кандидатов, не у всех программ.";

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

const text = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export interface EmCard {
  title: string;
  url: string | null;
  acronym: string | null;
  /** Номер проекта Erasmus+ (101325739 или 610581-EPP-1-2019-1-BE-EPPKA1-JMD-MOB). */
  project: string | null;
  projectUrl: string | null;
}

/** Номер проекта из ссылки «Project overview» (Erasmus+ Project Results или портал Funding & Tenders). */
export function projectOf(href: string): string | null {
  return /projects\/search\/details\/([0-9A-Za-z-]+)/.exec(href)?.[1] ?? /projects-details\/\d+\/(\d+)\//.exec(href)?.[1] ?? null;
}

/** Карточки программ на странице списка каталога. */
export function parseCatalogueCards(html: string): EmCard[] {
  const out: EmCard[] = [];
  for (const m of html.matchAll(/<article\s+class="ecl-card"\s*>([\s\S]*?)<\/article>/g)) {
    const a = m[1];
    const t = /<a\s+href="([^"]*)"[^>]*data-ecl-title-link\s*>\s*<span\s+class="ecl-link__label">([\s\S]*?)<\/span>/.exec(a);
    if (!t) continue;
    const title = text(t[2]);
    if (!title) continue;
    const desc = /ecl-content-block__description">([\s\S]*?)<\/div>/.exec(a)?.[1] ?? "";
    const href = /<a\s+href="([^"]+)"/.exec(desc)?.[1] ?? null;
    const before = text(desc.split(/<br\s*\/?>/i)[0] ?? "");
    const acronym = /^(.+?)\s*-\s*project overview/i.exec(before)?.[1]?.trim() || null;
    const url = decodeEntities(t[1]).trim();
    out.push({
      title,
      url: /^https?:\/\//i.test(url) ? url : null,
      acronym,
      project: href ? projectOf(decodeEntities(href)) : null,
      projectUrl: href ? decodeEntities(href) : null,
    });
  }
  return out;
}

/** «Projects (189)» и «Showing results 20 to 40» — проверка, что сервер отдал нужную страницу без фильтров. */
export function catalogueRange(html: string): { total: number | null; from: number | null; to: number | null } {
  const plain = text(html.slice(Math.max(0, html.indexOf("Clear filters"))).slice(0, 6000));
  const total = /Projects \((\d+)\)/.exec(plain);
  const r = /Showing results (\d+) to (\d+)/.exec(plain);
  return { total: total ? Number(total[1]) : null, from: r ? Number(r[1]) : null, to: r ? Number(r[2]) : null };
}

export interface EmRssItem {
  title: string;
  link: string | null;
  node: string | null;
  project: string | null;
  fields: string[];
  ects: string | null;
  years: number[];
  universities: string[];
}

/** RSS каталога: направления (Studies), длительность (ECTS Duration), годы отбора, вузы консорциума. */
export function parseRss(xml: string): EmRssItem[] {
  const out: EmRssItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const tag = (name: string) => {
      const r = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(it);
      return r ? decodeEntities(r[1]).trim() : null;
    };
    const cats = [...it.matchAll(/<category domain="([^"]*)">([^<]*)<\/category>/g)].map((c) => [decodeEntities(c[1]), decodeEntities(c[2]).trim()] as const);
    const of = (d: string) => cats.filter(([k]) => k === d).map(([, v]) => v).filter(Boolean);
    const title = tag("title");
    if (!title) continue;
    const desc = tag("description") ?? "";
    out.push({
      title,
      link: tag("link"),
      node: /node\/(\d+)/.exec(tag("atom:id") ?? "")?.[1] ?? null,
      project: projectOf(decodeEntities(desc)),
      fields: of("Studies"),
      ects: of("ECTS Duration")[0] ?? null,
      years: of("Years for EMJMD").map(Number).filter((n) => n > 2000).sort((a, b) => a - b),
      universities: of("EMJMD Universities"),
    });
  }
  return out;
}

/** Направление каталога → подпись: «Information Science and Engineering (ENG)» → «Information Science and Engineering». */
const FIELD_FIX: Record<string, string> = {
  AI: "Artificial Intelligence", FOOD: "Food", MECH: "Mechanics", NUCL: "Nuclear", QUANTIC: "Quantum", SPACE: "Space", WATER: "Water",
  "Agro (AGR)": "Agriculture", "Geo (GEO)": "Geography", "Med (MED)": "Medicine", "Psycology (PSY)": "Psychology",
};
export function emField(labels: string[]): string | null {
  const out = [...new Set(labels.map((l) => FIELD_FIX[l] ?? l.replace(/\s*\([A-Z]{2,4}\)\s*$/, "").trim()).filter(Boolean))];
  return out.length ? out.join(", ").slice(0, 200) : null;
}

/** «24 months / 120 ECTS» → { months: 24, ects: 120 }. */
export function emDuration(s: string | null): { months: number | null; ects: number | null } {
  const m = /(\d+)\s*months?/i.exec(s ?? "");
  const e = /(\d+)\s*ECTS/i.exec(s ?? "");
  return { months: m ? Number(m[1]) : null, ects: e ? Number(e[1]) : null };
}

export interface EmOrg {
  name: string;
  country: string | null;
  city: string | null;
  website: string | null;
  pic: string | null;
}
export interface EmProject {
  number: string;
  title: string | null;
  coordinator: EmOrg | null;
  partners: EmOrg[];
  countries: string[];
  callYear: number | null;
  start: string | null;
  end: string | null;
  status: string | null;
}

const city = (s: unknown) =>
  typeof s === "string" && s.trim() ? s.trim().toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase()).slice(0, 120) : null;
/** Коды стран ЕС → ISO 3166-1: в документах ЕС Греция — EL, Великобритания — UK. */
const EU_ISO: Record<string, string> = { EL: "GR", UK: "GB" };
export const iso2 = (s: unknown) => {
  const v = typeof s === "string" ? s.trim().toUpperCase() : "";
  return /^[A-Z]{2}$/.test(v) ? EU_ISO[v] ?? v : null;
};

const LEGAL = /\b(GMBH|AB|OY|SRL|SPA|S\.?R\.?L|SR|ASBL|VZW|EV|E\.V|LTD|LIMITED|INC|CRL|SA|NV|BV|AISBL|FOUNDATION)\b\.?/gi;
const ROMAN: Record<string, string> = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12", XIII: "13" };

/**
 * Варианты названия организации ЕС для поиска в каталоге: части через «/», без правовой формы (GMBH, OY…),
 * немецкие AE/OE/UE → A/O/U (UNIVERSITAET → Universität), римские номера → цифры (RENNES II → Rennes 2).
 */
export function altNames(name: string): string[] {
  const out = new Set<string>();
  const add = (s: string) => {
    const t = s.replace(/\s+/g, " ").trim();
    if (t.length > 2) out.add(t);
  };
  const parts = [name, ...name.split(/\s*\/\s*/)];
  for (const p of parts) {
    add(p);
    const noLegal = p.replace(LEGAL, " ");
    add(noLegal);
    add(noLegal.replace(/AE/g, "A").replace(/OE/g, "O").replace(/UE/g, "U"));
    add(noLegal.replace(/\b([IVX]{1,4})\b/g, (m) => ROMAN[m] ?? m));
  }
  return [...out];
}

/** Ключ названия без учёта порядка слов: «UNIVERSITE LYON 1 CLAUDE BERNARD» = «Université Claude Bernard Lyon 1». */
export const tokenKey = (normalized: string) => normalized.split(" ").filter(Boolean).sort().join(" ");

/** Из вузов с общим сайтом — тот, у кого сайт — корень домена (университет, а не его институт на подпапке). */
export function rootSiteOf<T extends { id: string; website: string | null }>(cands: T[], host: string): string | null {
  const root = cands.filter((c) => {
    const w = (c.website ?? "").trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\d?\./, "");
    return w.replace(/\/+$/, "") === host;
  });
  return root.length === 1 ? root[0].id : null;
}

function org(o: Record<string, unknown> | null | undefined): EmOrg | null {
  const name = typeof o?.organisationName === "string" ? o.organisationName.replace(/\s+/g, " ").trim() : "";
  if (!o || !name) return null;
  const site = typeof o.organisationWebsite === "string" && o.organisationWebsite.trim() ? o.organisationWebsite.trim() : null;
  return {
    name,
    country: iso2(o.organisationCountry),
    city: city(o.organisationCity),
    website: site ? (/^https?:\/\//i.test(site) ? site : `https://${site}`) : null,
    pic: typeof o.organisationPIC === "string" && /^\d{6,12}$/.test(o.organisationPIC) ? o.organisationPIC : null,
  };
}

/** Ответ поиска Erasmus+ Project Results → проект с этим номером (только точное совпадение номера). */
export function prpProject(json: unknown, number: string): EmProject | null {
  const docs = (json as { projectDocuments?: Record<string, unknown>[] } | null)?.projectDocuments ?? [];
  const p = docs.find((d) => d.projectName === number);
  if (!p) return null;
  const orgs = (Array.isArray(p.organisations) ? p.organisations : []) as Record<string, unknown>[];
  const coordinator = org((p.coordinator as Record<string, unknown>) ?? orgs.find((o) => o.organisationRole === "coordinator"));
  const partners = orgs.filter((o) => o.organisationRole !== "coordinator").map(org).filter((o): o is EmOrg => o != null);
  const coverage = typeof p.projectCoverage === "string" ? p.projectCoverage.split("|").map(iso2).filter((c): c is string => c != null) : [];
  const countries = [...new Set([coordinator?.country, ...partners.map((x) => x.country), ...coverage].filter((c): c is string => Boolean(c)))];
  const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
  return {
    number,
    title: typeof p.projectTitle === "string" ? p.projectTitle : null,
    coordinator,
    partners,
    countries,
    callYear: typeof p.projectCallYear === "string" && /^\d{4}$/.test(p.projectCallYear) ? Number(p.projectCallYear) : null,
    // Начало проекта — в UTC накануне полуночи по Брюсселю («2026-09-30T22:00Z» = 1 октября): берём дату с поправкой +2 ч.
    start: date(typeof p.projectStartDate === "string" ? shift(p.projectStartDate) : null),
    end: date(typeof p.projectEndDate === "string" ? shift(p.projectEndDate) : null),
    status: typeof p.projectStatus === "string" ? p.projectStatus : null,
  };
}

function shift(iso: string): string | null {
  const t = Date.parse(iso.replace(/\+0000$/, "Z"));
  return Number.isFinite(t) ? new Date(t + 2 * 3600_000).toISOString() : null;
}

/** Ключ для поиска пункта RSS по программе: сайт консорциума или номер проекта. */
export const rssKey = (s: { link?: string | null; url?: string | null; project: string | null }) => s.project ?? hostOf(s.link ?? s.url ?? null);

/** Программа каталога → строка catalog_programs (вуз — координатор; его сопоставление — в адаптере). */
export function emRow(card: EmCard, prj: EmProject | null, rss: EmRssItem | null): ProgramRec | null {
  if (!card.project) return null;
  const coord = prj?.coordinator ?? null;
  const dur = emDuration(rss?.ects ?? null);
  return {
    instKey: coord?.pic ?? coord?.name ?? "",
    instName: coord?.name ?? "",
    city: coord?.city ?? null,
    host: hostOf(coord?.website ?? null),
    row: {
      external_key: `erasmus_mundus:${card.project}`,
      source_id: EM_SOURCES.catalogue.id,
      institution_name: coord?.name ?? "",
      country_code: coord?.country ?? "",
      city: coord?.city ?? null,
      name: card.title.slice(0, 300),
      degree_level: "master",
      field: emField(rss?.fields ?? []),
      languages: [],
      duration_months: dur.months,
      study_mode: null,
      official_url: card.url,
      tuition_min: null,
      tuition_max: null,
      currency: null,
      tuition_note: null,
      academic_year: null,
      extra: {
        programme: "Erasmus Mundus Joint Master",
        acronym: card.acronym,
        project_number: card.project,
        project_url: card.projectUrl,
        catalogue_url: EM_CATALOGUE_URL,
        coordinator: coord ? { name: coord.name, country: coord.country, city: coord.city, website: coord.website } : null,
        partners: (prj?.partners ?? []).map((p) => ({ name: p.name, country: p.country })),
        consortium_countries: prj?.countries ?? [],
        rss_universities: rss?.universities.length ? rss.universities : undefined,
        ects: dur.ects,
        selection_years: rss?.years.length ? rss.years : undefined,
        call_year: prj?.callYear ?? null,
        project_start: prj?.start ?? null,
        project_end: prj?.end ?? null,
        project_status: prj?.status ?? null,
        scholarship: "Erasmus Mundus",
        scholarship_url: EM_PAGE_URL,
        scholarship_excerpt: EM_QUOTES.scholarship,
        scholarship_caveat: EM_QUOTES.caveat,
        apply_note: EM_APPLY_NOTE,
      },
    },
  };
}
