// Испания — три официальных источника Министерства науки, инноваций и университетов, сведённые по кодам RUCT:
//   RUCT — реестр университетов (код, тип, сайт) → факты recognized_by / institution_type;
//   QEDU («Qué estudiar y dónde en la universidad») — степени grado/máster по центрам: проходной балл, форма, иностранный язык,
//     по запросу — места, цена кредита, ссылка;
//   SIIU, Estadística de Universidades, Centros y Titulaciones — места, зачисленные и минимальный балл для grado государственных
//     очных университетов (xlsx «Preinscripción por titulación»).
// Одна степень вуза = одна строка catalog_programs: external_key «es_ruct:<код вуза RUCT>:<код степени RUCT>»; центры — в extra.

import { hostOf } from "./normalize";
import type { DegreeLevel, ProgramRec } from "./programs";

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null);
const MARK: Record<string, string> = { acute: "\u0301", grave: "\u0300", tilde: "\u0303", uml: "\u0308", circ: "\u0302", cedil: "\u0327" };
const NAMED: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", ordf: "ª", ordm: "º", middot: "·", iexcl: "¡", iquest: "¿", laquo: "«", raquo: "»" };
/** HTML-сущности страниц RUCT (ISO-8859-1): «Aut&oacute;noma» → «Autónoma», «S&iacute;» → «Sí». */
export const decodeEntities = (s: string) =>
  s
    .replace(/&([A-Za-z])(acute|grave|tilde|uml|circ|cedil);/g, (_, ch: string, m: string) => (ch + MARK[m]).normalize("NFC"))
    .replace(/&([a-z]+);/g, (x, n: string) => NAMED[n] ?? x)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const decode = decodeEntities;
const text = (html: string) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " | ")).replace(/\s+/g, " ").replace(/(\|\s*)+/g, "| ");

/** Число в испанской записи: «19,43 €» → 19.43, «12.78» → 12.78, «N/D», «N/A», «-» → null. */
export function numEs(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").replace(/[€\s]/g, "");
  if (!s || /^(n\/[ad]|-|nd)$/i.test(s)) return null;
  const norm = /,\d+$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}

// ── RUCT ────────────────────────────────────────────────────────────────────

export const RUCT_BASE = "https://www.educacion.gob.es/ruct";
export const ructUniversityUrl = (code: string) => `${RUCT_BASE}/universidad.action?codigoUniversidad=${code}&actual=universidades`;

/** Строки списка университетов (страница результатов поиска RUCT). Центры, не являющиеся университетами, не берём. */
export function ructList(html: string): { code: string; name: string }[] {
  const out: { code: string; name: string }[] = [];
  for (const m of html.matchAll(/<td>\s*(\d{3})(?:&nbsp;)?\s*<\/td>\s*<td>[\s\S]*?<a href="[^"]*universidad\.action[^"]*codigoUniversidad=\1[^"]*">([^<]+)<\/a>/g)) {
    const name = decode(m[2]).trim();
    if (/^(centros|otros centros)\b/i.test(name)) continue;
    out.push({ code: m[1], name });
  }
  return out;
}

/** Общее число записей поиска («109 registros encontrados, mostrando del 1 al 10.»). */
export const ructTotal = (html: string) => Number(html.match(/(\d+) registros encontrados/)?.[1] ?? 0) || null;

export type RuctUniversity = {
  code: string;
  name: string;
  acronym: string | null;
  type: "Pública" | "Privada" | null;
  forProfit: boolean | null;
  region: string | null;
  locality: string | null;
  website: string | null;
  excerpt: string;
};

/** Карточка университета RUCT: «Código de la universidad : | 001 | Acrónimo : | UA | Tipo : | Pública | …». */
export function ructUniversity(html: string, code: string): RuctUniversity | null {
  const t = text(html);
  const field = (label: string) => t.match(new RegExp(`${label}\\s*:\\s*\\|\\s*([^|]+?)\\s*\\|`, "i"))?.[1]?.trim() ?? null;
  if (field("Código de la universidad") !== code) return null;
  const name = t.match(/\|\s*([^|]+?)\s*\|\s*Datos de identificación/)?.[1]?.trim() ?? null;
  if (!name) return null;
  const type = field("Tipo");
  const lucro = field("Con ánimo de lucro");
  const url = field("URL");
  const website = url ? (/^https?:\/\//i.test(url) ? url : `https://${url.replace(/^\/+/, "")}`) : null;
  return {
    code,
    name,
    acronym: field("Acrónimo"),
    type: type === "Pública" || type === "Privada" ? type : null,
    forProfit: lucro === "Sí" ? true : lucro === "No" ? false : null,
    region: field("Comunidad Autónoma"),
    locality: field("Localidad"),
    website,
    excerpt: `${name} | Código de la universidad : ${code}${type ? ` | Tipo : ${type}` : ""}${lucro ? ` | Con ánimo de lucro : ${lucro}` : ""}`.slice(0, 250),
  };
}

export type EsFact = { field: string; value: string; note: string; excerpt: string; source_url: string };

/** Факты по университету из RUCT: внесён в реестр (признан) и тип. */
export function ructFacts(u: RuctUniversity): EsFact[] {
  const url = ructUniversityUrl(u.code);
  const out: EsFact[] = [
    {
      field: "recognized_by",
      value: `Внесён в государственный реестр университетов Испании RUCT (Министерство науки, инноваций и университетов), код ${u.code}`,
      note: "RUCT — официальный реестр университетов, центров и аккредитованных степеней Испании; в нём только признанные государством университеты",
      excerpt: u.excerpt,
      source_url: url,
    },
  ];
  if (u.type) {
    const kind = u.type === "Pública" ? "государственный (pública)" : `частный (privada${u.forProfit === false ? ", sin ánimo de lucro — некоммерческий" : u.forProfit ? ", con ánimo de lucro — коммерческий" : ""})`;
    out.push({ field: "institution_type", value: kind, note: "Тип университета по данным RUCT", excerpt: u.excerpt, source_url: url });
  }
  return out;
}

// ── QEDU ────────────────────────────────────────────────────────────────────

/** Области (ámbitos) QEDU — коды и подписи по-русски. */
export const ES_AMBITO: Record<string, string> = {
  "143": "Подготовка воспитателей детского сада", "144": "Подготовка учителей начальной школы", "149": "Педагогика", "109": "Образование",
  "213": "Аудиовизуальные технологии", "219": "Искусство", "228": "Языки", "229": "Гуманитарные науки", "209": "Искусство и гуманитарные науки",
  "311": "Психология", "314": "Экономика", "319": "Социальные и поведенческие науки", "320": "Журналистика и информация",
  "345": "Бизнес и управление", "349": "Бизнес и коммерция", "380": "Право", "309": "Социальные науки, бизнес и право",
  "420": "Биология и экология", "440": "Физика, химия и геология", "460": "Математика и статистика", "409": "Естественные науки",
  "480": "Информатика и IT", "509": "Инженерия", "580": "Архитектура и строительство", "620": "Сельское хозяйство и рыболовство",
  "640": "Ветеринария", "609": "Сельское хозяйство и ветеринария", "721": "Медицина", "723": "Сестринское дело",
  "729": "Здравоохранение (фармация, стоматология, физиотерапия и др.)", "760": "Социальная работа", "709": "Здравоохранение и социальные услуги",
};

export const QEDU_LEVELS = ["GRADO", "GRADOD", "MASTER", "MASTERD"] as const;
const LEVEL: Record<string, DegreeLevel> = { GRADO: "bachelor", GRADOD: "bachelor", MASTER: "master", MASTERD: "master" };
const MODE: Record<string, string> = { "1": "очно", "2": "дистанционно или смешанно" };

/** Запись списка QEDU (карточка степени в центре) + область, по которой её нашли. */
export type QeduItem = Rec & { ambito?: string };
/** Подробности QEDU по степени в центре (action=detalle). */
export type QeduDetail = { plazas?: string; precio?: string; creditos?: string; enlace?: string; notaCorte?: string; notaAdmision?: string; anioActual?: string };
export const qeduKey = (codUniv: unknown, codTitula: unknown, codCentro: unknown) => `${codUniv}:${codTitula}:${codCentro}`;

// ── SIIU (EUCT, «Preinscripción por titulación») ────────────────────────────

export type SiiuStat = { year: string; quota: number | null; enrolled: number | null; admitted: number | null; applicantsFirst: number | null; minScore: number | null };

/** Строки листа «Preinscripción Rama»: по каждой паре «степень:центр» — данные последнего учебного года. */
export function siiuIndex(rows: string[][]): Map<string, SiiuStat> {
  const h = rows.findIndex((r) => r.includes("Código de la titulación"));
  if (h < 0) return new Map();
  const head = rows[h];
  const col = (re: RegExp) => head.findIndex((x) => re.test(x));
  const c = {
    year: col(/^Curso académico/), unit: col(/^Código de la unidad/), tit: col(/^Código de la titulación/), quota: col(/Plazas ofertadas/),
    enrolled: col(/III\.2 /), admitted: col(/III\.4 /), first: col(/III\.5 /), min: col(/Nota mínima/),
  };
  const out = new Map<string, SiiuStat>();
  for (const r of rows.slice(h + 1)) {
    const tit = str(r[c.tit]);
    const unit = str(r[c.unit]);
    const year = str(r[c.year]);
    if (!tit || !unit || !year) continue;
    const key = `${tit}:${unit}`;
    const prev = out.get(key);
    if (prev && prev.year >= year) continue;
    const n = (i: number) => (i >= 0 ? numEs(r[i]) : null);
    out.set(key, { year, quota: n(c.quota), enrolled: n(c.enrolled), admitted: n(c.admitted), applicantsFirst: n(c.first), minScore: n(c.min) });
  }
  return out;
}

// ── Сборка строк catalog_programs ──────────────────────────────────────────

const yearOf = (anio: unknown) => {
  const m = String(anio ?? "").match(/^(\d{4})-(\d{4})$/);
  return m ? `${m[1]}/${m[2].slice(2)}` : null;
};
const minOf = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? Math.min(...v) : null;
};
const maxOf = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? Math.max(...v) : null;
};
const sumOf = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};

export type EsUniversity = { name: string; host: string | null; city: string | null };

/**
 * Степени QEDU (по центрам) → строки catalog_programs, одна на «вуз:степень». Проходной балл — минимальный по центрам (шкала
 * поступления 5–14 для grado), места — из SIIU (последний год) или из подробностей QEDU, цена — по кредиту из QEDU × 60 кредитов.
 */
export function esPrograms(items: QeduItem[], details: Map<string, QeduDetail>, siiu: Map<string, SiiuStat>, unis: Map<string, EsUniversity>): ProgramRec[] {
  const groups = new Map<string, QeduItem[]>();
  for (const it of items) {
    const level = String(it.nivel ?? "");
    if (!LEVEL[level] || !str(it.codUniv) || !str(it.codTitula)) continue;
    const k = `${it.codUniv}:${it.codTitula}`;
    const g = groups.get(k) ?? [];
    if (!g.some((x) => x.codCentro === it.codCentro)) g.push(it);
    groups.set(k, g);
  }
  const out: ProgramRec[] = [];
  for (const [k, g] of groups) {
    const first = g[0];
    const codUniv = String(first.codUniv);
    const codTit = String(first.codTitula);
    const name = str(first.titulacion)?.slice(0, 300);
    if (!name) continue;
    const level = String(first.nivel);
    const uni = unis.get(codUniv);
    const instName = uni?.name ?? str(first.nombreUniversidad) ?? codUniv;
    const centres = g.map((it) => {
      const d = details.get(qeduKey(it.codUniv, it.codTitula, it.codCentro));
      const s = siiu.get(`${it.codTitula}:${it.codCentro}`);
      return {
        code: str(it.codCentro),
        name: str(it.nombreCentro),
        type: str(it.tipoCentro),
        province: str(it.provincia),
        region: str(it.ccaa),
        modality: MODE[String(it.modalidad)] ?? "несколько форм",
        // Проходной балл QEDU; если его нет — минимальный балл зачисления SIIU (тот же показатель, последний учебный год).
        cutoff: numEs(it.notaCorte) ?? s?.minScore ?? null,
        quota: s?.quota ?? numEs(d?.plazas),
        price_per_credit: numEs(d?.precio),
        credits: numEs(d?.creditos),
        url: str(d?.enlace) && /^https?:\/\//i.test(String(d?.enlace)) ? str(d?.enlace) : null,
        siiu: s ?? undefined,
      };
    });
    const cutoff = minOf(centres.map((c) => (c.cutoff != null && c.cutoff > 0 ? c.cutoff : null)));
    const price = { min: minOf(centres.map((c) => c.price_per_credit)), max: maxOf(centres.map((c) => c.price_per_credit)) };
    const credits = maxOf(centres.map((c) => c.credits));
    const siiuRows = centres.map((c) => c.siiu).filter((s): s is SiiuStat => Boolean(s));
    const quota = sumOf(centres.map((c) => c.quota));
    const year = yearOf(first.anio);
    const annual = (p: number | null) => (p != null ? Math.round(p * 60) : null);
    const modes = [...new Set(centres.map((c) => c.modality))];
    out.push({
      instKey: codUniv,
      instName,
      city: uni?.city ?? null,
      host: uni?.host ?? null,
      row: {
        external_key: `es_ruct:${k}`,
        source_id: "es_ruct",
        institution_name: instName,
        country_code: "ES",
        city: null,
        name,
        degree_level: LEVEL[level],
        field: ES_AMBITO[String(first.ambito ?? "")] ?? null,
        languages: [],
        // Полный учебный год — 60 ECTS: длительность по числу кредитов степени (QEDU).
        duration_months: credits ? Math.round((credits / 60) * 12) : null,
        study_mode: modes.join(", "),
        official_url: centres.find((c) => c.url)?.url ?? null,
        tuition_min: annual(price.min),
        tuition_max: annual(price.max),
        currency: price.min != null ? "EUR" : null,
        tuition_note:
          price.min != null
            ? `в год ≈ цена кредита × 60 ECTS: ${price.min === price.max ? price.min : `${price.min}–${price.max}`} € за кредит (QEDU${year ? `, ${year}` : ""}, первая запись); условия для иностранных студентов сверь на сайте вуза`.replace(/\./g, ",")
            : null,
        academic_year: year,
        extra: {
          ruct_code: codTit,
          university_code: codUniv,
          university_type: str(first.tipoUniversidad),
          level,
          double_degree: level.endsWith("D") || undefined,
          foreign_language: g.some((it) => String(it.idiomaextranjero) === "1"),
          cutoff_score: cutoff,
          cutoff_year: cutoff != null ? str(first.anio) : null,
          quota_total: quota,
          admitted: sumOf(siiuRows.map((s) => s.admitted)),
          enrolled: sumOf(siiuRows.map((s) => s.enrolled)),
          applicants_first_choice: sumOf(siiuRows.map((s) => s.applicantsFirst)),
          siiu_year: siiuRows[0]?.year ?? null,
          credits,
          price_per_credit: price.min,
          centres: centres.map((c) => ({ ...c, siiu: undefined })),
          sources: ["qedu", ...(siiuRows.length ? ["siiu_euct"] : []), ...(price.min != null || centres.some((c) => c.url) ? ["qedu_detail"] : [])],
        },
      },
    });
  }
  return out;
}

/** Другие сайты того же вуза: «uab.es» → «uab.cat», «uab.eus»… (многие вузы сменили зону .es на региональную или .edu). */
export function esAltHosts(host: string | null): string[] {
  const m = host?.match(/^([a-z0-9-]+)\.(es|cat|eus|gal|edu)$/);
  return m ? ["es", "cat", "eus", "gal", "edu"].filter((t) => t !== m[2]).map((t) => `${m[1]}.${t}`) : [];
}

/** Сайт университета для сопоставления: из RUCT, иначе null. */
export const esUniversity = (u: RuctUniversity): EsUniversity => ({ name: u.name, host: hostOf(u.website), city: u.locality });
