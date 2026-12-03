// ONISEP (Франция, Idéo, ODbL): «Actions de formation initiale — Univers enseignement supérieur» — формации в конкретных
// школах и вузах (UAI места обучения, статус, длительность, стоимость, ссылка на fiche ONISEP). Берём то, чего нет в
// Parcoursup (бакалавриат с приёмом после школы) и Mon Master (национальные мастера): дипломы инженерных школ, школ
// бизнеса с визой государства, MSc и Mastère spécialisé с меткой CGE, IEP, школ искусств и архитектуры, licence pro,
// бакалавры школ с grade de licence. Только дипломы, признанные государством (национальный диплом, grade, CTI, visa, CGE):
// «Formation inscrite au RNCP» и «Certificat délivré par l'école» — профессиональные титулы и сертификаты частных школ,
// а не академические степени, их не берём. Чистые функции; запись — scripts/ingest/onisep.ts.

import { hostOf, normName } from "./normalize";
import { FR_APPLY_NOTE, type DegreeLevel, type ProgramRec } from "./programs";

export const ONISEP_SOURCE = {
  id: "onisep",
  name: "ONISEP open data API",
  publisher: "ONISEP",
  url: "https://www.data.gouv.fr/dataservices/api-donnees-ouvertes-de-lonisep",
  api_url: "https://data.onisep.fr/api/v1/",
  geography: "FR",
  license: "ODbL 1.0 (Open Database License) — все наборы ONISEP Idéo на data.onisep.fr/api/v1/licenses",
  attribution: "Source : Onisep, Idéo — données ouvertes (data.onisep.fr), sous licence ODbL",
  limitations:
    "ODbL: при публичном использовании указывать источник (Onisep, Idéo); производная база из этих данных распространяется на тех же условиях (share-alike). " +
    "Тексты на французском. Стоимость — как её указала школа ONISEP (за весь цикл; в год — только если школа написала «par an»).",
  status: "active",
} as const;

/** Наборы Idéo: формации в местах обучения (высшее образование) и справочник мест обучения. */
export const ONISEP_DATASETS = { actions: "605344579a7d7", structures: "5fa586da5c4b6" } as const;
export const onisepDownloadUrl = (code: string) => `https://data.onisep.fr/api/v1/downloads/${code}/${code}.json`;

/** Признанные государством дипломы (поле for_nature_du_certificat). */
export const ONISEP_RECOGNIZED = new Set([
  "Diplôme national ou diplôme d'État",
  "Diplôme conférant le grade de licence",
  "Diplôme conférant le grade de master",
  "Titre habilité par la Commission des titres d'ingénieur (CTI)",
  "Diplôme d'école revêtu d'un visa officiel",
  "Label de la Conférence des grandes écoles (CGE)",
]);

/** Подписи сертификации по-русски (что значит диплом). */
export const CERT_RU: Record<string, string> = {
  "Diplôme national ou diplôme d'État": "национальный / государственный диплом",
  "Diplôme conférant le grade de licence": "диплом с grade de licence (уровень бакалавра)",
  "Diplôme conférant le grade de master": "диплом с grade de master (уровень магистра)",
  "Titre habilité par la Commission des titres d'ingénieur (CTI)": "диплом инженера, аккредитован CTI",
  "Diplôme d'école revêtu d'un visa officiel": "диплом школы с визой государства",
  "Label de la Conférence des grandes écoles (CGE)": "программа с меткой Conférence des grandes écoles",
};

/**
 * Типы, которые есть в Parcoursup / Mon Master или не являются степенью бакалавра/магистра (краткие циклы, подготовка
 * к конкурсам, медицина и соцработа — у них свой порядок приёма), — не берём.
 */
const SKIP_TYPES = [
  "licence", "master", "bachelor universitaire de technologie", "brevet de technicien", "prépa", "cycle préparatoire", "classe de mise",
  "diplôme d'état du paramédical", "diplôme d'état du médical", "diplôme d'état du travail social", "autre formation en santé", "certificat",
  "préparation", "formation de fonctionnaires", "diplôme d'université", "formation complémentaire", "diplôme d'études universitaires scientifiques",
  "diplôme d'état de la jeunesse", "diplôme d'état supérieur de la jeunesse", "diplôme professionnel de l'animation", "titre professionnel",
  "diplôme national des métiers d'art", "diplôme universitaire de musicien",
];

/** Уровень по типу и уровню выхода: bac+3 → бакалавриат, bac+5 → магистратура, Mastère spécialisé (bac+6) → другое. */
export function onisepLevel(type: string, exit: string): DegreeLevel | null {
  const t = type.trim().toLowerCase();
  if (!t || SKIP_TYPES.some((s) => (s === "licence" || s === "master" ? t === s : t.startsWith(s)))) return null;
  if (t === "mastère spécialisé") return "other";
  const n = exitYears(exit);
  return n === 3 ? "bachelor" : n === 5 ? "master" : null;
}

/** «bac + 5» → 5; «bac + 9 et plus» → 9. */
export function exitYears(exit: string | null | undefined): number | null {
  const m = /bac\s*\+\s*(\d+)/i.exec(exit ?? "");
  return m ? Number(m[1]) : null;
}

/** «3 ans» → 36, «1 an» → 12. */
export function onisepMonths(s: string | null | undefined): number | null {
  const m = /^(\d+)\s*ans?\b/i.exec((s ?? "").trim());
  return m && Number(m[1]) > 0 && Number(m[1]) <= 9 ? Number(m[1]) * 12 : null;
}

export interface OnisepCost {
  /** Плата за год (только если школа написала «… euros par an» или цикл — один год). */
  annualMin: number | null;
  annualMax: number | null;
  /** Годовая сумма указана для студентов не из ЕС. */
  nonEu: boolean;
  /** Весь цикл, как в начале текста. */
  totalMin: number | null;
  totalMax: number | null;
  year: number | null;
}

const euros = (s: string) => Number(s.replace(/\s/g, ""));

/**
 * Стоимость из текста ONISEP: «29850 euros en 2026 (9950 euros par an)», «de 1890 euros jusqu'à 11850 euros en 2026 (630 euros
 * par an pour les étudiants UE et 3950 euros par an pour les étudiants hors UE …)». В год — только сказанное явно. Узбекские
 * студенты — не из ЕС: если текст делит плату на ЕС и остальных, берём только сумму «hors UE»; у государственных школ сумма
 * без такой оговорки — национальный тариф (для студентов не из ЕС обычно действуют другие тарифы), её в год не пишем.
 */
export function onisepCost(text: string | null | undefined, months: number | null, isPublic = false): OnisepCost | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  const head = /^(?:de (\d[\d ]*) euros jusqu'à )?(\d[\d ]*) euros en (\d{4})/i.exec(t);
  if (!head) return null;
  const totalMax = euros(head[2]);
  const totalMin = head[1] ? euros(head[1]) : totalMax;
  const out: OnisepCost = { annualMin: null, annualMax: null, nonEu: false, totalMin, totalMax, year: Number(head[3]) };
  const tail = t.slice(head[0].length);
  const nonEu = /(\d[\d ]*\d|\d) euros par an pour les (?:étudiants|élèves) (?:hors UE|non[- ]européens|extra-?communautaires)/i.exec(tail);
  const range = /de (\d[\d ]*\d|\d) (?:euros )?à (\d[\d ]*\d|\d) euros par an/i.exec(tail);
  const single = /(\d[\d ]*\d|\d) euros par an/i.exec(tail);
  if (nonEu) {
    out.annualMin = out.annualMax = euros(nonEu[1]);
    out.nonEu = true;
  } else if (isPublic || /\bUE\b|europ[ée]en|communautaire|internationa|étranger/i.test(tail)) {
    // Тариф для ЕС, неясно для кого или государственная школа без суммы для остальных — в год не пишем.
  } else if (range) {
    out.annualMin = euros(range[1]);
    out.annualMax = euros(range[2]);
  } else if (single) {
    out.annualMin = out.annualMax = euros(single[1]);
  } else if (months === 12 && !/1re|2e|première|deuxième|M1|M2/i.test(tail)) {
    out.annualMin = totalMin;
    out.annualMax = totalMax;
  }
  // Ноль «в год» — как правило, бесплатно только для части студентов (стипендиаты, ЕС); не показываем как плату.
  if (!out.annualMax) out.annualMin = out.annualMax = null;
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
const httpUrl = (s: unknown) => (typeof s === "string" && /^https?:\/\/\S+$/i.test(s.trim()) ? s.trim() : null);
const onisepId = (url: unknown) => (typeof url === "string" ? /\/((?:FOR|ENS)\.\d+)\s*$/.exec(url)?.[1] ?? null : null);

/** Строка набора «Actions de formation initiale — enseignement supérieur» → программа каталога (null — не наш тип). */
export function onisepRow(r: Record<string, unknown>): (ProgramRec & { type: string }) | null {
  const af = String(r.action_de_formation_af_identifiant_onisep ?? "").trim();
  const type = String(r.for_type ?? "").trim();
  const cert = String(r.for_nature_du_certificat ?? "").trim();
  const uai = String(r.ens_code_uai ?? "").trim().toUpperCase();
  const name = clip(r.formation_for_libelle as string, 300);
  const inst = clip(r.lieu_denseignement_ens_libelle as string, 300);
  if (!af || !uai || !name || !inst || !ONISEP_RECOGNIZED.has(cert)) return null;
  const level = onisepLevel(type, String(r.for_niveau_de_sortie ?? ""));
  if (!level) return null;
  const months = onisepMonths(r.af_duree_cycle_standard as string);
  const exit = exitYears(r.for_niveau_de_sortie as string);
  const statut = clip(r.ens_statut as string, 40);
  const cost = onisepCost(r.af_cout_scolarite as string, months, statut ? /^public/i.test(statut) : false);
  const city = clip(r.ens_commune as string, 120);
  const field = clip(String(r.for_indexation_domaine_web_onisep ?? "").split("|")[0].split("/")[0], 200);
  const annual = cost?.annualMax != null;
  return {
    type,
    instKey: uai,
    instName: inst,
    city,
    host: hostOf(httpUrl(r.ens_site_web)),
    row: {
      external_key: `onisep:${af}`,
      source_id: "onisep",
      institution_name: inst,
      country_code: "FR",
      city,
      name: cap(name),
      degree_level: level,
      field,
      languages: [],
      duration_months: months,
      study_mode: clip(r.af_modalites_scolarite as string, 200),
      official_url: httpUrl(r.af_page_web),
      tuition_min: annual ? cost!.annualMin : null,
      tuition_max: annual ? cost!.annualMax : null,
      currency: annual ? "EUR" : null,
      tuition_note: annual ? `в год${cost!.nonEu ? " для студентов не из ЕС" : ""}, по данным школы в ONISEP${cost!.year ? ` (${cost!.year})` : ""}` : null,
      academic_year: null,
      extra: {
        onisep_af: af,
        onisep_formation: onisepId(r.for_url_et_id_onisep),
        onisep_url: httpUrl(r.for_url_et_id_onisep),
        onisep_school_url: httpUrl(r.ens_url_et_id_onisep),
        uai,
        type,
        certification: cert,
        certification_ru: CERT_RU[cert] ?? null,
        exit_level: clip(r.for_niveau_de_sortie as string, 20),
        // Поступление после bac + N: уровень выхода минус длительность цикла (licence pro: bac+3 за 1 год → после bac+2).
        entry_after_bac: exit != null && months != null && exit - months / 12 >= 0 ? exit - months / 12 : null,
        status: statut,
        public: statut ? /^public/i.test(statut) : null,
        cost_total_min: cost?.totalMin ?? null,
        cost_total_max: cost?.totalMax ?? null,
        cost_year: cost?.year ?? null,
        cost_text: clip(r.af_cout_scolarite as string, 300),
        apply_note: FR_APPLY_NOTE,
      },
    },
  };
}

/** Справочник мест обучения: UAI → UAI вуза, к которому относится UFR/IUT/антенна («Aix-Marseille Université (0134009M)»). */
export function onisepParents(structures: Record<string, unknown>[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of structures) {
    const uai = String(s.code_uai ?? "").trim().toUpperCase();
    const m = /\((\d{7}[A-Z])\)\s*$/.exec(String(s.universite_de_rattachement_libelle_et_uai ?? "").trim());
    if (uai && m && m[1] !== uai) out.set(uai, m[1]);
  }
  return out;
}

/** Тип места обучения по-русски (факт institution_type), со статусом. */
const ETAB_RU: Record<string, string> = {
  "université": "Университет",
  "unité de formation et de recherche": "Факультет университета (UFR)",
  "institut universitaire de technologie": "Технологический институт университета (IUT)",
  "école d'ingénieurs": "Инженерная школа",
  "grande école de commerce": "Высшая школа бизнеса (grande école)",
  "école de gestion et de commerce": "Школа менеджмента и бизнеса",
  "école d'art": "Школа искусств",
  "école des beaux-arts": "Школа изящных искусств",
  "école d'architecture": "Школа архитектуры",
  "institut d'études politiques": "Институт политических исследований (IEP)",
  "institut national polytechnique": "Национальный политехнический институт",
  "école vétérinaire": "Ветеринарная школа",
  "lycée général, technologique ou polyvalent": "Лицей с программами высшего образования",
  "lycée agricole": "Сельскохозяйственный лицей с программами высшего образования",
  "lycée professionnel": "Профессиональный лицей",
  "conservatoire national": "Национальная консерватория",
  "conservatoire régional": "Региональная консерватория",
  "autre établissement d'enseignement": "Учебное заведение",
};
const STATUT_RU: Record<string, string> = { public: "государственное", "privé": "частное", "privé sous contrat": "частное, по договору с государством", "privé hors contrat": "частное, без договора с государством" };

export function etabTypeRu(type: string | null | undefined, statut: string | null | undefined): string | null {
  const t = ETAB_RU[(type ?? "").trim().toLowerCase()];
  if (!t) return null;
  const s = STATUT_RU[(statut ?? "").trim().toLowerCase()];
  return s ? `${t}; статус — ${s}` : t;
}

// ── Дубли с Parcoursup ──────────────────────────────────────────────────────

/** Типы ONISEP с приёмом сразу после школы, которые Parcoursup уже показывает как бакалавриат школ. */
const PS_COVERED = new Set(["diplôme d'école de commerce visé (bac + 3)", "bachelor en sciences et ingénierie", "bachelor agro", "formation d'école spécialisée"]);
const STOP = new Set(["de", "du", "des", "en", "et", "la", "le", "les", "l", "d", "a", "au", "aux", "pour", "of", "in", "and", "with", "diplome", "formation", "programme", "program", "bachelor", "bachelors", "bac", "cursus", "parcours", "specialite", "option"]);

export function nameTokens(s: string): Set<string> {
  return new Set(normName(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w)));
}

/** Доля общих значимых слов от меньшего названия. */
export function nameOverlap(a: string, b: string): number {
  const A = nameTokens(a);
  const B = nameTokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

/** Название программы Parcoursup без общей части («Formation des écoles de commerce et de management Bac + 3 - …»). */
export function psSpecific(name: string): string {
  return name
    .replace(/^Formation des écoles de commerce et de management\s*/i, "")
    .replace(/^Formation valant grade de licence\s*/i, "")
    .replace(/^Diplôme d'(?:é|e)tablissement\s*/i, "")
    .replace(/^Formation\s*/i, "")
    .replace(/^Bac\s*\+\s*\d\s*/i, "")
    .replace(/^[-–]\s*/, "")
    .trim();
}

/** Программа Parcoursup того же места обучения — приём после школы на уровень бакалавра (не DN MADE, не 5-летние). */
export function psBachelorEntry(p: { name: string; type: string | null }): boolean {
  if (!p.type || !["Ecole de Commerce", "Ecole d'Ingénieur", "Autre formation"].includes(p.type)) return false;
  return !/DN MADE|Bac\s*\+\s*5|Grade Master|Formation d'ingénieur/i.test(p.name);
}

/**
 * Бакалавр школы из ONISEP уже есть в Parcoursup того же UAI: общая запись Parcoursup без названия программы
 * («Formation … Bac + 3») — не различить, считаем дублем; с названием — дубль, если половина значимых слов совпадает.
 */
export function isParcoursupDuplicate(rec: { type: string; row: { degree_level: DegreeLevel; name: string } }, psAtUai: { name: string; type: string | null }[]): boolean {
  if (rec.row.degree_level !== "bachelor" || !PS_COVERED.has(rec.type.toLowerCase())) return false;
  for (const p of psAtUai) {
    if (!psBachelorEntry(p)) continue;
    const spec = psSpecific(p.name);
    if (!nameTokens(spec).size || nameOverlap(rec.row.name, spec) >= 0.5) return true;
  }
  return false;
}
