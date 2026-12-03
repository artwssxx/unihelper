// Финляндия — Opintopolku / Studyinfo (Opetushallitus, konfo-backend): программы бакалавриата и магистратуры университетов
// и университетов прикладных наук (UAS) с обучением на английском — язык, длительность, плата для студентов не из ЕС/ЕЭЗ,
// стипендия вуза (в процентах платы). Чистые функции; загрузка и запись — scripts/ingest/studyinfo.ts.

import { iscedLabel } from "./isced";
import { hostOf } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";

type Rec = Record<string, unknown>;
type Lang = { fi?: string; sv?: string; en?: string };

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null);
const clip = (v: unknown, n: number) => str(v)?.slice(0, n) ?? null;
const obj = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const arr = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
/** Название: английское, если есть, иначе финское, шведское. */
export const nameOf = (v: unknown): string | null => {
  const l = obj(v) as Lang;
  return str(l.en) ?? str(l.fi) ?? str(l.sv);
};

/** Виды программ поиска konfo: kandi — бакалавриат университета, kandi-ja-maisteri — бакалавриат с продолжением в магистратуре. */
export const SI_TYPES: Record<string, { level: DegreeLevel; label: string; combined?: boolean }> = {
  kandi: { level: "bachelor", label: "bachelor (university)" },
  "kandi-ja-maisteri": { level: "bachelor", label: "bachelor + master (university)", combined: true },
  maisteri: { level: "master", label: "master (university)" },
  "amk-alempi": { level: "bachelor", label: "bachelor (UAS)" },
  "amk-ylempi": { level: "master", label: "master (UAS)" },
};

/** Код языка обучения «oppilaitoksenopetuskieli_4#2» → ISO 639-1 (3 — финский и шведский). */
export function siLangs(codes: unknown): string[] {
  const map: Record<string, string[]> = { "1": ["fi"], "2": ["sv"], "3": ["fi", "sv"], "4": ["en"], "5": ["se"] };
  const out = new Set<string>();
  for (const c of arr(codes)) for (const l of map[String(c.koodiUri ?? "").match(/_(\d+)/)?.[1] ?? ""] ?? []) out.add(l);
  return [...out];
}

const MODE: Record<string, string> = { "1": "очно", "2": "дистанционно", "3": "онлайн", "4": "смешанно", "5": "самостоятельно" };

/** Плата за учебный год для студентов не из ЕС/ЕЭЗ/Швейцарии (lukuvuosimaksu), EUR. */
export function siTuition(opetus: Rec): number | null {
  const fees = arr(opetus.maksut).filter((m) => /^lukuvuosimaksu/.test(String(m.maksullisuustyyppi)));
  const vals = fees.map((m) => Number(m.maksunMaara)).filter((n) => Number.isFinite(n) && n > 0);
  return vals.length ? Math.max(...vals) : null;
}

/** Начало учёбы: { year, season } → учебный год «2027/28» (весенний набор относится к году, начавшемуся прошлой осенью). */
export function siStart(opetus: Rec): { year: number | null; season: "autumn" | "spring" | null; academicYear: string | null } {
  const k = obj(opetus.koulutuksenAlkamiskausi);
  const year = Number(k.koulutuksenAlkamisvuosi) || null;
  const code = String(obj(k.koulutuksenAlkamiskausi).koodiUri ?? "");
  const season = /^kausi_s/.test(code) ? "autumn" : /^kausi_k/.test(code) ? "spring" : null;
  const y0 = year && season === "spring" ? year - 1 : year;
  return { year, season, academicYear: y0 ? `${y0}/${String(y0 + 1).slice(2)}` : null };
}

export type SiInstitution = { oid: string; name: string; names: string[]; city: string | null; host: string | null };

export function siInstitution(r: Rec): SiInstitution | null {
  const oid = str(r.oid);
  const nimi = obj(r.nimi) as Lang;
  const name = nameOf(nimi);
  if (!oid || !name) return null;
  const meta = obj(obj(r.oppilaitos).metadata);
  const url = obj(obj(meta.wwwSivu).url) as Lang;
  return {
    oid,
    name: clip(name, 300)!,
    names: [nimi.fi, nimi.sv, nimi.en].map(str).filter((n): n is string => Boolean(n) && n !== name),
    city: str(obj(obj(r.kotipaikka).nimi).fi) ?? null,
    host: hostOf(str(url.en) ?? str(url.fi)),
  };
}

/** Опубликованные реализации программы на английском. */
function englishImplementations(k: Rec): Rec[] {
  return arr(k.toteutukset).filter((t) => t.tila === "julkaistu" && siLangs(obj(obj(t.metadata).opetus).opetuskieli).includes("en"));
}

/**
 * Программа (koulutus) → строки catalog_programs: одна на вуз (oppilaitos), по самой поздней реализации на английском.
 * type — вид из поиска (kandi, maisteri, amk-alempi…), insts — вузы по OID.
 */
export function siPrograms(k: Rec, type: string, insts: Map<string, SiInstitution>): ProgramRec[] {
  const kind = SI_TYPES[type];
  const oid = str(k.oid);
  if (!kind || !oid || k.tila !== "julkaistu") return [];
  const meta = obj(k.metadata);
  const byInst = new Map<string, Rec>();
  for (const t of englishImplementations(k)) {
    const instOid = str(Array.isArray(t.oppilaitokset) ? t.oppilaitokset[0] : null);
    if (!instOid) continue;
    const prev = byInst.get(instOid);
    const y = (x: Rec) => siStart(obj(obj(x.metadata).opetus)).year ?? 0;
    if (!prev || y(t) > y(prev)) byInst.set(instOid, t);
  }
  const out: ProgramRec[] = [];
  for (const [instOid, t] of byInst) {
    const inst = insts.get(instOid);
    if (!inst) continue;
    const opetus = obj(obj(t.metadata).opetus);
    const name = clip(nameOf(k.nimi) ?? nameOf(t.nimi), 300);
    if (!name) continue;
    const start = siStart(opetus);
    const fee = siTuition(opetus);
    const years = Number(opetus.suunniteltuKestoVuodet) || 0;
    const months = Number(opetus.suunniteltuKestoKuukaudet) || 0;
    const duration = years * 12 + months || null;
    const field = arr(meta.koulutusala).map((a) => String(a.koodiUri ?? "").match(/taso[12]_(\d+)/)?.[1]).find(Boolean) ?? null;
    const grant = obj(opetus.apuraha);
    const city = str(obj(obj(arr(t.tarjoajat)[0]?.paikkakunta).nimi).fi) ?? inst.city;
    out.push({
      instKey: inst.oid,
      instName: inst.name,
      city: inst.city,
      host: inst.host,
      row: {
        external_key: `studyinfo:${oid}:${inst.oid}`,
        source_id: "studyinfo",
        institution_name: inst.name,
        country_code: "FI",
        city,
        name,
        degree_level: kind.level,
        field: iscedLabel(field),
        languages: siLangs(opetus.opetuskieli),
        duration_months: duration,
        study_mode: [...new Set(arr(opetus.opetustapa).map((m) => MODE[String(m.koodiUri ?? "").match(/_(\d+)/)?.[1] ?? ""]).filter(Boolean))].join(", ") || null,
        official_url: `https://opintopolku.fi/konfo/en/toteutus/${str(t.oid)}`,
        tuition_min: fee,
        tuition_max: fee,
        currency: fee != null ? "EUR" : null,
        tuition_note: fee != null ? "в учебный год, для студентов не из ЕС/ЕЭЗ и Швейцарии (lukuvuosimaksu)" : null,
        academic_year: start.academicYear,
        extra: {
          koulutus_oid: oid,
          toteutus_oid: str(t.oid),
          type: kind.label,
          combined_master: kind.combined || undefined,
          start_year: start.year,
          start_season: start.season,
          ects: Number(meta.opintojenLaajuusNumero) || null,
          degree_titles: arr(meta.tutkintonimike).map((x) => nameOf(x.nimi)).filter(Boolean),
          scholarship_percent: opetus.onkoApuraha === true && grant.yksikko === "prosentti" ? { min: Number(grant.min) || 0, max: Number(grant.max) || null } : undefined,
          fee_types: [...new Set(arr(opetus.maksut).map((m) => str(m.maksullisuustyyppi)).filter(Boolean))],
        },
      },
    });
  }
  return out;
}
