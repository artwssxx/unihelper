// Нидерланды (DUO, открытые данные об образовании, CC BY 4.0): программы высшего образования из реестра RIO
// («HO opleidingsoverzicht»: аккредитованные программы CROHO и их предложения вузами), адреса вузов (BRIN), число студентов.
// Чистые функции: вуз по BRIN, уровень, языки, направление ISCED-F, разбор программ, сумма студентов. Запись — scripts/ingest/nlDuo.ts.

import { hostOf, int } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";

export const DUO_SOURCE = "nl_duo";

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);

// ── Вузы ────────────────────────────────────────────────────────────────────

export type DuoInst = { brin: string; name: string; city: string | null; host: string | null; track: "wo" | "hbo" | null };

/** Город из адресов DUO: «'S-GRAVENHAGE» → «'s-Gravenhage», «VELP GLD» → «Velp» (без кода провинции). */
export function duoCity(s: string | null | undefined): string | null {
  const v = (s ?? "").trim().replace(/\s+(GLD|NB|LB|ZH|NH|OV|DR|FR|GR|UT|ZL|FL)$/i, "");
  if (!v) return null;
  return v
    .toLowerCase()
    .replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase())
    .replace(/^'S-/i, "'s-");
}

/** Строка «Adressen van instellingen in het hoger onderwijs» (instellingenho.csv). */
export function duoInstitution(r: Record<string, string>): DuoInst | null {
  const brin = r["INSTELLINGSCODE"]?.trim().toUpperCase();
  const name = clip(r["INSTELLINGSNAAM"], 300);
  if (!brin || !name) return null;
  const kind = (r["SOORT HO"] ?? "").trim().toLowerCase();
  return { brin, name, city: duoCity(r["PLAATSNAAM"]), host: hostOf(r["INTERNETADRES"]), track: kind === "wo" || kind === "hbo" ? kind : null };
}

/**
 * BRIN → ROR, где сайт в адресах DUO не совпадает с доменом в ROR, а названия разные (проверено вручную:
 * Windesheim — windesheim.nl / windesheim.com, IPABO — hs-ipabo.edu / ipabo.nl).
 */
export const DUO_ROR: Record<string, string> = { "01VU": "04zmc0e16", "21UG": "0230zs006" };

/**
 * Поставщики (ONDERWIJSAANBIEDERID), которые в ROR — отдельный вуз, хотя BRIN общий: Koninklijke Academie van Beeldende Kunsten
 * (BRIN 23KJ «Hogeschool der Kunsten Den Haag» = Koninklijk Conservatorium + KABK; в ROR — Royal Conservatory и Royal Academy of Art).
 * Их предложения привязываем к своему вузу (namespace rio_aanbieder), а число студентов по такому BRIN не пишем — его не разделить.
 */
export const DUO_PROVIDER_ROR: Record<string, string> = { "114A499": "00490vc18" };

const active = (end: string | undefined, today: string) => !end || end > today;

/**
 * Код вуза (BRIN) для поставщика (ONDERWIJSAANBIEDERID) и правления (ONDERWIJSBESTUURID) по связям RIO.
 * Берём только действующие связи и только коды из списка вузов HO; несколько разных BRIN — неоднозначно, не угадываем.
 */
export function duoBrinMaps(
  aanbiederOie: Record<string, string>[],
  bestuurAanbieder: Record<string, string>[],
  brins: Set<string>,
  today: string,
): { aanbieder: Map<string, string>; bestuur: Map<string, string> } {
  const byAanb = new Map<string, Set<string>>();
  for (const r of aanbiederOie) {
    const code = r.OIE_CODE?.trim().toUpperCase();
    if (!code || !brins.has(code) || !active(r.EINDDATUM, today)) continue;
    byAanb.set(r.ONDERWIJSAANBIEDERID, (byAanb.get(r.ONDERWIJSAANBIEDERID) ?? new Set()).add(code));
  }
  const byBest = new Map<string, Set<string>>();
  for (const r of bestuurAanbieder) {
    if (!active(r.EINDDATUM, today)) continue;
    for (const b of byAanb.get(r.ONDERWIJSAANBIEDERID) ?? []) byBest.set(r.ONDERWIJSBESTUURID, (byBest.get(r.ONDERWIJSBESTUURID) ?? new Set()).add(b));
  }
  const single = (m: Map<string, Set<string>>) => new Map([...m].filter(([, s]) => s.size === 1).map(([k, s]) => [k, [...s][0]]));
  return { aanbieder: single(byAanb), bestuur: single(byBest) };
}

// ── Студенты ────────────────────────────────────────────────────────────────

export type DuoStudents = { year: number | null; byProgram: Map<string, number>; byInst: Map<string, number> };

/**
 * «Ingeschrevenen … niveau opleiding» (wo и hbo): последний учебный год, сумма по городам — на программу (BRIN:CROHO) и на вуз.
 * Клетки 1–4 DUO публикует как 4 (защита данных), поэтому суммы могут быть чуть завышены.
 */
export function duoStudents(rows: Record<string, string>[]): DuoStudents {
  const year = rows.reduce<number | null>((m, r) => {
    const y = int(r.STUDIEJAAR);
    return y != null && (m == null || y > m) ? y : m;
  }, null);
  const byProgram = new Map<string, number>();
  const byInst = new Map<string, number>();
  for (const r of rows) {
    if (int(r.STUDIEJAAR) !== year) continue;
    const n = int(r.AANTAL_INGESCHREVENEN);
    const brin = r.INSTELLINGSCODE_ACTUEEL?.trim().toUpperCase();
    if (n == null || n < 0 || !brin) continue;
    byInst.set(brin, (byInst.get(brin) ?? 0) + n);
    const code = r.OPLEIDINGSCODE_ACTUEEL?.trim();
    if (code) byProgram.set(`${brin}:${code}`, (byProgram.get(`${brin}:${code}`) ?? 0) + n);
  }
  return { year, byProgram, byInst };
}

// ── Программы ───────────────────────────────────────────────────────────────

/** Уровень RIO: бакалавриат и магистратура WO/HBO, associate degree (2 года, EQF 5) — «другое»; постмагистерские и прочие — не берём. */
export function duoLevel(niveau: string): DegreeLevel | null {
  if (/^(HBO|WO)-BA$/.test(niveau)) return "bachelor";
  if (/^(HBO|WO)-MA$/.test(niveau)) return "master";
  if (niveau === "HBO-AD") return "other";
  return null;
}

const LANG: Record<string, string> = { NLD: "nl", ENG: "en", DEU: "de", FRA: "fr", SPA: "es", FRY: "fy" };

/** «ENG,NLD» → ["en", "nl"]. */
export function duoLanguages(v: string | null | undefined): string[] {
  return [...new Set((v ?? "").split(/[,;\s]+/).map((x) => LANG[x.trim().toUpperCase()]).filter((x): x is string => Boolean(x)))];
}

/** Направления ISCED-F 2013 (классификатор ЮНЕСКО) — по-русски: узкие (3 цифры), иначе широкие (2 цифры). */
const ISCED_NARROW: Record<string, string> = {
  "011": "Педагогика", "021": "Искусство", "022": "Гуманитарные науки", "023": "Языки и лингвистика",
  "031": "Социальные и поведенческие науки", "032": "Журналистика и информация", "041": "Бизнес и управление", "042": "Право",
  "051": "Биология", "052": "Экология и окружающая среда", "053": "Физика, химия и науки о Земле", "054": "Математика и статистика",
  "061": "Информатика и IT", "071": "Инженерия", "072": "Производство и переработка", "073": "Архитектура и строительство",
  "081": "Сельское хозяйство", "082": "Лесное хозяйство", "083": "Рыболовство", "084": "Ветеринария",
  "091": "Медицина и здравоохранение", "092": "Социальная работа", "101": "Сервис, туризм и спорт", "102": "Гигиена и охрана труда",
  "103": "Безопасность", "104": "Транспорт",
};
const ISCED_BROAD: Record<string, string> = {
  "00": "Общие программы", "01": "Педагогика", "02": "Искусство и гуманитарные науки", "03": "Социальные науки, журналистика и информация",
  "04": "Бизнес, управление и право", "05": "Естественные науки и математика", "06": "Информатика и IT", "07": "Инженерия, производство и строительство",
  "08": "Сельское хозяйство и ветеринария", "09": "Здравоохранение и социальная работа", "10": "Сервис",
};

export function iscedField(code: string | null | undefined): string | null {
  const c = (code ?? "").trim();
  if (!/^\d{3,}/.test(c)) return null;
  return ISCED_NARROW[c.slice(0, 3)] ?? ISCED_BROAD[c.slice(0, 2)] ?? null;
}

/** Нормативная длительность очной программы: 60 кредитов ECTS — один учебный год. */
export const monthsOfEcts = (ects: number | null) => (ects && ects > 0 ? Math.round((ects / 60) * 12) : null);

export type DuoSkip = { level: number; part_time: number; closed: number; no_institution: number; variant_without_offer: number; duplicate_of_offer: number; duplicate: number };

export interface DuoContext {
  insts: Map<string, DuoInst>;
  brin: { aanbieder: Map<string, string>; bestuur: Map<string, string> };
  students: DuoStudents;
  today: string;
  /** Поставщики со своим вузом в каталоге (DUO_PROVIDER_ROR): ключ вуза — ID поставщика, а не BRIN. */
  providers?: Set<string>;
}

/**
 * Строки «HO opleidingsoverzicht» → программы. Единица — предложение программы вузом (aangeboden opleiding: город, форма, язык);
 * программы CROHO, по которым предложение в RIO не заведено, — одной строкой на вуз (без города, формы и языка).
 * Заочные (deeltijd) и дуальные (duaal) не берём: они рассчитаны на работающих в Нидерландах.
 */
export function duoPrograms(rows: Record<string, string>[], ctx: DuoContext): { recs: ProgramRec[]; skipped: DuoSkip } {
  const skipped: DuoSkip = { level: 0, part_time: 0, closed: 0, no_institution: 0, variant_without_offer: 0, duplicate_of_offer: 0, duplicate: 0 };
  // ISCED и названия программ CROHO — для вариантов (у них поля пустые).
  const isced = new Map<string, { code: string; label: string | null }>();
  for (const r of rows) if (r.ERKENDEOPLEIDINGSCODE && r.ISCED_RUBRIEK) isced.set(r.ERKENDEOPLEIDINGSCODE, { code: r.ISCED_RUBRIEK, label: clip(r.RUBRIEKOMSCHRIJVING, 200) });
  const brinOf = (r: Record<string, string>) => (r.ONDERWIJSAANBIEDERID ? ctx.brin.aanbieder.get(r.ONDERWIJSAANBIEDERID) : null) ?? ctx.brin.bestuur.get(r.ONDERWIJSBESTUURID) ?? null;
  const crohoOf = (r: Record<string, string>) => r.ERKENDEOPLEIDINGSCODE || r.VARIANT_VAN || null;
  // Программы CROHO вуза, у которых есть предложение (любой формы): «голую» строку для них не дублируем.
  const offered = new Set<string>();
  for (const r of rows) {
    const b = r.ONDERWIJSAANBIEDERID ? brinOf(r) : null;
    const c = crohoOf(r);
    if (b && c) offered.add(`${b}:${c}`);
  }
  const recs: ProgramRec[] = [];
  // Одно предложение бывает заведено несколько раз (по набору на учебный год, по корпусу в том же городе, просто повтор):
  // берём одно на вуз, программу, название, город и язык — с самой ранней датой начала, при равенстве — с меньшим кодом.
  const seen = new Set<string>();
  const order = (r: Record<string, string>) => `${r.AANGEBODEN_OPLEIDING_BEGINDATUM ?? ""}|${r.AANGEBODEN_OPLEIDINGCODE ?? ""}`;
  const sorted = [...rows].sort((a, b) => order(a).localeCompare(order(b)));
  for (const r of sorted) {
    const level = duoLevel(r.NIVEAU ?? "");
    if (!level) { skipped.level++; continue; }
    const isOffer = Boolean(r.ONDERWIJSAANBIEDERID && r.AANGEBODEN_OPLEIDINGCODE);
    if (isOffer && r.VORM && r.VORM !== "VOLTIJD") { skipped.part_time++; continue; }
    if (!active(r.EINDDATUM, ctx.today) || !active(r.AANGEBODEN_OPLEIDING_EINDDATUM, ctx.today) || (r.LAATSTE_INSTROOMDATUM && r.LAATSTE_INSTROOMDATUM < ctx.today)) {
      skipped.closed++;
      continue;
    }
    const brin = brinOf(r);
    const inst = brin ? ctx.insts.get(brin) : undefined;
    if (!brin || !inst) { skipped.no_institution++; continue; }
    const croho = crohoOf(r);
    if (!isOffer) {
      if (r.SOORT === "VARIANT" || !croho) { skipped.variant_without_offer++; continue; }
      if (offered.has(`${brin}:${croho}`)) { skipped.duplicate_of_offer++; continue; }
    }
    const dupKey = isOffer
      ? [brin, croho, (r.EIGENNAAM || r.NAAM_LANG || "").trim().toLowerCase(), (r.ONDERWIJSLOCATIEPLAATS ?? "").trim().toLowerCase(), r.VOERTAAL].join("|")
      : `${brin}:${croho}`;
    if (seen.has(dupKey)) { skipped.duplicate++; continue; }
    seen.add(dupKey);
    const langs = isOffer ? duoLanguages(r.VOERTAAL) : [];
    const nameEn = clip(r.EIGENNAAM_ENGELS || r.INTERNATIONALE_NAAM, 300);
    const nameOwn = clip(r.EIGENNAAM || r.NAAM_LANG, 300);
    const name = (langs.includes("en") && nameEn) || nameOwn || nameEn;
    if (!name) continue;
    const ects = int(r.STUDIELAST);
    const field = (r.ISCED_RUBRIEK ? { code: r.ISCED_RUBRIEK, label: clip(r.RUBRIEKOMSCHRIJVING, 200) } : null) ?? (croho ? isced.get(croho) : undefined) ?? null;
    const students = croho ? ctx.students.byProgram.get(`${brin}:${croho}`) ?? null : null;
    const city = isOffer ? duoCity(r.ONDERWIJSLOCATIEPLAATS) : null;
    const web = (r.WEBSITE ?? "").trim();
    const provider = isOffer && ctx.providers?.has(r.ONDERWIJSAANBIEDERID) ? r.ONDERWIJSAANBIEDERID : null;
    recs.push({
      instKey: provider ?? brin,
      instName: provider ? clip(r.ONDERWIJSAANBIEDER_NAAM, 300) ?? inst.name : inst.name,
      city: inst.city,
      host: provider ? null : inst.host,
      row: {
        external_key: isOffer ? `nl_duo:${r.AANGEBODEN_OPLEIDINGCODE}` : `nl_duo:croho:${brin}:${croho}`,
        source_id: DUO_SOURCE,
        institution_name: provider ? clip(r.ONDERWIJSAANBIEDER_NAAM, 300) ?? inst.name : inst.name,
        country_code: "NL",
        city,
        name,
        degree_level: level,
        field: iscedField(field?.code),
        languages: langs,
        duration_months: monthsOfEcts(ects),
        study_mode: isOffer ? "очная" : null,
        official_url: /^https?:\/\//i.test(web) ? web.slice(0, 500) : null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: null,
        extra: {
          croho,
          brin,
          provider: provider ?? undefined,
          level: r.NIVEAU,
          // wo — исследовательский университет, hbo — университет прикладных наук (hogeschool).
          track: r.NIVEAU.startsWith("WO") ? "wo" : "hbo",
          ects,
          isced: field?.code ?? null,
          isced_nl: field?.label ?? null,
          name_nl: nameOwn !== name ? nameOwn : undefined,
          name_en: nameEn && nameEn !== name ? nameEn : undefined,
          variant_of: r.SOORT === "VARIANT" ? r.VARIANT_VAN || null : undefined,
          accreditation: r.ERKENNER || null,
          // Нет предложения в RIO: город, форма и язык не указаны — сверить на сайте вуза.
          offer_registered: isOffer,
          first_intake: r.EERSTE_INSTROOMDATUM || undefined,
          last_intake: r.LAATSTE_INSTROOMDATUM || undefined,
          // Studiekeuzecheck — проверка выбора программы перед зачислением (обязательна / применяется).
          study_choice_check: r.STUDIEKEUZECHECK === "STUDIEKEUZE_CHECK_VERPLICHT" ? "обязательна" : r.STUDIEKEUZECHECK === "STUDIEKEUZE_CHECK_VAN_TOEPASSING" ? "применяется" : undefined,
          // Студенты программы CROHO в этом вузе на 1 октября (все города и формы обучения вместе).
          students,
          students_year: students != null ? ctx.students.year : undefined,
        },
      },
    });
  }
  return { recs, skipped };
}
