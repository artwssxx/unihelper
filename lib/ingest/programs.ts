// Национальные базы программ → catalog_programs: Франция (Parcoursup — бакалавриат, Mon Master — магистратура),
// Австралия (CRICOS — курсы для иностранцев со стоимостью), США (College Scorecard по направлениям).
// Чистые функции: разбор строки выгрузки, уровень, стоимость. Запись и сопоставление с вузами — в scripts/ingest/*.

import { hostOf, int, num } from "./normalize";

export type DegreeLevel = "foundation" | "bachelor" | "master" | "phd" | "other";

/** Строка catalog_programs без institution_id (его ставит сопоставление). */
export interface ProgramRow {
  external_key: string;
  source_id: string;
  institution_name: string;
  country_code: string;
  city: string | null;
  name: string;
  degree_level: DegreeLevel;
  field: string | null;
  languages: string[];
  duration_months: number | null;
  study_mode: string | null;
  official_url: string | null;
  tuition_min: number | null;
  tuition_max: number | null;
  currency: string | null;
  tuition_note: string | null;
  academic_year: string | null;
  extra: Record<string, unknown>;
}

/** Запись выгрузки: программа + ключ вуза в источнике (UAI, код CRICOS, UNITID) для сопоставления. */
export interface ProgramRec {
  instKey: string;
  instName: string;
  city: string | null;
  host: string | null;
  row: ProgramRow;
}

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
const yearOf = (session: string | number | null | undefined) => (session ? `${session}/${String(Number(session) + 1).slice(2)}` : null);

// ── Франция ─────────────────────────────────────────────────────────────────

/** Как иностранцу подавать — общий порядок, без деталей конкретного вуза. */
export const FR_APPLY_NOTE = "Иностранцы, живущие вне ЕС, обычно подают через процедуру «Études en France», а не напрямую — сверь порядок на сайте вуза.";

const PS_BACHELOR = new Set(["Licence", "Licence_Las", "PASS", "BUT", "Ecole de Commerce", "Ecole d'Ingénieur"]);
const PS_OTHER_BACHELOR = /bachelor|grade de licence|sciences po|dn made|diplôme d'établissement/i;

/** Parcoursup: бакалавриат, BUT, инженерные школы и школы бизнеса; BTS, CPGE, медсёстры и пр. — не берём. */
export function parcoursupRow(r: Record<string, unknown>): ProgramRec | null {
  const fili = String(r.fili ?? "");
  const lib = String(r.lib_for_voe_ins ?? "");
  const key = r.cod_aff_form != null ? String(r.cod_aff_form) : "";
  if (!key || !lib || !(PS_BACHELOR.has(fili) || (fili === "Autre formation" && PS_OTHER_BACHELOR.test(lib)))) return null;
  const uai = String(r.cod_uai ?? "").toUpperCase();
  const inst = clip(String(r.g_ea_lib_vx ?? ""), 300) ?? "";
  if (!uai || !inst) return null;
  const rate = num(r.taux_acces_ens == null ? null : String(r.taux_acces_ens));
  return {
    instKey: uai,
    instName: inst,
    city: clip(r.ville_etab as string, 120),
    host: null,
    row: {
      external_key: `parcoursup:${key}`,
      source_id: "parcoursup",
      institution_name: inst,
      country_code: "FR",
      city: clip(r.ville_etab as string, 120),
      name: clip(lib, 300)!,
      degree_level: "bachelor",
      field: clip((r.form_lib_voe_acc ?? r.fil_lib_voe_acc) as string, 200),
      languages: [],
      duration_months: null,
      study_mode: null,
      official_url: typeof r.lien_form_psup === "string" && /^https?:\/\//.test(r.lien_form_psup) ? r.lien_form_psup : null,
      tuition_min: null,
      tuition_max: null,
      currency: null,
      tuition_note: null,
      academic_year: yearOf(r.session as string),
      extra: {
        session: r.session ?? null,
        uai,
        type: fili,
        engineering_bac5: fili === "Ecole d'Ingénieur" || undefined,
        selective: r.select_form === "formation sélective",
        public: typeof r.contrat_etab === "string" ? /public/i.test(r.contrat_etab) : null,
        capacity: int(r.capa_fin == null ? null : String(r.capa_fin)),
        applications: int(r.voe_tot == null ? null : String(r.voe_tot)),
        offers: int(r.prop_tot == null ? null : String(r.prop_tot)),
        admitted: int(r.acc_tot == null ? null : String(r.acc_tot)),
        // Доля кандидатов основной фазы, получивших предложение (taux d'accès), 0–100.
        access_rate: rate != null && rate >= 0 && rate <= 100 ? rate : null,
        apply_note: FR_APPLY_NOTE,
      },
    },
  };
}

/** Город из «UFR Physique - PARIS (75),…» → «Paris». */
export function frCityOf(lieux: unknown): string | null {
  if (typeof lieux !== "string") return null;
  // Разделитель названия и города — « - » или « – » с пробелами; дефис внутри города («Saint-Étienne») сохраняем.
  const first = lieux.split(",")[0] ?? "";
  const m = first.split(/\s[-–]\s/).pop()?.match(/^(.+?)\s*\(\d{2,3}\)\s*$/);
  if (!m) return null;
  return m[1].trim().toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase());
}

/** Mon Master: по каждому парcours — самая свежая сессия. */
export function monMasterRows(all: Record<string, unknown>[]): ProgramRec[] {
  const latest = new Map<string, Record<string, unknown>>();
  for (const r of all) {
    const k = String(r.inmp ?? "");
    if (!k) continue;
    const prev = latest.get(k);
    if (!prev || Number(r.session) > Number(prev.session)) latest.set(k, r);
  }
  const out: ProgramRec[] = [];
  for (const r of latest.values()) {
    const uai = String(r.eta_uai ?? "").toUpperCase();
    const inst = clip(r.eta_nom as string, 300);
    const mention = clip(r.mention as string, 200);
    if (!uai || !inst || !mention) continue;
    const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
    const parcours = clip(r.parcours as string, 200);
    const city = frCityOf(r.lieux);
    const modes = Array.isArray(r.modalite_enseignement) ? (r.modalite_enseignement as string[]).join(", ").toLowerCase() : null;
    out.push({
      instKey: uai,
      instName: inst,
      city,
      host: null,
      row: {
        external_key: `mon_master:${r.inmp}`,
        source_id: "mon_master",
        institution_name: inst,
        country_code: "FR",
        city,
        name: clip(`Master ${title(mention)}${parcours ? ` — ${parcours}` : ""}`, 300)!,
        degree_level: "master",
        field: clip((r.disci_lib ?? r.secteur_disci_lib) as string, 200),
        languages: [],
        duration_months: 24,
        study_mode: r.alternance === "1" ? [modes, "в чередовании с работой"].filter(Boolean).join(", ") : modes,
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: yearOf(r.session as string),
        extra: {
          session: r.session ?? null,
          uai,
          capacity: int(r.col == null ? null : String(r.col)),
          candidates: int(r.n_can_pp == null ? null : String(r.n_can_pp)),
          offers: int(r.n_prop_total == null ? null : String(r.n_prop_total)),
          accepted: int(r.n_accept_total == null ? null : String(r.n_accept_total)),
          apply_note: FR_APPLY_NOTE,
        },
      },
    });
  }
  return out;
}

/** UAI (текущий и прежние) и код Paysage → ROR из «Principaux établissements». */
export function frRorIndex(etabs: Record<string, unknown>[]): { byUai: Map<string, string>; byPaysage: Map<string, string> } {
  const byUai = new Map<string, string>();
  const byPaysage = new Map<string, string>();
  for (const e of etabs) {
    const ror = Array.isArray(e.identifiant_ror) ? (e.identifiant_ror[0] as string) : typeof e.identifiant_ror === "string" ? e.identifiant_ror : null;
    if (!ror) continue;
    const uais = [e.uai, ...(Array.isArray(e.anciens_codes_uai) ? e.anciens_codes_uai : typeof e.anciens_codes_uai === "string" ? e.anciens_codes_uai.split(/[;,\s]+/) : [])];
    for (const u of uais) if (typeof u === "string" && u.trim()) byUai.set(u.trim().toUpperCase(), ror);
    if (typeof e.etablissement_id_paysage === "string") byPaysage.set(e.etablissement_id_paysage, ror);
  }
  return { byUai, byPaysage };
}

// ── Австралия (CRICOS) ──────────────────────────────────────────────────────

export const money = (v: string | null | undefined) => num(v ? v.replace(/[$,\s]/g, "") : null);

export function cricosLevel(level: string, foundation: string): DegreeLevel | null {
  if (/^yes$/i.test(foundation)) return "foundation";
  if (/^bachelor/i.test(level)) return "bachelor";
  if (/^masters/i.test(level)) return "master";
  if (/^doctoral/i.test(level)) return "phd";
  if (/^associate degree/i.test(level)) return "other";
  return null;
}

const LANG_CODE: Record<string, string> = { english: "en", french: "fr", german: "de", japanese: "ja", chinese: "zh", mandarin: "zh", korean: "ko", spanish: "es", italian: "it", indonesian: "id" };

export type CricosProvider = { code: string; name: string; type: string | null; capacity: number | null; website: string | null; host: string | null; city: string | null };

export function cricosProvider(r: Record<string, string>): CricosProvider | null {
  const code = r["CRICOS Provider Code"]?.trim();
  const name = (r["Trading Name"]?.trim() || r["Institution Name"]?.trim() || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (!code || !name) return null;
  const web = r["Website"]?.trim() || null;
  const website = web ? (/^https?:\/\//i.test(web) ? web : `https://${web}`) : null;
  return { code, name, type: r["Institution Type"]?.trim() || null, capacity: int(r["Institution Capacity"]?.replace(/,/g, "")), website, host: hostOf(website), city: null };
}

/** Курс CRICOS: действующий, уровня бакалавриата и выше или foundation; стоимость — за весь курс в AUD. */
export function cricosCourse(r: Record<string, string>, provider: CricosProvider | undefined, city: string | null): ProgramRec | null {
  if (!provider || /^yes$/i.test(r["Expired"] ?? "")) return null;
  const level = cricosLevel(r["Course Level"] ?? "", r["Foundation Studies"] ?? "");
  const code = r["CRICOS Course Code"]?.trim();
  const name = clip(r["Course Name"], 300);
  if (!level || !code || !name) return null;
  const weeks = int(r["Duration (Weeks)"]);
  const tuition = money(r["Tuition Fee"]);
  const total = money(r["Estimated Total Course Cost"]);
  const lang = (r["Course Language"] ?? "").trim().toLowerCase();
  const field = (r["Field of Education 1 Narrow Field"] || r["Field of Education 1 Broad Field"] || "").replace(/^\d+\s*-\s*/, "").trim() || null;
  const annual = tuition != null && weeks && weeks >= 26 ? Math.round(tuition / (weeks / 52)) : null;
  return {
    instKey: provider.code,
    instName: provider.name,
    city,
    host: provider.host,
    row: {
      external_key: `cricos:${code}`,
      source_id: "cricos",
      institution_name: provider.name,
      country_code: "AU",
      city,
      name,
      degree_level: level,
      field,
      languages: LANG_CODE[lang] ? [LANG_CODE[lang]] : [],
      duration_months: weeks ? Math.max(1, Math.round((weeks / 52) * 12)) : null,
      study_mode: null,
      official_url: null,
      tuition_min: tuition,
      tuition_max: tuition,
      currency: tuition != null ? "AUD" : null,
      tuition_note: tuition != null ? `за весь курс${weeks ? ` (${weeks} нед.)` : ""}, для иностранных студентов` : null,
      academic_year: null,
      extra: {
        course_code: code,
        provider_code: provider.code,
        level: r["Course Level"] ?? null,
        weeks,
        annual_tuition: annual,
        non_tuition: money(r["Non Tuition Fee"]),
        total_cost: total,
        work_component: /^yes$/i.test(r["Work Component"] ?? "") || undefined,
        dual: /^yes$/i.test(r["Dual Qualification"] ?? "") || undefined,
      },
    },
  };
}

// ── США (College Scorecard по направлениям) ─────────────────────────────────

/** Группы направлений CIP (классификатор NCES, первые две цифры кода) — по-русски. */
export const CIP_FAMILY: Record<string, string> = {
  "01": "Сельское хозяйство", "03": "Природные ресурсы и экология", "04": "Архитектура", "05": "Регионоведение и гендерные исследования",
  "09": "Коммуникации и журналистика", "10": "Коммуникационные технологии", "11": "Информатика и IT", "12": "Сервис", "13": "Педагогика",
  "14": "Инженерия", "15": "Инженерные технологии", "16": "Иностранные языки и лингвистика", "19": "Семья и потребительские науки",
  "22": "Право", "23": "Английский язык и литература", "24": "Гуманитарные науки (liberal arts)", "25": "Библиотечное дело",
  "26": "Биология", "27": "Математика и статистика", "28": "Военное дело", "29": "Военные технологии", "30": "Междисциплинарные программы",
  "31": "Спорт и отдых", "38": "Философия и религиоведение", "39": "Теология", "40": "Физика, химия и науки о Земле",
  "41": "Научные технологии", "42": "Психология", "43": "Безопасность и защита", "44": "Государственное управление и социальная работа",
  "45": "Социальные науки", "46": "Строительство", "47": "Ремонт и обслуживание техники", "48": "Производство", "49": "Транспорт",
  "50": "Искусство, дизайн и исполнительские искусства", "51": "Медицина и здравоохранение", "52": "Бизнес и менеджмент", "54": "История",
};

export const FOS_COLUMNS = ["UNITID", "INSTNM", "CIPCODE", "CIPDESC", "CREDLEV", "CREDDESC", "DISTANCE", "IPEDSCOUNT1", "IPEDSCOUNT2", "EARN_MDN_HI_1YR", "EARN_MDN_HI_2YR", "DEBT_ALL_STGP_EVAL_MDN"];

/** Бакалаврская программа (CREDLEV 3) вуза; дистанционные (DISTANCE 2) и без выпуска не берём. */
export function fosRow(r: Record<string, string>): (ProgramRec & { unitid: string }) | null {
  if (r.CREDLEV !== "3" || r.DISTANCE === "2" || !r.UNITID || !r.CIPCODE || !r.CIPDESC) return null;
  const name = clip(r.CIPDESC.replace(/\.$/, ""), 300)!;
  const grads = int(r.IPEDSCOUNT2) ?? int(r.IPEDSCOUNT1);
  return {
    unitid: r.UNITID,
    instKey: r.UNITID,
    instName: r.INSTNM,
    city: null,
    host: null,
    row: {
      external_key: `scorecard_fos:${r.UNITID}:${r.CIPCODE}`,
      source_id: "college_scorecard",
      institution_name: r.INSTNM,
      country_code: "US",
      city: null,
      name,
      degree_level: "bachelor",
      field: CIP_FAMILY[r.CIPCODE.slice(0, 2)] ?? `CIP ${r.CIPCODE.slice(0, 2)}`,
      languages: ["en"],
      duration_months: null,
      study_mode: null,
      official_url: null,
      tuition_min: null,
      tuition_max: null,
      currency: null,
      tuition_note: null,
      academic_year: null,
      extra: { cip: r.CIPCODE, graduates: grads, median_earnings_1y: int(r.EARN_MDN_HI_1YR), median_debt: int(r.DEBT_ALL_STGP_EVAL_MDN) },
    },
  };
}
