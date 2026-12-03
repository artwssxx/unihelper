// Признание вуза государством: официальные реестры (ОАЭ — CAA, Малайзия — MQA/MQR, Чехия — MŠMT, Индия — AISHE).
// Чистый разбор страниц/выгрузок реестров и факты recognized_by / license_status / institution_type.
// Берём только факт «вуз есть в реестре», его статус и тип со ссылкой на реестр — без описаний и контактов.

import { excerptOf, type FactDraft } from "./factDraft";
import { hostOf, normName } from "./normalize";

export type RegistryId = "ae_caa" | "my_mqa_mqr" | "cz_msmt_register" | "in_aishe";

export interface RegistryRec {
  /** Варианты названия только для сопоставления (в синонимы каталога не пишем: часто это общие названия сетей вузов). */
  matchNames?: string[];
  registry: RegistryId;
  /** ID вуза в реестре (для institution_ids). */
  id: string;
  /** Дополнительные ID того же вуза (кампусы в MQR). */
  extraIds: string[];
  name: string;
  /** Другие названия: прежние, английское, на языке страны. */
  aliases: string[];
  city: string | null;
  region: string | null;
  host: string | null;
  /** Статус в реестре по-русски (license_status); null — не пишем. */
  status: string | null;
  /** Действует ли запись (неактивные/отозванные не пишем). */
  active: boolean;
  /** Тип вуза по-русски (institution_type); null — нет данных. */
  type: string | null;
  /** Университет (можно создать, если его нет в каталоге). */
  university: boolean;
  url: string;
  excerpt: string;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** Текст HTML: без тегов, сущности раскрыты, пробелы схлопнуты. */
export function htmlText(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m,
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** «ABU DHABI UNIVERSITY» → «Abu Dhabi University» (служебные слова — строчными, сокращения в скобках до 4 букв — заглавными). */
export function titleCase(s: string): string {
  const small = new Set(["of", "and", "for", "the", "in", "at", "de", "la", "du", "des", "on"]);
  return s
    .toLowerCase()
    .split(/(\s+|-|\/)/)
    .map((w, i) => (small.has(w) && i > 0 ? w : w.replace(/^(\(?)(\p{L})/u, (_, p: string, c: string) => p + c.toUpperCase())))
    .join("")
    .replace(/\(([a-z]{2,4})\)/gi, (_, a: string) => `(${a.toUpperCase()})`);
}

// ─── ОАЭ: Commission for Academic Accreditation ────────────────────────────────────────────────

export const CAA_LIST_URL = "https://www.caa.ae/Pages/Institutes/All.aspx";
const CAA_STATUS: Record<string, { text: string; active: boolean }> = {
  A: { text: "лицензия CAA действует (Active)", active: true },
  P: { text: "лицензия CAA: испытательный срок (Currently on Probation)", active: true },
  T: { text: "лицензия CAA: приём студентов приостановлен (Student Admissions Suspended)", active: true },
  X: { text: "лицензия CAA не действует (Inactive)", active: false },
};

/** Таблица «HE Institutions» CAA: GUID, название (EN/AR), эмират, сайт, статус (A/X/P/T — фильтр страницы). */
export function parseCaa(html: string): RegistryRec[] {
  const out: RegistryRec[] = [];
  for (const row of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const r = row[1];
    const link = /href='\/Pages\/Institutes\/Details\.aspx\?GUID=(\d+)'>([\s\S]*?)<\/a>/.exec(r);
    if (!link) continue;
    const tds = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    const raw = htmlText(link[2]);
    const code = htmlText(tds.at(-1) ?? "");
    const st = CAA_STATUS[code];
    const formerly = /\(FORMERLY:?\s*([^)]+)\)/i.exec(raw)?.[1]?.trim();
    const name = raw.replace(/\s*\((FORMERLY|LICENSURE|STUDENT ADMISSIONS)[^)]*\)\s*/gi, " ").replace(/\s+/g, " ").trim();
    const web = /title='(https?:\/\/[^']+)'/.exec(r)?.[1] ?? null;
    const emirate = htmlText(tds[2] ?? "");
    const ar = htmlText(tds[1] ?? "").replace(/\s*\([^)]*\)\s*$/, "");
    out.push({
      registry: "ae_caa", id: link[1], extraIds: [], name: titleCase(name), aliases: [name, ...(formerly ? [formerly] : []), ...(ar ? [ar] : [])],
      city: emirate && !emirate.includes(",") ? emirate : null, region: emirate || null, host: hostOf(web),
      status: st?.text ?? null, active: Boolean(st?.active), type: null, university: true,
      url: `https://www.caa.ae/Pages/Institutes/Details.aspx?GUID=${link[1]}`,
      excerpt: `${raw} — ${emirate || "—"} — status ${code || "?"}`,
    });
  }
  return out;
}

// ─── Малайзия: Malaysian Qualifications Register ──────────────────────────────────────────────

export type MqrCategory = "public_university" | "private_university" | "private_university_college" | "private_college";
export const MQR_PAGES: Record<MqrCategory, string> = {
  public_university: "https://www2.mqa.gov.my/mqr/english/eakrbyipta.cfm",
  private_university: "https://www2.mqa.gov.my/mqr/english/eakrbyipts.cfm",
  private_university_college: "https://www2.mqa.gov.my/mqr/english/eakrbyiptsku.cfm",
  private_college: "https://www2.mqa.gov.my/mqr/english/eakrbyiptskolej.cfm",
};
const MQR_TYPE: Record<MqrCategory, string> = {
  public_university: "государственный университет",
  private_university: "частный университет",
  private_university_college: "частный университетский колледж",
  private_college: "частный колледж",
};
/** Федеральные территории — это города; у остальных штатов город не известен. */
const MY_FT: Record<string, string> = { "Wilayah Persekutuan Kuala Lumpur": "Kuala Lumpur", "Wilayah Persekutuan Putrajaya": "Putrajaya", "Wilayah Persekutuan Labuan": "Labuan" };

/** Варианты названий без сокращения в скобках: «Universiti Malaya (UM)» → ещё и «Universiti Malaya». */
export function withoutAcronyms(names: string[]): string[] {
  const out = new Set<string>();
  for (const n of names) {
    out.add(n);
    const bare = n.replace(/\s*\([A-Z0-9&.\s-]{2,12}\)\s*$/, "").trim();
    if (bare && bare !== n) out.add(bare);
  }
  return [...out];
}

/** Строки страницы MQR со списком вузов (одна страница; у частных — по 25, см. mqrNextStart). */
export function parseMqr(html: string, category: MqrCategory): { id: string; name: string; former: string[]; state: string; listUrl: string }[] {
  const out: { id: string; name: string; former: string[]; state: string; listUrl: string }[] = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const r = row[1];
    const link = /href="((?:eakr|eipta)KPList\.cfm\?IDAkrIPTS=(\d+))"[^>]*>([\s\S]*?)<\/a>/i.exec(r);
    if (!link) continue;
    const name = htmlText(link[3]);
    if (!name) continue;
    const tds = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => htmlText(m[1]));
    const former = [...htmlText(r).matchAll(/\(Previously known as\s*:\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/gi)].map((m) => m[1].trim()).filter(Boolean);
    out.push({ id: link[2], name: name.replace(/\s*\(Previously known as[\s\S]*$/i, "").trim(), former, state: tds[2] ?? tds.at(-1) ?? "", listUrl: `https://www2.mqa.gov.my/mqr/english/${link[1]}` });
    void category;
  }
  return out;
}

/** Следующая страница списка MQR («Next 25 Records» → StartRow) или null. */
export function mqrNextStart(html: string): number | null {
  // «Next 25 Records» или на предпоследней странице «17 Records» (без слова Next).
  const m = /StartRow=(\d+)"[^>]*>\s*<b>\s*(?:Next\s+)?\d+\s+Records/i.exec(html);
  return m ? Number(m[1]) : null;
}

/** Вузы MQR: кампусы (одинаковое название) — одна запись с несколькими ID. */
export function mqrRecords(rows: { id: string; name: string; former: string[]; state: string; listUrl: string }[], category: MqrCategory): RegistryRec[] {
  const by = new Map<string, RegistryRec>();
  for (const r of rows) {
    const k = normName(r.name);
    const prev = by.get(k);
    if (prev) {
      if (!prev.extraIds.includes(r.id) && prev.id !== r.id) prev.extraIds.push(r.id);
      for (const f of withoutAcronyms(r.former)) if (!prev.aliases.includes(f)) prev.aliases.push(f);
      continue;
    }
    by.set(k, {
      registry: "my_mqa_mqr", id: r.id, extraIds: [], name: r.name, aliases: withoutAcronyms([r.name, ...r.former]).filter((a) => a !== r.name), city: MY_FT[r.state] ?? null, region: r.state || null, host: null,
      status: "в реестре MQR есть программы, аккредитованные MQA", active: true, type: MQR_TYPE[category],
      university: category === "public_university" || category === "private_university", url: r.listUrl,
      excerpt: `${r.name} — ${r.state} (MQR, ${category.replace(/_/g, " ")})`,
    });
  }
  return [...by.values()];
}

// ─── Чехия: Registr vysokých škol MŠMT ────────────────────────────────────────────────────────

export const MSMT_URL = "https://regvssp.msmt.cz/registrvssp/";
const CZ_TYP: Record<string, string> = { univerzitní: "университет", neuniverzitní: "вуз неуниверситетского типа" };
const CZ_FORMA: Record<string, string> = { veřejná: "публичный (государственный)", státní: "государственный (ведомственный)", soukromá: "частный" };

/** Строки списка «České vysoké školy»: RID (из кнопки Detail), название, тип, форма, край. */
export function parseMsmtList(html: string): { rid: string; name: string; typ: string; forma: string; kraj: string }[] {
  const out: { rid: string; name: string; typ: string; forma: string; kraj: string }[] = [];
  for (const row of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const tds = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    const rid = /name="[^"]*\$VS_([0-9A-Z]+)"/.exec(row[1])?.[1];
    if (!rid || tds.length < 4) continue;
    out.push({ rid, name: htmlText(tds[0]), typ: htmlText(tds[1]), forma: htmlText(tds[2]), kraj: htmlText(tds[3]) });
  }
  return out;
}

/** Карточка вуза MŠMT: английское название, сайт, город по адресу (только эти поля). */
export function parseMsmtDetail(html: string): { nameEn: string | null; web: string | null; city: string | null } {
  const t = htmlText(html);
  const field = (label: string, next: string) => new RegExp(`${label}:\\s*(.*?)\\s*${next}:`).exec(t)?.[1]?.trim() || null;
  const seat = field("Sídlo školy", "Kraj \\(dle sídla\\)");
  // «Dubečská 900/10 Strašnice 100 00 Praha 10» → «Praha»; «… 602 00 Brno» → «Brno».
  const city = seat ? /\d{3}\s?\d{2}\s+(\p{L}[\p{L} .-]*?)(?:\s+\d+)?$/u.exec(seat)?.[1]?.trim() ?? null : null;
  return { nameEn: field("Název školy \\(EN\\)", "Název školy \\(DE\\)"), web: field("Webové stránky", "Doplňující informace"), city };
}

/** Название без правовой формы: «Metropolitní univerzita Praha, o. p. s.» → «Metropolitní univerzita Praha». */
export function czName(s: string): string {
  return s.replace(/,?\s*(a\.\s?s\.|s\.\s?r\.\s?o\.|o\.\s?p\.\s?s\.|z\.\s?ú\.|spol\. s r\.\s?o\.)\s*$/i, "").trim();
}

export function msmtRecord(r: { rid: string; name: string; typ: string; forma: string; kraj: string }, d?: { nameEn: string | null; web: string | null; city: string | null }): RegistryRec {
  const typ = CZ_TYP[r.typ];
  const forma = CZ_FORMA[r.forma];
  const name = czName(r.name);
  return {
    registry: "cz_msmt_register", id: r.rid, extraIds: [], name, aliases: [...new Set([r.name, ...(d?.nameEn ? [d.nameEn] : [])].filter((a) => a !== name))],
    city: d?.city ?? null, region: r.kraj || null, host: hostOf(d?.web ?? null),
    status: "внесён в реестр вузов MŠMT", active: true, type: typ && forma ? `${typ}, ${forma}` : null, university: true, url: MSMT_URL,
    excerpt: `${r.name} — ${r.typ}, ${r.forma}, ${r.kraj} (RID ${r.rid})`,
  };
}

// ─── Индия: AISHE (Ministry of Education) ─────────────────────────────────────────────────────

export const AISHE_API = "https://pdf.aishe.nic.in/aishemasterservice/api/university?stateCode=ALL&year=0";
export const AISHE_URL = "https://dashboard.aishe.gov.in/hedirectory/#/hedirectory/universityDetails/U/ALL";
const AISHE_TYPE: Record<string, string> = {
  "01": "центральный университет (Central University)",
  "02": "государственный университет штата (State Public University)",
  "03": "частный университет штата (State Private University)",
  "04": "deemed university, государственный (Deemed University-Government)",
  "05": "deemed university с господдержкой (Deemed University-Government Aided)",
  "06": "deemed university, частный (Deemed University-Private)",
  "07": "институт национального значения (Institute of National Importance)",
  "08": "институт по закону штата (Institute under State Legislature Act)",
  "09": "центральный открытый университет (Central Open University)",
  "10": "открытый университет штата (State Open University)",
  "11": "частный открытый университет штата (State Private Open University)",
  "12": "Institution of Eminence (IoE)",
};

export interface AisheUni { id: string; name: string; surveyYear: number; typeId: string; stateCode?: { name?: string } | null; district?: { name?: string } | null }

/** «: CHILDREN'S RESEARCH UNIVERSITY» → «Children's Research University». */
export const aisheName = (s: string) => titleCase(s.replace(/^[\s:.,-]+/, "").replace(/\s+/g, " ").trim());

/**
 * Варианты названия AISHE для сопоставления: до запятой («Akal University,bhatinda» → «Akal University»), без города в конце
 * («Amity University Patna» → «Amity University»), без штата/города в скобках. Город при этом остаётся подсказкой (pick по городу).
 */
export function aisheVariants(name: string, district: string | null, state: string | null): string[] {
  const out = new Set<string>();
  const n = name.replace(/\s+/g, " ").trim();
  const beforeComma = n.split(",")[0].trim();
  out.add(beforeComma);
  out.add(n.replace(/\s*\([^)]*\)\s*$/, "").trim());
  for (const place of [district, state]) {
    if (!place) continue;
    const p = place.replace(/\s*\(.*\)$/, "").trim();
    const re = new RegExp(`[\\s,-]+${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    if (re.test(beforeComma)) out.add(beforeComma.replace(re, "").trim());
  }
  out.delete(n);
  // «Central University of», «University of» — обрывки после отрезанного штата; такие варианты бессмысленны.
  return [...out].filter((v) => v.length > 5 && /\s/.test(v) && !/\b(of|for|and|in|the|&)$/i.test(v));
}

export function aisheRecord(u: AisheUni): RegistryRec {
  const name = aisheName(u.name);
  const district = u.district?.name?.trim() || null;
  const state = u.stateCode?.name?.trim() || null;
  return {
    registry: "in_aishe", id: `U-${u.id}`, extraIds: [], name, aliases: [u.name.replace(/^[\s:.,-]+/, "").trim()], matchNames: aisheVariants(name, district, state),
    // Район (district) часто совпадает с городом, но не всегда — для сопоставления только как подсказка.
    city: district ? district.replace(/\s*\(.*\)$/, "") : null, region: state, host: null,
    status: `в реестре университетов AISHE (${u.surveyYear})`, active: true, type: AISHE_TYPE[u.typeId] ?? null,
    university: true, url: AISHE_URL,
    excerpt: `U-${u.id} ${u.name} — ${district ?? "—"}, ${state ?? "—"} — typeId ${u.typeId}, surveyYear ${u.surveyYear}`,
  };
}

// ─── Факты ────────────────────────────────────────────────────────────────────────────────────

export const REGISTRY_BODY: Record<RegistryId, string> = {
  ae_caa: "Commission for Academic Accreditation (CAA), Министерство высшего образования и научных исследований ОАЭ",
  my_mqa_mqr: "Malaysian Qualifications Agency (MQA), Малайзия",
  cz_msmt_register: "Министерство образования, по делам молодёжи и спорта Чехии (MŠMT)",
  in_aishe: "Министерство образования Индии (Department of Higher Education, AISHE)",
};
const REGISTRY_NOTE: Record<RegistryId, string> = {
  ae_caa: "Вуз есть в списке лицензированных вузов CAA (HE Institutions) со статусом из фильтра страницы. Лицензия CAA — условие работы вуза в ОАЭ.",
  my_mqa_mqr: "У вуза есть программы в Malaysian Qualifications Register (только программы с аккредитацией MQA). Аккредитована каждая программа отдельно — проверьте свою программу по ссылке.",
  cz_msmt_register: "Вуз внесён в Реестр вузов и программ MŠMT (по § 87 закона № 111/1998 Sb.); иностранные вузы, работающие в Чехии, сюда не входят.",
  in_aishe: "Вуз есть в справочнике университетов AISHE (Министерство образования Индии). Справочник ведётся для ежегодной статистики; признание конкретной программы (UGC, AICTE и др.) проверяйте отдельно.",
};

export function recognitionFacts(r: RegistryRec, asOf: string): FactDraft[] {
  if (!r.active) return [];
  const base = { as_of: asOf, source_url: r.url, excerpt: excerptOf(r.excerpt) };
  const out: FactDraft[] = [{ field: "recognized_by", value: REGISTRY_BODY[r.registry], ...base, note: REGISTRY_NOTE[r.registry] }];
  if (r.status) out.push({ field: "license_status", value: r.status, ...base, note: "Статус записи в официальном реестре на дату проверки." });
  if (r.type) out.push({ field: "institution_type", value: r.type, ...base, note: "Тип вуза по классификации официального реестра." });
  return out;
}
