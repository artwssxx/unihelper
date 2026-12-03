// Открытые наборы о вузах (аудит docs/data-sources, источники-кандидаты): разбор строк в факты каталога и внешние ID.
//   europe_universities_dataset — CC BY 4.0 (Ali Soltanhosseini / DataBizex): студенты, иностранцы, тип вуза, язык обучения.
//     Рейтинги (rank_qs, rank_us_news) не берём. Строки без ссылок на источники — verification_status «unverified».
//   aclas_recognition_census — CC BY 4.0: только Wikidata QID ↔ ROR/домен для institution_ids; recognition_score не берём.
//   brightkey — CC BY 4.0: countries.csv (виза после учёбы, как подавать, плата) и численность/доля иностранцев вузов;
//     собственные tier/score авторов не берём. Всё — «unverified», сверять с официальными сайтами.
// Чистые функции с тестами (lib/ingest/openInstitutions.test.ts); запись — scripts/ingest/openInstitutions.ts.

import { excerptOf, type FactDraft } from "./factDraft";
import { hostOf, int } from "./normalize";
import { iso2FromName } from "./countryCodes";

// ——— European Universities Reference Dataset ———

export interface EuropeSource { url: string; what: string }

export interface EuropeRec {
  key: string;
  country: string;
  name: string;
  /** Названия для сопоставления: как в наборе и без пояснения в скобках («University College London (UCL)» → «University College London»). */
  names: string[];
  city: string | null;
  host: string | null;
  /** Есть ссылки на первоисточники (LU, IE, PL, CZ, HU). */
  verified: boolean;
  facts: FactDraft[];
}

const INSTITUTION_TYPE_RU: Record<string, string> = {
  public_university: "государственный университет",
  private_university: "частный университет",
  art_academy: "академия искусств",
  university_of_applied_sciences: "университет прикладных наук",
  business_school: "бизнес-школа",
  research_institute: "научно-исследовательский институт",
};

const TEACHING_LANGUAGE_RU: Record<string, { value: string; note: string }> = {
  english: { value: "английский", note: "Обучение на английском языке (по данным составителя набора). Языковые требования программы сверь на сайте вуза." },
  both: { value: "национальный язык и английский", note: "Есть программы на языке страны и на английском (по данным составителя набора). Язык конкретной программы сверь на сайте вуза." },
  national: { value: "национальный язык", note: "Обучение на языке страны (по данным составителя набора)." },
};

/** Ссылка — рейтинг или страница рейтингового агентства (такие источники для фактов не используем). */
export const isRankingRef = (s: EuropeSource) =>
  /usnews\.com|topuniversities\.com|qs\.com|timeshighereducation\.com|shanghairanking|[-_/]rank/i.test(s.url) || /\brank/i.test(s.what);

/** Ссылка первоисточника для факта: строка sources.csv, где написано, что она дала нужное (по порядку образцов); иначе первая не про рейтинги. */
export function pickSourceUrl(sources: EuropeSource[], want: RegExp[], fallback: string[]): string | null {
  const ok = sources.filter((s) => !isRankingRef(s) && /^https?:\/\//.test(s.url));
  for (const re of want) {
    const hit = ok.find((s) => re.test(s.what));
    if (hit) return hit.url;
  }
  return ok[0]?.url ?? fallback.find((u) => /^https?:\/\//.test(u) && !isRankingRef({ url: u, what: "" })) ?? null;
}

/** Название как есть и без пояснения в скобках в конце (сокращение, старое название). */
export function nameVariants(name: string): string[] {
  const bare = name.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return bare && bare !== name ? [name, bare] : [name];
}

/** «around 6,300 international» → 6300; «roughly one-third international» → null (числа нет). */
export function intlFromText(s: string): number | null {
  const m = /(\d[\d,.]*)\s*\+?\s*(?:are\s+)?international/i.exec(s);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, "").replace(/\.(?=\d{3}\b)/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/**
 * Строка universities_europe.csv → вуз и факты. `sources` — строки sources.csv этого вуза,
 * `fileUrl` — ссылка на файл набора (для строк без первоисточника).
 */
export function europeRecord(r: Record<string, string>, sources: EuropeSource[], fileUrl: string): EuropeRec | null {
  const key = r.external_id?.trim();
  const country = r.country_code?.trim().toUpperCase();
  const name = r.name?.trim();
  if (!key || !name || !/^[A-Z]{2}$/.test(country ?? "")) return null;
  if (r.is_active && !/^true$/i.test(r.is_active.trim())) return null;
  const rowUrls = (r.source_urls ?? "").split(";").map((u) => u.trim()).filter(Boolean);
  const verified = rowUrls.length > 0;
  const base: Partial<FactDraft> = verified ? { as_of: r.verified_on?.trim() || null } : { as_of: null, verification_status: "unverified" };
  const urlFor = (...want: RegExp[]) => (verified ? pickSourceUrl(sources, want, rowUrls) : null) ?? fileUrl;
  const facts: FactDraft[] = [];

  const students = int(r.students_approx);
  const raw = (r.students_raw ?? "").trim();
  if (students != null && students >= 50 && students < 1_000_000) {
    facts.push({
      ...base, field: "students_total", value: students, source_url: urlFor(/enrol|student/i),
      excerpt: raw && raw !== String(students) ? excerptOf(raw) : null,
      note: "Примерное общее число студентов (округлено составителем набора).",
    });
  }
  const intl = raw ? intlFromText(raw) : null;
  if (intl != null && (students == null || intl < students)) {
    facts.push({
      ...base, field: "students_intl", value: intl, source_url: urlFor(/international/i, /enrol|student/i), excerpt: excerptOf(raw),
      note: "Примерное число иностранных студентов (по описанию составителя набора).",
    });
  }
  const type = INSTITUTION_TYPE_RU[(r.institution_type ?? "").trim()];
  if (type) {
    facts.push({
      ...base, field: "institution_type", value: type, source_url: urlFor(/\btype\b/i, /status|registr|accredit/i, /identity|profile/i),
      excerpt: excerptOf(r.institution_type_raw) ?? null, note: "Тип вуза по классификации составителя набора.",
    });
  }
  const lang = TEACHING_LANGUAGE_RU[(r.teaching_language ?? "").trim().toLowerCase()];
  if (lang) {
    facts.push({ ...base, field: "language_of_instruction", value: lang.value, source_url: urlFor(/language/i), excerpt: null, note: lang.note });
  }
  return { key, country: country!, name, names: nameVariants(name), city: r.city?.trim() || null, host: hostOf(r.website), verified, facts };
}

// ——— BrightKey ———

/** Слаги стран BrightKey → ISO2 («europe» — сводная строка, не страна). */
export const BRIGHTKEY_COUNTRY: Record<string, string> = {
  uk: "GB", australia: "AU", singapore: "SG", "hong-kong": "HK", netherlands: "NL", germany: "DE", canada: "CA", japan: "JP",
  switzerland: "CH", us: "US", "south-korea": "KR", "new-zealand": "NZ", ireland: "IE", china: "CN",
};

// Перевод строк countries.csv (v1.0) на русский. Ключ — исходный текст: изменится текст в наборе — покажем оригинал.
const BRIGHTKEY_RU: Record<string, string> = {
  // visa_info
  "Graduate Route: 2 years post-study work (reducing to 18 months from Jan 2027)": "Graduate Route: 2 года работы после учёбы (с января 2027 года — 18 месяцев)",
  "Subclass 485: 2–4 years post-study work depending on qualification": "Виза Subclass 485: 2–4 года работы после учёбы в зависимости от квалификации",
  "No automatic post-study work visa; must secure employer-sponsored pass": "Автоматической визы для работы после учёбы нет: нужен рабочий пропуск при спонсорстве работодателя",
  "IANG visa: 1 year post-study, extendable": "Виза IANG: 1 год после учёбы, можно продлить",
  "Orientation Year (zoekjaar): 1 year to find work without sponsor": "Orientation Year (zoekjaar): 1 год на поиск работы без спонсора",
  "18-month job-seeking visa post-graduation": "Виза для поиска работы на 18 месяцев после выпуска",
  "PGWP: 1–3 years; 75% convert to PR within 5 years": "PGWP: 1–3 года; по данным BrightKey, 75% получают постоянное резидентство в течение 5 лет",
  "Designated Activities visa: 6 months–1 year job-seeking": "Виза Designated Activities: от 6 месяцев до 1 года на поиск работы",
  "6-month job-seeking extension after graduation": "Продление на 6 месяцев для поиска работы после выпуска",
  "OPT: 1 year post-study work (3 years for STEM). H-1B lottery for long-term.": "OPT: 1 год работы после учёбы (3 года для STEM). Для долгосрочной работы — лотерея H-1B.",
  "D-10 Job Seeking visa: 6 months post-graduation": "Виза D-10 для поиска работы: 6 месяцев после выпуска",
  "Post-Study Work visa: 1–3 years depending on qualification level": "Post-Study Work visa: 1–3 года в зависимости от уровня квалификации",
  "Third Level Graduate Scheme: 1–2 years post-study work": "Third Level Graduate Scheme: 1–2 года работы после учёбы",
  "Post-study work visa not automatic; employer-sponsored work permit required": "Визы для работы после учёбы автоматически нет: нужно разрешение на работу через работодателя",
  // application_system
  UCAS: "UCAS",
  "Direct + UAC": "Напрямую в вуз и через UAC",
  "Direct application": "Напрямую в вуз",
  "Direct + JUPAS (local)": "Напрямую в вуз; JUPAS — для местных школьников",
  "Studielink + direct": "Studielink и напрямую в вуз",
  "uni-assist + direct": "uni-assist и напрямую в вуз",
  "Direct + OUAC (Ontario)": "Напрямую в вуз; в Онтарио — через OUAC",
  "Common App / Coalition App": "Common App / Coalition App",
  "CAO + direct": "CAO и напрямую в вуз",
  "Direct + CSC scholarship": "Напрямую в вуз и через стипендию CSC",
  // avg_intl_fee
  "£22,000–45,000/year": "£22 000–45 000 в год",
  "AUD 30,000–50,000/year": "30 000–50 000 AUD в год",
  "SGD 30,000–60,000/year": "30 000–60 000 SGD в год",
  "HKD 140,000–180,000/year": "140 000–180 000 HKD в год",
  "€10,000–20,000/year (non-EU)": "€10 000–20 000 в год (для студентов не из ЕС)",
  "€0–300/semester (most programs free)": "€0–300 за семестр (большинство программ бесплатные)",
  "CAD 30,000–55,000/year": "30 000–55 000 CAD в год",
  "¥500,000–2,000,000/year": "500 000–2 000 000 JPY в год",
  "CHF 730–2,000/year (public)": "730–2 000 CHF в год (государственные вузы)",
  "$35,000–65,000/year": "35 000–65 000 USD в год",
  "₩5–10M/year ($4,000–8,000)": "5–10 млн KRW в год (≈4 000–8 000 USD)",
  "NZD 25,000–40,000/year": "25 000–40 000 NZD в год",
  "€10,000–25,000/year (non-EU)": "€10 000–25 000 в год (для студентов не из ЕС)",
  "¥20,000–60,000/year ($3,000–9,000)": "20 000–60 000 CNY в год (≈3 000–9 000 USD)",
};

export const brightkeyRu = (s: string) => BRIGHTKEY_RU[s.trim()] ?? s.trim();

const BK_NOTE = "По данным BrightKey (CC BY 4.0), сверь с официальным сайтом.";

/** Строка countries.csv → факты страны. */
export function brightkeyCountry(r: Record<string, string>, sourceUrl: string, asOf: string): { country: string; facts: FactDraft[] } | null {
  const country = BRIGHTKEY_COUNTRY[(r.slug ?? "").trim()];
  if (!country) return null;
  const base = { as_of: asOf, source_url: sourceUrl, verification_status: "unverified" as const };
  const facts: FactDraft[] = [];
  const visa = r.visa_info?.trim();
  if (visa) facts.push({ ...base, field: "visa_note", value: brightkeyRu(visa), excerpt: excerptOf(visa), note: `Работа после выпуска. ${BK_NOTE}` });
  const app = r.application_system?.trim();
  if (app) facts.push({ ...base, field: "application_platform", value: brightkeyRu(app), excerpt: excerptOf(app), note: `Как подают документы иностранцы. ${BK_NOTE}` });
  const fee = r.avg_intl_fee?.trim();
  if (fee) facts.push({ ...base, field: "tuition_note", value: brightkeyRu(fee), excerpt: excerptOf(fee), note: `Обычная плата за обучение для иностранцев (ориентир). ${BK_NOTE}` });
  return facts.length ? { country, facts } : null;
}

export interface BrightkeyUni { slug: string; name: string; names: string[]; country: string; city: string | null; host: string | null; facts: FactDraft[] }

/** Строка universities.csv → вуз и факты (только численность и доля иностранцев; tier и оценки — нет). */
export function brightkeyUniversity(r: Record<string, string>, sourceUrl: string, asOf: string): BrightkeyUni | null {
  const country = BRIGHTKEY_COUNTRY[(r.country ?? "").trim()];
  const name = r.name?.trim();
  if (!country || !name) return null;
  const base = { as_of: asOf, source_url: sourceUrl, verification_status: "unverified" as const };
  const facts: FactDraft[] = [];
  const students = int(r.students);
  if (students != null && students >= 50 && students < 1_000_000) {
    facts.push({ ...base, field: "students_total", value: students, note: `Всего студентов (бакалавриат и магистратура). ${BK_NOTE}` });
  }
  const pct = int(r.intl_student_pct);
  if (pct != null && pct >= 0 && pct <= 100) {
    facts.push({ ...base, field: "intl_share", value: pct / 100, note: `Доля иностранных студентов. ${BK_NOTE}` });
  }
  return { slug: r.slug?.trim() || name, name, names: nameVariants(name), country, city: r.city?.trim() || null, host: hostOf(r.website), facts };
}

// ——— ACLAS Global Recognition Census ———

export interface AclasRec { qid: string; name: string; country: string | null; host: string | null; ror: string | null }

/** Строка census.csv → QID, ROR и домен для сопоставления (recognition_score не читаем). */
export function aclasRecord(r: Record<string, string>): AclasRec | null {
  const qid = r.qid?.trim();
  const name = r.name?.trim();
  if (!qid || !/^Q\d+$/.test(qid) || !name) return null;
  const ror = r.ror_id?.trim().toLowerCase().replace(/^https?:\/\/ror\.org\//, "") ?? "";
  return { qid, name, country: iso2FromName(r.country), host: hostOf(r.domain) ?? hostOf(r.website), ror: /^0[a-z0-9]{8}$/.test(ror) ? ror : null };
}

/**
 * Какие QID добавить в institution_ids (namespace wikidata): только вузам без QID и только свободные QID.
 * `existing` — уже записанные QID → вуз. Первая пара на вуз выигрывает (передавайте сначала сопоставленные по ROR).
 */
export function planWikidata(pairs: { qid: string; instId: string }[], existing: Map<string, string>) {
  const qidOf = new Map(existing);
  const instHas = new Set(existing.values());
  const add: { institution_id: string; namespace: "wikidata"; value: string }[] = [];
  let known = 0;
  let taken = 0;
  let otherQid = 0;
  for (const { qid, instId } of pairs) {
    const cur = qidOf.get(qid);
    if (cur === instId) { known++; continue; }
    if (cur) { taken++; continue; }
    if (instHas.has(instId)) { otherQid++; continue; }
    qidOf.set(qid, instId);
    instHas.add(instId);
    add.push({ institution_id: instId, namespace: "wikidata", value: qid });
  }
  return { add, known, taken, otherQid };
}
