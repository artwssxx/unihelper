// Индонезия — Portal Data Kemdiktisaintek (data.kemdiktisaintek.go.id, наборы с «Hak Akses: public», источник — PDDikti):
//   «Perguruan Tinggi» (вузы: NPSN, название, государственный/частный, форма, дата основания, сайт),
//   «Program Studi» (действующие программы: код, название, уровень S1/S2/S3/D4…, группа направлений),
//   «Perguruan Tinggi Terakreditasi» (институциональная аккредитация BAN-PT).
// Контакты (телефоны, почта, адреса) не берём. Чистые функции над записями листа.

import type { FactDraft } from "./factDraft";
import type { DegreeLevel, ProgramRec } from "./programs";
import { academicYear, cleanHost, type AsiaInst } from "./asiaOpen";

export const ID_SOURCE = "id_kemdiktisaintek_data";
export const ID_NAMESPACE = "npsn";
export const ID_PORTAL = "https://data.kemdiktisaintek.go.id";
/** Наборы портала: файл → (страница набора, ссылка на скачивание). */
export const ID_FILES = {
  pt: { page: `${ID_PORTAL}/dataset/perguruan-tinggi`, download: `${ID_PORTAL}/download/datasets/6`, file: "Perguruan Tinggi.xlsx" },
  prodi: { page: `${ID_PORTAL}/dataset/data-program-studi-pendidikan-tinggi-tahun-2025`, download: `${ID_PORTAL}/download/datasets/5`, file: "Program Studi.xlsx" },
  akreditasi: { page: `${ID_PORTAL}/dataset/data-jumlah-perguruan-tinggi-dan-status-akreditasi-pada-tahun-2025`, download: `${ID_PORTAL}/download/datasets/27`, file: "Perguruan Tinggi Terakreditasi.xlsx" },
} as const;
/** Наборы описывают 2024/25 учебный год (опубликованы в 2025). */
export const ID_YEAR = 2024;

/** Уровни, которые берём: бакалавриат (S1, прикладной D4), магистратура, докторантура. */
export const ID_LEVEL: Record<string, { level: DegreeLevel; label: string }> = {
  S1: { level: "bachelor", label: "Бакалавриат (Sarjana, S1)" },
  D4: { level: "bachelor", label: "Прикладной бакалавриат (Sarjana Terapan, D4)" },
  S2: { level: "master", label: "Магистратура (Magister, S2)" },
  "S2 Terapan": { level: "master", label: "Прикладная магистратура (Magister Terapan)" },
  S3: { level: "phd", label: "Докторантура (Doktor, S3)" },
  "S3 Terapan": { level: "phd", label: "Прикладная докторантура (Doktor Terapan)" },
};

/** Группы направлений PDDikti (nm_kel_bidang) — по-русски. */
export const ID_FIELD: Record<string, string> = {
  Pendidikan: "Образование и педагогика",
  Teknik: "Инженерия и технологии",
  Kesehatan: "Здравоохранение и медицина",
  Sosial: "Социальные науки",
  Ekonomi: "Экономика и бизнес",
  Pertanian: "Сельское хозяйство",
  Agama: "Религиоведение и теология",
  MIPA: "Математика и естественные науки",
  Humaniora: "Гуманитарные науки",
  Seni: "Искусство",
};

const CONTROL: Record<string, string> = {
  Negeri: "Государственный вуз (PTN)",
  Swasta: "Частный вуз (PTS)",
  "PTA Negeri": "Государственный религиозный вуз (PTA, Министерство по делам религий)",
  "PTA Swasta": "Частный религиозный вуз (PTA, Министерство по делам религий)",
  PTK: "Ведомственный вуз (PTK, при министерстве или ведомстве)",
};
const FORM: Record<string, string> = {
  Universitas: "университет (Universitas)",
  Institut: "институт (Institut)",
  "Sekolah Tinggi": "высшая школа (Sekolah Tinggi)",
  Politeknik: "политехнический вуз (Politeknik)",
  Akademi: "академия (Akademi)",
  "Akademi Komunitas": "общественная академия (Akademi Komunitas)",
};

/** Категории институциональной аккредитации BAN-PT. */
export const ID_AKRED_NOTE =
  "Институциональная аккредитация BAN-PT (Национальный совет по аккредитации высшего образования Индонезии). Шкала: Unggul (высшая) — Baik Sekali — Baik; старая шкала: A — B — C. «Terakreditasi Sementara» — временная аккредитация.";

export const npsnOf = (v: unknown) => String(v ?? "").trim();

/** «Kota Jakarta Pusat» / «Kab. Garut» → «Jakarta Pusat» / «Garut». */
export const idCity = (s: unknown) => (typeof s === "string" ? s.replace(/^(Kota|Kab\.|Kabupaten)\s+/i, "").trim() || null : null);

/** Год основания: серийная дата Excel (37883) или текст «2003-09-19». */
export function idYear(v: unknown): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 1000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).getUTCFullYear();
    if (n >= 1800 && n <= 2100) return n;
    return null;
  }
  const m = /^(\d{4})-\d{2}-\d{2}/.exec(s) ?? /(\d{4})$/.exec(s);
  const y = m ? Number(m[1]) : null;
  return y && y >= 1800 && y <= 2100 ? y : null;
}

export type IdPt = { npsn: string; name: string; control: string; form: string; city: string | null; host: string | null; founded: number | null };

export function idInstitution(r: Record<string, string>): IdPt | null {
  const npsn = npsnOf(r.npsn);
  const name = (r.nama_pt ?? "").replace(/\s+/g, " ").trim();
  if (!npsn || !name) return null;
  return { npsn, name, control: (r.kelompok ?? "").trim(), form: (r.nm_bp ?? "").trim(), city: idCity(r.Kabupaten_pt), host: cleanHost(r.website), founded: idYear(r.tgl_berdiri_pt) };
}

/** Программы S1/D4/S2/S3 вуза. */
export function idPrograms(rows: Record<string, string>[], pts: Map<string, IdPt>): ProgramRec[] {
  const out: ProgramRec[] = [];
  for (const r of rows) {
    const npsn = npsnOf(r.npsn);
    const jenjang = (r.nm_jenj_didik ?? "").trim();
    const lv = ID_LEVEL[jenjang];
    const code = (r.kode_prodi ?? "").trim();
    const name = (r.nm_prodi ?? "").replace(/\s+/g, " ").trim();
    if (!lv || !npsn || !code || !name) continue;
    const pt = pts.get(npsn);
    const inst = pt?.name ?? (r.nama_pt ?? "").trim();
    const city = pt?.city ?? idCity(r.Kabupaten_pt);
    out.push({
      instKey: npsn,
      instName: inst,
      city,
      host: pt?.host ?? null,
      row: {
        external_key: `pddikti:${npsn}:${code}:${jenjang.replace(/\s+/g, "")}`,
        source_id: ID_SOURCE,
        institution_name: inst,
        country_code: "ID",
        city,
        name: name.slice(0, 300),
        degree_level: lv.level,
        field: ID_FIELD[(r.nm_kel_bidang ?? "").trim()] ?? null,
        languages: [],
        duration_months: null,
        study_mode: null,
        official_url: null,
        tuition_min: null,
        tuition_max: null,
        currency: null,
        tuition_note: null,
        academic_year: academicYear(ID_YEAR),
        extra: { session: ID_YEAR, npsn, kode_prodi: code, level: lv.label, stem: (r.a_stem ?? "").trim() === "STEM" },
      },
    });
  }
  return out;
}

/** Число действующих программ вуза (все уровни) и программ от бакалавриата. */
export function idProgramCounts(rows: Record<string, string>[]): Map<string, { all: number; degree: number }> {
  const out = new Map<string, { all: number; degree: number }>();
  for (const r of rows) {
    const k = npsnOf(r.npsn);
    if (!k) continue;
    const c = out.get(k) ?? { all: 0, degree: 0 };
    c.all++;
    if (ID_LEVEL[(r.nm_jenj_didik ?? "").trim()]) c.degree++;
    out.set(k, c);
  }
  return out;
}

export function idFacts(pt: IdPt, counts: { all: number; degree: number } | undefined, akred: string | null): FactDraft[] {
  const out: FactDraft[] = [];
  const control = CONTROL[pt.control];
  const form = FORM[pt.form];
  if (control) out.push({ field: "institution_type", value: form ? `${control}, ${form}` : control, as_of: academicYear(ID_YEAR), source_url: ID_FILES.pt.page, note: "Справочник вузов PDDikti: учредитель (государство, частный фонд, Министерство по делам религий) и форма вуза." });
  if (pt.founded) out.push({ field: "founded", value: pt.founded, as_of: academicYear(ID_YEAR), source_url: ID_FILES.pt.page, note: "Дата основания по справочнику вузов PDDikti (tgl_berdiri_pt)." });
  if (counts?.all) out.push({ field: "programs_count", value: counts.all, as_of: academicYear(ID_YEAR), source_url: ID_FILES.prodi.page, note: "Действующие программы всех уровней (диплом D1–D4, бакалавриат, магистратура, докторантура, профессиональные и специализации) в 2024/25 учебном году." });
  if (akred) out.push({ field: "qa_result", value: `BAN-PT: ${akred}`, as_of: "2025", source_url: ID_FILES.akreditasi.page, note: ID_AKRED_NOTE });
  return out;
}

/** Аккредитация вуза: NPSN → категория. */
export function idAkreditasi(rows: Record<string, string>[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows) {
    const k = npsnOf(r.npsn);
    const a = (r.akred_pt ?? "").trim();
    if (k && a) out.set(k, a);
  }
  return out;
}

/** Создавать можно только университеты и институты с сайтом и программами от бакалавриата (высшие школы и академии — нет). */
export function idInstitutions(pts: Map<string, IdPt>, counts: Map<string, { all: number; degree: number }>): AsiaInst[] {
  const out: AsiaInst[] = [];
  for (const pt of pts.values()) {
    const c = counts.get(pt.npsn);
    if (!c?.all) continue;
    out.push({
      key: pt.npsn,
      name: pt.name,
      lang: "id",
      city: pt.city,
      host: pt.host,
      website: pt.host ? `https://${pt.host}` : null,
      altNames: [],
      size: c.all,
      create: Boolean(pt.host && c.degree > 0 && (pt.form === "Universitas" || pt.form === "Institut")),
      established: pt.founded,
    });
  }
  return out;
}
