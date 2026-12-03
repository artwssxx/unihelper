// Национальные открытые данные Европы (источники владельца): чистый разбор выгрузок в программы catalog_programs и факты вузов.
//   Швеция   — Skolverket, Susa-navet (API EMIL 3, CC0): программы вузов (уровень, язык, плата для граждан вне ЕС/ЕЭЗ, срок подачи).
//   Норвегия — HK-dir, DBH (API DBH-data, NLOD 2.0): студенты, иностранные студенты, преподаватели (ставки), программы, места и
//              проходные баллы Samordna opptak.
//   Португалия — DGEEC, Infocursos (база курсов вузов): программы с числом студентов и иностранцев, средний балл поступивших.
// Запись и сопоставление с вузами — scripts/ingest/europeNational.ts.

import { normName } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";

const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
const numOf = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const intOf = (v: unknown): number | null => {
  const n = numOf(v);
  return n == null ? null : Math.round(n);
};
/** «UPPSALA» → «Uppsala», «GÖTEBORG» → «Göteborg»; смешанный регистр не трогаем. */
export function titleCity(s: string | null | undefined): string | null {
  const t = clip(s, 120);
  if (!t || /\d/.test(t)) return null;
  return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase()) : t;
}
const yearOf = (y: number) => `${y}/${String(y + 1).slice(2)}`;

// ── Швеция: Susa-navet (EMIL 3) ─────────────────────────────────────────────

export const SE_SOURCE = "se_susa_navet";
type LangStr = { strings?: { lang: string; value: string }[] } | null | undefined;
type LangUrl = { urls?: { lang: string; value: string }[] } | null | undefined;

/** Текст на нужном языке (swe/eng); без языка — первый. */
export function langText(v: LangStr, lang?: "swe" | "eng"): string | null {
  const s = v?.strings ?? [];
  const hit = lang ? s.find((x) => x.lang === lang) : s[0];
  return clip(hit?.value, 400);
}
function langUrl(v: LangUrl, lang: "swe" | "eng"): string | null {
  const u = v?.urls?.find((x) => x.lang === lang)?.value?.trim();
  return u && /^https?:\/\//i.test(u) ? u : null;
}

export interface SusaInfo {
  id: string;
  content: {
    code?: string;
    title?: LangStr;
    url?: LangUrl;
    credits?: { credits?: number | null } | null;
    degrees?: LangStr[];
    configuration?: { code?: string };
    resultIsDegree?: boolean;
    educationLevels?: { code?: string }[];
  };
}
export interface SusaEvent {
  id: string;
  content: {
    education: string;
    providers?: string[];
    url?: LangUrl;
    isCancelled?: boolean | null;
    distance?: unknown;
    languageOfInstructions?: string[];
    paceOfStudy?: { percentage?: number | null } | null;
    timeOfStudy?: { code?: string } | null;
    execution?: { start?: string; end?: string } | null;
    application?: { code?: string; first?: string; last?: string } | null;
    locations?: { areaCode?: string; studyLocation?: LangStr }[];
    extensions?: {
      itdistance?: boolean;
      tuitionFee?: { value?: boolean; first?: number | null; total?: number | null } | null;
      startPeriod?: { period?: { year?: string; semester?: string } } | null;
      admissionDetails?: { admissionRoundId?: string } | null;
      applicationDetails?: { visibleToInternationalApplicants?: boolean; visibleToSwedishApplicants?: boolean } | null;
    }[];
  };
}
export interface SusaProvider {
  id: string;
  content: { name?: LangStr; url?: LangUrl; visitAddresses?: { town?: string }[] };
}

/** Вуз (организатор) Susa-navet: шведское и английское название, сайт, город. Полицейская подготовка (p.pu.*) — не вуз. */
export interface SeProvider { id: string; nameSv: string; nameEn: string | null; host: string | null; city: string | null }
export function seProvider(p: SusaProvider, hostOf: (u: string | null) => string | null): SeProvider | null {
  if (!p.id.startsWith("p.uoh.")) return null;
  const nameSv = langText(p.content.name, "swe") ?? langText(p.content.name);
  if (!nameSv) return null;
  const nameEn = langText(p.content.name, "eng");
  const addr = p.content.visitAddresses?.[0];
  return {
    id: p.id, nameSv, nameEn: nameEn && nameEn !== nameSv ? nameEn : null,
    host: hostOf(langUrl(p.content.url, "swe") ?? langUrl(p.content.url, "eng")),
    city: titleCity(addr?.town),
  };
}

const SE_LANG: Record<string, string> = { swe: "sv", eng: "en", ger: "de", deu: "de", fre: "fr", fra: "fr", spa: "es", fin: "fi", nor: "no", dan: "da", ita: "it", ara: "ar", chi: "zh", zho: "zh", rus: "ru", smi: "se" };

/** Уровень программы: förutbildning — подготовительный год; grundavancerad ≥ 270 hp — интегрированная магистратура (вход после школы). */
export function seLevel(level: string | undefined, credits: number | null, isDegree: boolean, title = ""): { level: DegreeLevel; integrated: boolean } {
  if (level === "förutbildning") return { level: "foundation", integrated: false };
  // Магистерская программа без отметки о степени в записи — по названию («Master's programme», «Masterprogram»).
  if (level === "avancerad") return { level: isDegree || (credits != null && credits >= 60 && /\bmaster|magister/i.test(title)) ? "master" : "other", integrated: false };
  if (level === "grundavancerad" && isDegree && credits != null && credits >= 180) return { level: "bachelor", integrated: credits >= 270 };
  if (level === "grund" && isDegree && credits != null && credits >= 180) return { level: "bachelor", integrated: false };
  return { level: "other", integrated: false };
}

/** «HT» 2027 → набор 2027/28, «VT» 2027 → 2026/27 (весенний семестр — второй в учебном году). */
export function seAcademicYear(year: string | undefined, semester: string | undefined): string | null {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2000) return null;
  return semester === "VT" ? yearOf(y - 1) : yearOf(y);
}

type Offering = { info: SusaInfo; ev: SusaEvent };
const extOf = (e: SusaEvent) => e.content.extensions?.[0] ?? {};
const termOf = (e: SusaEvent) => {
  const p = extOf(e).startPeriod?.period;
  return { year: p?.year, semester: p?.semester, sort: Number(p?.year ?? 0) * 10 + (p?.semester === "HT" ? 2 : 1) };
};

/** Представительное предложение: ближайший незакрытый приём (сначала международный), иначе самый поздний старт. */
export function pickOffering(offers: Offering[], today: string): Offering {
  const open = offers.filter((o) => (o.ev.content.application?.last ?? "") >= today);
  if (open.length) {
    const intl = open.filter((o) => extOf(o.ev).applicationDetails?.visibleToInternationalApplicants);
    const pool = intl.length ? intl : open;
    return [...pool].sort((a, b) => (a.ev.content.application!.last! < b.ev.content.application!.last! ? -1 : 1))[0];
  }
  return [...offers].sort((a, b) => termOf(b.ev).sort - termOf(a.ev).sort)[0];
}

function seStudyMode(e: SusaEvent): string | null {
  const parts: string[] = [];
  const distance = Boolean(e.content.distance) || extOf(e).itdistance === true;
  parts.push(distance ? "дистанционно" : "очно");
  const pace = e.content.paceOfStudy?.percentage;
  if (typeof pace === "number" && pace > 0 && pace < 100) parts.push(`неполная нагрузка ${pace}%`);
  const t = e.content.timeOfStudy?.code;
  if (t === "kväll") parts.push("вечером");
  else if (t === "blandad") parts.push("смешанное время занятий");
  return parts.join(", ");
}

/** Город из места учёбы: «Campus Karlskrona» → «Karlskrona», «Uppsala» → «Uppsala»; «Distans», «Valfri ort» и составные — null. */
export function seCity(where: string | null): string | null {
  const w = (where ?? "").replace(/^campus\s+/i, "").trim();
  return /^\p{Lu}[\p{Ll}-]+$/u.test(w) && !/^(distans|ort|valfri|internet|online)$/i.test(w) ? w : null;
}

export const SE_FEE_NOTE = "для граждан стран вне ЕС/ЕЭЗ и Швейцарии";

/**
 * Программы (configuration = program) по вузам: одна строка на «вуз + код программы», представительное предложение —
 * ближайший открытый приём. Плата из источника — за всю программу и первый взнос; в год считаем как всё / (hp / 60).
 */
export function sePrograms(infos: SusaInfo[], events: SusaEvent[], providers: Map<string, SeProvider>, today: string): { recs: ProgramRec[]; skipped: Record<string, number> } {
  const skipped = { not_program: 0, no_provider: 0, cancelled: 0, no_code: 0, stale: 0 };
  const staleBefore = (Number(today.slice(0, 4)) - 1) * 10 + 2;
  const byId = new Map<string, SusaInfo>();
  for (const i of infos) {
    if (i.content.configuration?.code !== "program") { skipped.not_program++; continue; }
    byId.set(i.id, i);
  }
  // Программа = код у вуза; наборы разных лет под разными кодами (DVAAN → DVAAO) с тем же названием и объёмом — тоже она.
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (a: string, b: string) => {
    for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x);
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const offersOf = new Map<string, Offering[]>();
  for (const ev of events) {
    const info = byId.get(ev.content.education);
    if (!info) continue;
    if (ev.content.isCancelled) { skipped.cancelled++; continue; }
    const prov = ev.content.providers?.[0];
    if (!prov || !providers.has(prov)) { skipped.no_provider++; continue; }
    const code = info.content.code?.trim();
    if (!code) { skipped.no_code++; continue; }
    const key = `${prov}|code|${code}`;
    const hp = numOf(info.content.credits?.credits ?? null) ?? "";
    union(key, key);
    for (const l of ["eng", "swe"] as const) {
      const title = langText(info.content.title, l);
      if (title) union(key, `${prov}|${l}|${normName(title)}|${hp}`);
    }
    offersOf.set(key, [...(offersOf.get(key) ?? []), { info, ev }]);
  }
  const groups = new Map<string, Offering[]>();
  for (const [key, offers] of offersOf) {
    const root = find(key);
    groups.set(root, [...(groups.get(root) ?? []), ...offers]);
  }
  const recs: ProgramRec[] = [];
  for (const [k, offers] of groups) {
    const provId = k.split("|")[0];
    const p = providers.get(provId)!;
    const { info, ev } = pickOffering(offers, today);
    const c = info.content;
    const code = c.code!.trim();
    const codes = [...new Set(offers.map((o) => o.info.content.code!.trim()))];
    const credits = numOf(c.credits?.credits ?? null);
    const titleSv = langText(c.title, "swe");
    const titleEn = langText(c.title, "eng");
    const lv = seLevel(c.educationLevels?.[0]?.code, credits, c.resultIsDegree === true, `${titleEn ?? ""} ${titleSv ?? ""}`);
    const name = titleEn ?? titleSv;
    if (!name) continue;
    // Программа без наборов с осени прошлого года — вероятно, закрыта: не берём.
    const term = termOf(ev);
    if (term.sort < staleBefore) { skipped.stale++; continue; }
    // Языки — по свежим предложениям (с прошлого года): старые наборы могли идти на другом языке.
    const recent = offers.filter((o) => termOf(o.ev).sort >= term.sort - 10);
    const langs = [...new Set([ev, ...recent.map((o) => o.ev)].flatMap((e) => e.content.languageOfInstructions ?? []).map((l) => SE_LANG[l]).filter((l): l is string => Boolean(l)))];
    const x = extOf(ev);
    const pace = ev.content.paceOfStudy?.percentage ?? 100;
    const fee = x.tuitionFee?.value ? x.tuitionFee : null;
    const total = numOf(fee?.total ?? null);
    const first = numOf(fee?.first ?? null);
    const annual = total != null && total > 0 && credits && credits >= 30 ? Math.round(total / (credits / 60)) : null;
    const loc = ev.content.locations?.[0];
    const where = langText(loc?.studyLocation, "swe");
    const city = seCity(where);
    const intl = offers.some((o) => extOf(o.ev).applicationDetails?.visibleToInternationalApplicants);
    recs.push({
      instKey: provId,
      instName: p.nameEn ?? p.nameSv,
      city: p.city,
      host: p.host,
      row: {
        external_key: `${SE_SOURCE}:${provId.replace(/^p\.uoh\./, "")}:${code}`,
        source_id: SE_SOURCE,
        institution_name: p.nameEn ?? p.nameSv,
        country_code: "SE",
        city,
        name: clip(name, 300)!,
        degree_level: lv.level,
        field: null,
        languages: langs,
        duration_months: credits && pace > 0 ? Math.max(1, Math.round((credits / 60) * 12 * (100 / pace))) : null,
        study_mode: seStudyMode(ev),
        official_url: langUrl(ev.content.url, "eng") ?? langUrl(ev.content.url, "swe") ?? langUrl(c.url, "eng") ?? langUrl(c.url, "swe"),
        tuition_min: annual,
        tuition_max: annual,
        currency: annual != null ? "SEK" : null,
        tuition_note: annual != null
          ? `за год обучения (60 hp) ${SE_FEE_NOTE}; вся программа ${credits} hp — ${Math.round(total!).toLocaleString("ru-RU")} SEK${first ? `, первый взнос ${Math.round(first).toLocaleString("ru-RU")} SEK` : ""}`
          : null,
        academic_year: seAcademicYear(term.year, term.semester),
        extra: {
          program_code: code,
          program_codes: codes.length > 1 ? codes.sort() : undefined,
          provider_id: provId,
          name_sv: titleEn && titleSv && titleSv !== titleEn ? titleSv : undefined,
          degree: c.degrees?.[0] ? langText(c.degrees[0], "swe") ?? langText(c.degrees[0]) : null,
          level_sv: c.educationLevels?.[0]?.code ?? null,
          credits_hp: credits,
          integrated_master: lv.integrated || undefined,
          start_term: term.year ? `${term.semester ?? ""} ${term.year}`.trim() : null,
          application_opens: ev.content.application?.first ?? null,
          application_deadline: ev.content.application?.last ?? null,
          application_code: ev.content.application?.code ?? null,
          admission_round: x.admissionDetails?.admissionRoundId ?? null,
          international_round: intl,
          tuition_total: total,
          tuition_first_installment: first,
          tuition_payer: total != null ? SE_FEE_NOTE : undefined,
          location: where,
          offerings: offers.length,
        },
      },
    });
  }
  return { recs, skipped };
}

// ── Норвегия: DBH ───────────────────────────────────────────────────────────

export const NO_SOURCE = "no_dbh";
export type DbhRow = Record<string, string | number | null>;
const s = (v: unknown) => (v == null ? "" : String(v).trim());

/** Вузы DBH: действующие университеты, государственные и частные высшие школы (+ UNIS); органы и студенческие союзы — нет. */
export const NO_INST_TYPES = new Set(["02", "11", "12", "82", "83"]);
export interface NoInst { code: string; name: string; short: string | null; type: string; host: string | null }
/** Официальные сайты вузов, чьё норвежское название в каталоге (ROR) не записано: для сопоставления по домену. */
export const NO_DBH_HOST: Record<string, string> = { "0217": "samas.no", "1174": "nord.no", "1409": "noroff.no", "8221": "mf.no", "8225": "rshoyskolen.no" };
export function noInstitutions(rows: DbhRow[]): NoInst[] {
  const out: NoInst[] = [];
  for (const r of rows) {
    const code = s(r["Institusjonskode"]);
    const type = s(r["Institusjonstypekode"]);
    const until = s(r["Gyldig til"]);
    if (!code || code.startsWith("-") || (until && until !== "99999")) continue;
    if (!NO_INST_TYPES.has(type) && code !== "9205") continue;
    const name = clip(s(r["Institusjonsnavn"]), 300);
    if (!name) continue;
    out.push({ code, name, short: clip(s(r["Kortnavn"]), 40), type, host: NO_DBH_HOST[code] ?? null });
  }
  return out;
}

const maxYear = (rows: DbhRow[]): number | null => {
  const ys = rows.map((r) => Number(r["Årstall"])).filter((y) => Number.isInteger(y) && y > 1990);
  return ys.length ? Math.max(...ys) : null;
};

/** Последний осенний семестр (3 = høst) с данными: { год, вуз → число }. */
export function noLatestAutumn(rows: DbhRow[], field = "Antall totalt"): { year: number | null; byInst: Map<string, number> } {
  const autumn = rows.filter((r) => s(r["Semester"]) === "3");
  const year = maxYear(autumn);
  const byInst = new Map<string, number>();
  for (const r of autumn) {
    if (Number(r["Årstall"]) !== year) continue;
    const v = intOf(r[field]);
    const k = s(r["Institusjonskode"]);
    if (v != null && k) byInst.set(k, (byInst.get(k) ?? 0) + v);
  }
  return { year, byInst };
}

/** Категории должностей DBH: UN1 — преподаватели и исследователи, UN3 — руководители, UN4 — прочие преподавательские; UN2 (стипендиаты, постдоки) — нет. */
export const NO_ACADEMIC_CATEGORIES = new Set(["UN1", "UN3", "UN4"]);
export function noAcademicStaff(rows: DbhRow[], categoryOf: Map<string, string>): { year: number | null; byInst: Map<string, number> } {
  const year = maxYear(rows);
  const sum = new Map<string, number>();
  for (const r of rows) {
    if (Number(r["Årstall"]) !== year) continue;
    if (!NO_ACADEMIC_CATEGORIES.has(categoryOf.get(s(r["Stillingskode"])) ?? "")) continue;
    const v = numOf(r["Antall årsverk"]);
    const k = s(r["Institusjonskode"]);
    if (v != null && k) sum.set(k, (sum.get(k) ?? 0) + v);
  }
  return { year, byInst: new Map([...sum].map(([k, v]) => [k, Math.round(v)])) };
}

const NO_LEVEL: Record<string, { level: DegreeLevel; integrated?: boolean; professional?: boolean }> = {
  B3: { level: "bachelor" }, B4: { level: "bachelor" },
  M2: { level: "master" }, MX: { level: "master" },
  M5: { level: "bachelor", integrated: true },
  PR: { level: "bachelor", professional: true },
  FU: { level: "phd" },
};
const NO_LANG: Record<string, string> = { NOR: "no", ENG: "en", FRE: "fr", GER: "de", SPA: "es", ITA: "it", RUS: "ru", SME: "se", FIN: "fi", SWE: "sv", DAN: "da", CHI: "zh", JPN: "ja", ARA: "ar" };
/** Вторая цифра кода NUS (Statistisk sentralbyrå) — область знаний. */
const NUS_FIELD: Record<string, string> = {
  "0": "Общие программы", "1": "Гуманитарные науки и искусство", "2": "Педагогика и подготовка учителей", "3": "Общественные науки и право",
  "4": "Экономика и управление", "5": "Естественные и технические науки", "6": "Здравоохранение, социальная работа и спорт",
  "7": "Сельское, лесное и рыбное хозяйство", "8": "Транспорт, безопасность и сервис",
};
export const noField = (nus: string) => (/^\d{6}$/.test(nus) ? NUS_FIELD[nus[1]] ?? null : null);
const NO_MODE: Record<string, string> = { "4": "очно", "5": "онлайн и очные сессии", "6": "онлайн" };

/** Места и проходные баллы Samordna opptak по программе: последний год с местами, балл — последний ненулевой. */
export interface NoPlaces { year: number; places: number | null; cutoff: number | null; cutoffPrimary: number | null; cutoffYear: number | null; allAdmitted: boolean; national: boolean }
export function noPlaces(rows: DbhRow[]): Map<string, NoPlaces> {
  const byKey = new Map<string, DbhRow[]>();
  for (const r of rows) {
    if (s(r["Semester"]) !== "3") continue;
    const k = `${s(r["Institusjonskode"])}|${s(r["Studieprogramkode"])}`;
    byKey.set(k, [...(byKey.get(k) ?? []), r]);
  }
  const out = new Map<string, NoPlaces>();
  for (const [k, rs] of byKey) {
    const years = [...new Set(rs.map((r) => Number(r["Årstall"])))].sort((a, b) => b - a);
    const latest = rs.filter((r) => Number(r["Årstall"]) === years[0]);
    const places = latest.reduce<number | null>((m, r) => (intOf(r["Antall studieplasser"]) != null ? (m ?? 0) + intOf(r["Antall studieplasser"])! : m), null);
    let cutoff: number | null = null, cutoffPrimary: number | null = null, cutoffYear: number | null = null, allAdmitted = false;
    for (const y of years) {
      const nat = rs.filter((r) => Number(r["Årstall"]) === y && s(r["Opptakstype"]) === "N" && numOf(r["Poenggrense ordinær kvote"]) != null);
      if (!nat.length) continue;
      const ord = numOf(nat[0]["Poenggrense ordinær kvote"])!;
      cutoffYear = y;
      if (ord > 0) { cutoff = ord; cutoffPrimary = numOf(nat[0]["Poenggrense primærkvote"]); } else allAdmitted = true;
      break;
    }
    out.set(k, { year: years[0], places, cutoff, cutoffPrimary: cutoffPrimary && cutoffPrimary > 0 ? cutoffPrimary : null, cutoffYear, allAdmitted, national: rs.some((r) => s(r["Opptakstype"]) === "N") });
  }
  return out;
}

export const NO_CUTOFF_NOTE = "Конкурсный балл Samordna opptak (норвежская шкала: средняя оценка школы × 10 + доп. баллы); для поступающих после норвежской/северной школы, иностранцы обычно подают отдельно.";

/** Программы DBH (таблица 347) за осень года `year`: действующие, не курсы повышения квалификации. */
export function noPrograms(rows: DbhRow[], insts: Map<string, NoInst>, year: number, places: Map<string, NoPlaces>): { recs: ProgramRec[]; skipped: Record<string, number> } {
  const skipped = { level: 0, ended: 0, further_ed: 0, no_inst: 0, dup: 0 };
  const seen = new Set<string>();
  const recs: ProgramRec[] = [];
  for (const r of rows) {
    if (Number(r["Årstall"]) !== year || s(r["Semester"]) !== "3") continue;
    const inst = insts.get(s(r["Institusjonskode"]));
    if (!inst) { skipped.no_inst++; continue; }
    const lv = NO_LEVEL[s(r["Nivåkode"])];
    if (!lv) { skipped.level++; continue; }
    if (s(r["Videreutd."]) && s(r["Videreutd."]) !== "0") { skipped.further_ed++; continue; }
    const until = Number(s(r["Tilbys til"]) || "99999");
    if (until < year * 10 + 3) { skipped.ended++; continue; }
    const code = s(r["Studieprogramkode"]);
    const name = clip(s(r["Studieprogramnavn"]), 300);
    if (!code || !name) continue;
    const key = `${inst.code}|${code}`;
    if (seen.has(key)) { skipped.dup++; continue; }
    seen.add(key);
    const credits = numOf(r["Studiepoeng"]);
    const share = numOf(r["Andel av heltid"]) ?? 1;
    const lang = NO_LANG[s(r["Underv.språk"])];
    const mode = [NO_MODE[s(r["Organisering_kode"])], share > 0 && share < 1 ? `неполная нагрузка ${Math.round(share * 100)}%` : null].filter(Boolean).join(", ");
    const pl = places.get(key);
    recs.push({
      instKey: inst.code,
      instName: inst.name,
      city: null,
      host: null,
      row: {
        external_key: `${NO_SOURCE}:${inst.code}:${code}`,
        source_id: NO_SOURCE,
        institution_name: inst.name,
        country_code: "NO",
        city: null,
        name,
        degree_level: lv.level,
        field: noField(s(r["NUS-kode"])),
        languages: lang ? [lang] : [],
        duration_months: credits && share > 0 ? Math.round((credits / 60) * 12 / share) : null,
        study_mode: mode || null,
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: yearOf(year),
        extra: {
          program_code: code,
          level_code: s(r["Nivåkode"]),
          level_no: clip(s(r["Nivånavn"]), 120),
          credits_ects: credits,
          integrated_master: lv.integrated || undefined,
          professional_degree: lv.professional || undefined,
          department: clip(s(r["Avdelingsnavn"]), 200),
          nus_code: s(r["NUS-kode"]) || null,
          quota_total: pl?.places ?? undefined,
          places_year: pl?.places != null ? pl.year : undefined,
          national_admission: pl?.national || undefined,
          cutoff_score: pl?.cutoff ?? undefined,
          cutoff_primary: pl?.cutoffPrimary ?? undefined,
          cutoff_year: pl?.cutoff != null ? pl.cutoffYear : undefined,
          cutoff_all_admitted: pl?.allAdmitted || undefined,
          cutoff_note: pl?.cutoff != null || pl?.allAdmitted ? NO_CUTOFF_NOTE : undefined,
        },
      },
    });
  }
  return { recs, skipped };
}

// ── Португалия: Infocursos (DGEEC) ──────────────────────────────────────────

export const PT_SOURCE = "pt_infocursos";
/** Официальные сайты вузов (код DGES), чьё название в каталоге (ROR) записано иначе: для сопоставления по домену. */
export const PT_HOST: Record<string, string> = {
  "2100": "autonoma.pt", "4091": "esscvp.eu", "4097": "santamariasaude.pt", "4098": "esesjcluny.pt", "4155": "ipam.pt",
  "4270": "isce.pt", "4298": "iseclisboa.pt", "4450": "ispa.pt", "4460": "isave.pt", "4530": "istec.pt",
};

/** Лист Infocursos → записи: строка заголовка начинается с «Estabelecimento», строки без кода вуза (сноски) — пропуск. */
export function ptRecords(rows: string[][]): Record<string, string>[] {
  const hi = rows.findIndex((r, i) => i < 10 && (r[0] ?? "").trim() === "Estabelecimento");
  if (hi < 0) return [];
  const head = rows[hi].map((h) => h.trim());
  return rows.slice(hi + 1)
    .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()] as const).filter(([h]) => h)))
    .filter((r) => /^\d{3,5}$/.test(r.CodigoEstabelecimento ?? ""));
}

export function ptLevel(grau: string): { level: DegreeLevel; integrated: boolean } | null {
  const g = grau.toLowerCase();
  if (g.startsWith("preparatórios")) return null;
  if (g.startsWith("licenciatura")) return { level: "bachelor", integrated: false };
  if (g.startsWith("mestrado integrado")) return { level: "bachelor", integrated: true };
  if (g.startsWith("mestrado")) return { level: "master", integrated: false };
  if (g.includes("ctesp") || g.includes("técnico superior profissional")) return { level: "other", integrated: false };
  return null;
}
const ptKey = (r: Record<string, string>) => `${r.CodigoEstabelecimento}-${r.CodigoUnidadeOrganica || r.CodigoEstabelecimento}-${r.CodigoCurso}`;
/** Обучение на английском — только если это сказано в названии курса. */
export const ptEnglish = (name: string) => /ensino em ingl[eê]s|lecionad[oa] em ingl[eê]s|taught in english|\(english\)/i.test(name);

export interface PtSheets { nationality: Record<string, string>[]; completion: Record<string, string>[]; entry: Record<string, string>[]; unemployment: Record<string, string>[] }

/** Курсы (лист «Inscritos por Nacionalidade» — все действующие курсы) + срок, средний балл поступивших, выпуск вовремя, безработица. */
export function ptPrograms(sh: PtSheets): { recs: ProgramRec[]; year: string | null; skipped: Record<string, number> } {
  const skipped = { level: 0, dup: 0 };
  const index = (rows: Record<string, string>[]) => new Map(rows.map((r) => [ptKey(r), r]));
  const completion = index(sh.completion);
  const entry = index(sh.entry);
  const unemployment = index(sh.unemployment);
  const seen = new Set<string>();
  const recs: ProgramRec[] = [];
  let year: string | null = null;
  // Последний год с баллами поступивших (колонки NotaIngressoMedia<год>).
  const entryYears = [...new Set(sh.entry.flatMap((r) => Object.keys(r)).map((k) => /^NotaIngressoMedia(\d{4})$/.exec(k)?.[1]).filter((y): y is string => Boolean(y)))].sort().reverse();
  for (const r of sh.nationality) {
    const lv = ptLevel(r.Grau ?? "");
    if (!lv) { skipped.level++; continue; }
    const key = ptKey(r);
    if (seen.has(key)) { skipped.dup++; continue; }
    seen.add(key);
    const name = clip(r.NomeCurso, 300);
    if (!name) continue;
    year ??= r.AnoLetivo || null;
    const c = completion.get(key);
    const e = entry.get(key);
    const u = unemployment.get(key);
    const dur = intOf(c?.DuracaoCurso);
    const ey = entryYears.find((y) => numOf(e?.[`NotaIngressoMedia${y}`]) != null) ?? null;
    const unit = clip(r.UnidadeOrganica, 200);
    recs.push({
      instKey: r.CodigoEstabelecimento,
      instName: clip(r.Estabelecimento, 300)!,
      city: null,
      host: null,
      row: {
        external_key: `${PT_SOURCE}:${key}`,
        source_id: PT_SOURCE,
        institution_name: clip(r.Estabelecimento, 300)!,
        country_code: "PT",
        city: null,
        name,
        degree_level: lv.level,
        field: null,
        languages: ptEnglish(name) ? ["en"] : [],
        duration_months: dur && dur > 0 && dur <= 7 ? dur * 12 : null,
        study_mode: null,
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: r.AnoLetivo || null,
        extra: {
          course_code: r.CodigoCurso,
          unit: unit && unit !== r.Estabelecimento ? unit : undefined,
          unit_code: r.CodigoUnidadeOrganica || undefined,
          degree_pt: r.Grau,
          integrated_master: lv.integrated || undefined,
          public: r.Natureza ? /p[uú]blico/i.test(r.Natureza) : undefined,
          type_pt: r.TipoEnsino || undefined,
          students_enrolled: intOf(r.NumeroInscritos) ?? undefined,
          students_foreign: intOf(r.NumeroEstrangeiros) ?? undefined,
          students_year: r.AnoLetivo || undefined,
          avg_entry_grade: ey ? numOf(e![`NotaIngressoMedia${ey}`]) : undefined,
          avg_entry_percentile: ey ? numOf(e![`PercentilMedio${ey}`]) ?? undefined : undefined,
          cna_enrolled: ey ? intOf(e![`NumeroMatriculadosCNA${ey}`]) ?? undefined : undefined,
          entry_year: ey ? Number(ey) : undefined,
          entry_note: ey ? "Средний балл поступивших через Concurso Nacional de Acesso (шкала 0–20) и средний перцентиль (0–1) среди всех зачисленных по тем же экзаменам; это не проходной балл" : undefined,
          completion_on_time: numOf(c?.PercentagemConclusaoTempoEsperado) != null ? numOf(c!.PercentagemConclusaoTempoEsperado)! / 100 : undefined,
          completion_cohort: c?.AnoInscritosPrimeiroAnoPrimeiraVez || undefined,
          registered_unemployment: numOf(u?.TaxaDesempregoRegistadoCurso) != null ? numOf(u!.TaxaDesempregoRegistadoCurso)! / 100 : undefined,
        },
      },
    });
  }
  return { recs, year, skipped };
}

/** Итоги по вузу: сумма студентов и иностранцев по курсам Infocursos (только курсы с числом студентов). */
export function ptTotals(rows: Record<string, string>[]): Map<string, { total: number; foreign: number; courses: number; year: string | null }> {
  const out = new Map<string, { total: number; foreign: number; courses: number; year: string | null }>();
  const seen = new Set<string>();
  for (const r of rows) {
    const key = ptKey(r);
    if (seen.has(key) || !ptLevel(r.Grau ?? "")) continue;
    seen.add(key);
    const t = intOf(r.NumeroInscritos);
    if (t == null) continue;
    const o = out.get(r.CodigoEstabelecimento) ?? { total: 0, foreign: 0, courses: 0, year: r.AnoLetivo || null };
    o.total += t;
    o.foreign += intOf(r.NumeroEstrangeiros) ?? 0;
    o.courses++;
    out.set(r.CodigoEstabelecimento, o);
  }
  return out;
}
