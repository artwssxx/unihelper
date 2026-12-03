// Языки кроме английского: уровень ученика (CEFR, по желанию — сертификат) и язык обучения программы.
// Английский идёт отдельно через IELTS (profile.ielts, requirements.minIelts) — здесь только его трек.
// Соответствие сертификатов уровням CEFR — примерное, по шкалам экзаменов; вуз смотрит на свой порог.
// Чистые функции без зависимостей (клиент и сервер), правила подбора — в lib/scoring/fit.ts.

export const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Cefr = (typeof CEFR)[number];

export const LANG_CODES = [
  "de", "fr", "es", "it", "pt", "nl", "sv", "fi", "pl", "cs", "hu", "tr", "ru", "ko", "ja", "zh", "ar", "kk", "uz",
] as const;
export type LangCode = (typeof LANG_CODES)[number];
/** Язык обучения программы: английский или любой из списка. */
export type StudyLang = LangCode | "en";

export const LANG_NAME: Record<StudyLang, string> = {
  en: "английский", de: "немецкий", fr: "французский", es: "испанский", it: "итальянский", pt: "португальский",
  nl: "нидерландский", sv: "шведский", fi: "финский", pl: "польский", cs: "чешский", hu: "венгерский", tr: "турецкий",
  ru: "русский", ko: "корейский", ja: "японский", zh: "китайский", ar: "арабский", kk: "казахский", uz: "узбекский",
};

/** Уровень языка ученика. native — родной/свободный, считается как C2. */
export interface LangSkill {
  lang: LangCode;
  level: Cefr | "native";
  /** Сертификат (если есть): id экзамена из LANG_TESTS и результат в его шкале. Без него уровень — самооценка. */
  cert?: { test: string; result: string } | null;
}

/** Язык обучения программы. Нет поля languages у программы — только английский (как раньше). */
export interface ProgramLang {
  lang: StudyLang;
  /** Минимальный уровень по официальным требованиям. null — не указан (для неанглийских берём обычный порог, помечаем «уточнить»). */
  minLevel?: Cefr | null;
  /** Есть подготовительный год языка (GKS, MEXT, Türkiye Bursları): знать язык заранее не нужно. */
  prep?: boolean;
}

type TestDef = { id: string; name: string; results: { label: string; cefr: Cefr }[] };
const direct = (id: string, name: string, levels: readonly Cefr[]): TestDef => ({ id, name, results: levels.map((l) => ({ label: l, cefr: l })) });

/** Экзамены по языкам: результат → примерный уровень CEFR. */
export const LANG_TESTS: Partial<Record<LangCode, TestDef[]>> = {
  de: [
    direct("goethe", "Goethe-Zertifikat", CEFR),
    { id: "testdaf", name: "TestDaF", results: [{ label: "TDN 3", cefr: "B2" }, { label: "TDN 4", cefr: "C1" }, { label: "TDN 5", cefr: "C1" }] },
    { id: "dsh", name: "DSH", results: [{ label: "DSH-1", cefr: "B2" }, { label: "DSH-2", cefr: "C1" }, { label: "DSH-3", cefr: "C2" }] },
    { id: "dsd", name: "DSD", results: [{ label: "DSD I (B1)", cefr: "B1" }, { label: "DSD II (B2)", cefr: "B2" }, { label: "DSD II (C1)", cefr: "C1" }] },
  ],
  fr: [
    direct("delf", "DELF", ["A1", "A2", "B1", "B2"]),
    direct("dalf", "DALF", ["C1", "C2"]),
    direct("tcf", "TCF / TEF (уровень в отчёте)", CEFR),
  ],
  es: [direct("dele", "DELE", CEFR), direct("siele", "SIELE (уровень в отчёте)", CEFR)],
  it: [
    { id: "cils", name: "CILS", results: [{ label: "A1", cefr: "A1" }, { label: "A2", cefr: "A2" }, { label: "Uno (B1)", cefr: "B1" }, { label: "Due (B2)", cefr: "B2" }, { label: "Tre (C1)", cefr: "C1" }, { label: "Quattro (C2)", cefr: "C2" }] },
    direct("celi", "CELI", CEFR),
    direct("plida", "PLIDA", CEFR),
  ],
  pt: [direct("celpe", "CAPLE / Celpe-Bras (уровень в отчёте)", CEFR)],
  nl: [direct("cnavt", "CNaVT / NT2 (уровень в отчёте)", CEFR)],
  sv: [direct("tisus", "TISUS / Swedex (уровень в отчёте)", CEFR)],
  fi: [direct("yki", "YKI (уровень в отчёте)", CEFR)],
  pl: [direct("pl-cert", "Państwowy certyfikat", CEFR)],
  cs: [direct("cce", "CCE", CEFR)],
  hu: [direct("ecl", "ECL", CEFR), direct("origo", "Origó", CEFR)],
  tr: [direct("tomer", "TÖMER", CEFR), direct("tr-uni", "Сертификат языкового центра вуза", CEFR)],
  ru: [
    { id: "trki", name: "ТРКИ (TORFL)", results: [{ label: "ТЭУ", cefr: "A1" }, { label: "ТБУ", cefr: "A2" }, { label: "ТРКИ-1", cefr: "B1" }, { label: "ТРКИ-2", cefr: "B2" }, { label: "ТРКИ-3", cefr: "C1" }, { label: "ТРКИ-4", cefr: "C2" }] },
  ],
  ko: [
    { id: "topik", name: "TOPIK", results: [{ label: "1 уровень", cefr: "A1" }, { label: "2 уровень", cefr: "A2" }, { label: "3 уровень", cefr: "B1" }, { label: "4 уровень", cefr: "B2" }, { label: "5 уровень", cefr: "C1" }, { label: "6 уровень", cefr: "C2" }] },
  ],
  ja: [
    { id: "jlpt", name: "JLPT", results: [{ label: "N5", cefr: "A1" }, { label: "N4", cefr: "A2" }, { label: "N3", cefr: "B1" }, { label: "N2", cefr: "B2" }, { label: "N1", cefr: "C1" }] },
  ],
  zh: [
    { id: "hsk", name: "HSK", results: [{ label: "HSK 1", cefr: "A1" }, { label: "HSK 2", cefr: "A2" }, { label: "HSK 3", cefr: "B1" }, { label: "HSK 4", cefr: "B2" }, { label: "HSK 5", cefr: "C1" }, { label: "HSK 6", cefr: "C2" }] },
  ],
  ar: [direct("ar-cert", "Сертификат (уровень в отчёте)", CEFR)],
  kk: [direct("kaztest", "Казтест (уровень в отчёте)", CEFR)],
};

/** Обычный порог для программ на языке страны, если вуз его не указал: B2–C1 → берём B2 и просим уточнить. */
export const DEFAULT_LOCAL_MIN: Cefr = "B2";

/** Официальные языки страны (для «знаешь язык страны» и программ на местном языке). */
export const COUNTRY_LANGS: Record<string, LangCode[]> = {
  DE: ["de"], AT: ["de"], CH: ["de", "fr", "it"], LI: ["de"], LU: ["fr", "de"], FR: ["fr"], BE: ["nl", "fr"], MC: ["fr"],
  ES: ["es"], MX: ["es"], AR: ["es"], CL: ["es"], CO: ["es"], PE: ["es"], IT: ["it"], SM: ["it"], PT: ["pt"], BR: ["pt"],
  NL: ["nl"], SE: ["sv"], FI: ["fi", "sv"], PL: ["pl"], CZ: ["cs"], HU: ["hu"], TR: ["tr"], CY: ["tr"],
  RU: ["ru"], BY: ["ru"], KZ: ["kk", "ru"], KG: ["ru"], TJ: ["ru"], UZ: ["uz", "ru"],
  KR: ["ko"], JP: ["ja"], CN: ["zh"], TW: ["zh"], HK: ["zh"], MO: ["zh"], SG: ["zh"],
  SA: ["ar"], AE: ["ar"], QA: ["ar"], EG: ["ar"], JO: ["ar"], KW: ["ar"], OM: ["ar"], BH: ["ar"], MA: ["ar", "fr"], TN: ["ar", "fr"],
};

export const cefrRank = (l: Cefr | "native"): number => (l === "native" ? CEFR.length : CEFR.indexOf(l) + 1);
export const levelName = (l: Cefr | "native") => (l === "native" ? "родной / свободный" : l);

/** Уровень по сертификату (если результат известен), иначе — указанный учеником. */
export function skillLevel(s: LangSkill): Cefr | "native" {
  if (s.level === "native") return "native";
  const r = s.cert ? LANG_TESTS[s.lang]?.find((t) => t.id === s.cert!.test)?.results.find((x) => x.label === s.cert!.result) : null;
  return r ? r.cefr : s.level;
}

export function certName(s: LangSkill): string | null {
  if (!s.cert) return null;
  const t = LANG_TESTS[s.lang]?.find((x) => x.id === s.cert!.test);
  return t ? `${t.name} ${s.cert.result}` : null;
}

export function findSkill(skills: LangSkill[] | undefined, lang: StudyLang): LangSkill | null {
  if (lang === "en") return null;
  return skills?.find((s) => s.lang === lang) ?? null;
}

/** Подпись уровня ученика: «немецкий B2 (Goethe-Zertifikat B2)» / «корейский B1, самооценка». */
export function skillLabel(s: LangSkill): string {
  const lvl = skillLevel(s);
  const cert = certName(s);
  return `${LANG_NAME[s.lang]} ${levelName(lvl)}${cert ? ` (${cert})` : lvl === "native" ? "" : ", самооценка"}`;
}

/** Свободный текст языка (ru/uz/en, как пишет ИИ в карточке вуза) → код. */
const ALIASES: [RegExp, StudyLang][] = [
  [/англ|english|ingliz|^en$/i, "en"],
  [/немец|german|deutsch|nemis|^de$/i, "de"],
  [/француз|french|fran[cç]ais|fransuz|^fr$/i, "fr"],
  [/испан|spanish|espa[nñ]ol|ispan|^es$/i, "es"],
  [/итальян|italian|italiano|italyan|^it$/i, "it"],
  [/португал|portug|^pt$/i, "pt"],
  [/нидерланд|голланд|dutch|nederlands|golland|^nl$/i, "nl"],
  [/швед|swedish|svenska|shved|^sv$/i, "sv"],
  [/финск|finnish|suomi|fin tili|^fi$/i, "fi"],
  [/польск|polish|polski|polyak|^pl$/i, "pl"],
  [/чешск|czech|čeština|chex|^cs$/i, "cs"],
  [/венгер|hungarian|magyar|venger|^hu$/i, "hu"],
  [/турец|turkish|türkçe|turk tili|^tr$/i, "tr"],
  [/русск|russian|русский|rus tili|^ru$/i, "ru"],
  [/корей|korean|한국어|koreys|^ko$/i, "ko"],
  [/япон|japanese|日本語|yapon|^ja$/i, "ja"],
  [/китай|chinese|mandarin|中文|xitoy|^zh$/i, "zh"],
  [/араб|arabic|arab tili|^ar$/i, "ar"],
  [/казах|kazakh|qozoq|^kk$/i, "kk"],
  [/узбек|uzbek|o['ʻ’]?zbek|^uz$/i, "uz"],
];
export function normalizeLang(text: string): StudyLang | null {
  const t = text.trim();
  if (!t) return null;
  for (const [re, code] of ALIASES) if (re.test(t)) return code;
  return null;
}

/** Языки обучения из свободного текста (карточка вуза от ИИ): без повторов, английский первым. Пусто → null (как раньше: только английский). */
export function programLangsFromText(list: string[] | null | undefined): ProgramLang[] | null {
  const codes = [...new Set((list ?? []).map(normalizeLang).filter((x): x is StudyLang => x != null))];
  if (!codes.length) return null;
  codes.sort((a, b) => (a === "en" ? -1 : b === "en" ? 1 : 0));
  return codes.map((lang) => ({ lang, minLevel: null }));
}

export type TrackStatus =
  | { lang: StudyLang; ok: true; via: "english" | "level" | "prep" | "unknown_min"; note: string | null }
  | { lang: StudyLang; ok: false; reason: string };

/**
 * Проходит ли ученик по языку на неанглийский трек программы.
 * Явный minLevel — жёсткий порог. Порог не указан — обычный DEFAULT_LOCAL_MIN: без языка или A1–A2 не проходит,
 * B1 проходит с пометкой «может не хватить», дальше — «уточни требования».
 */
export function localTrack(skills: LangSkill[] | undefined, t: ProgramLang): TrackStatus {
  const lang = t.lang;
  if (lang === "en") return { lang, ok: true, via: "english", note: null };
  const name = LANG_NAME[lang];
  const s = findSkill(skills, lang);
  const lvl = s ? skillLevel(s) : null;
  if (t.prep) {
    return { lang, ok: true, via: "prep", note: lvl ? `${name} ${levelName(lvl)} — плюс: подготовительный год пройдёт легче` : `есть подготовительный год языка (${name})` };
  }
  if (t.minLevel) {
    if (lvl && cefrRank(lvl) >= cefrRank(t.minLevel)) {
      return { lang, ok: true, via: "level", note: `${name} ${levelName(lvl)} — достаточно для обучения (нужен ${t.minLevel})${s?.cert || lvl === "native" ? "" : "; понадобится сертификат"}` };
    }
    return { lang, ok: false, reason: lvl ? `нужен ${name} ≥ ${t.minLevel} (сейчас ${levelName(lvl)})` : `нужен ${name} ≥ ${t.minLevel}` };
  }
  if (!lvl || cefrRank(lvl) <= cefrRank("A2")) {
    return { lang, ok: false, reason: lvl ? `обучение на языке: ${name}, обычно нужен ${DEFAULT_LOCAL_MIN}–C1 (сейчас ${lvl})` : `обучение на языке: ${name}, обычно нужен ${DEFAULT_LOCAL_MIN}–C1` };
  }
  const enough = cefrRank(lvl) >= cefrRank(DEFAULT_LOCAL_MIN);
  return {
    lang,
    ok: true,
    via: "unknown_min",
    note: enough
      ? `${name} ${levelName(lvl)} — обычно достаточно; точный порог уточни у вуза`
      : `${name} ${lvl} — может не хватить: обычно нужен ${DEFAULT_LOCAL_MIN}–C1`,
  };
}

/** Языки обучения программы; пусто — только английский. */
export function programLangs(p: { languages?: ProgramLang[] | null }): ProgramLang[] {
  return p.languages?.length ? p.languages : [{ lang: "en" }];
}

/** Подпись языков обучения для карточки: «английский (IELTS ≥ 6,5) или немецкий (C1)». */
export function programLangsLabel(p: { languages?: ProgramLang[] | null; requirements?: { minIelts: number | null } }): string {
  return programLangs(p)
    .map((t) => {
      if (t.lang === "en") return `английский${p.requirements?.minIelts != null ? ` (IELTS ≥ ${String(p.requirements.minIelts).replace(".", ",")})` : ""}`;
      const extra = t.prep ? "подготовительный год" : t.minLevel ? `≥ ${t.minLevel}` : `обычно ${DEFAULT_LOCAL_MIN}–C1, уточнить`;
      return `${LANG_NAME[t.lang]} (${extra})`;
    })
    .join(" или ");
}

/** Можно учиться на английском — тогда для программы важны IELTS и похожие экзамены. */
export const hasEnglishTrack = (p: { languages?: ProgramLang[] | null }) => programLangs(p).some((t) => t.lang === "en");

/** Требование по языку обучения для экрана программы: порог, какими экзаменами подтверждают, уровень ученика. */
export interface LangRequirement {
  lang: StudyLang;
  name: string;
  /** «IELTS ≥ 6,5», «не ниже C1», «обычно B2–C1 — точный порог уточни у вуза», «подготовительный год…». */
  level: string;
  /** Экзамены, которыми подтверждают уровень (из LANG_TESTS; для английского — IELTS). */
  certificates: string[];
  /** Уровень ученика: «IELTS 6,5», «немецкий B2 (Goethe-Zertifikat B2)»; null — не указан. */
  mine: string | null;
  prep: boolean;
  /** Узбекский и русский в вузах Узбекистана — язык школы, уровень не спрашивают. */
  school: boolean;
}

const comma = (x: number) => String(x).replace(".", ",");
const certTitle = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, "");

/** Экзамены, которыми подтверждают уровень языка (названия без пояснений в скобках). */
export const langCertificates = (lang: StudyLang): string[] => (lang === "en" ? ["IELTS"] : [...new Set((LANG_TESTS[lang] ?? []).map((t) => certTitle(t.name)))]);

/**
 * Требования по языкам обучения программы — каждому треку своя строка. Английский — через IELTS,
 * остальные — уровень CEFR и сертификаты этого языка; ничего не придумываем: порога нет — «уточни у вуза».
 */
export function languageRequirements(
  p: { languages?: ProgramLang[] | null; requirements?: { minIelts: number | null }; isLocal?: boolean },
  profile: { ielts: number | null; languages?: LangSkill[] } | null,
): LangRequirement[] {
  return programLangs(p).map((t) => {
    const name = LANG_NAME[t.lang];
    if (t.lang === "en") {
      const min = p.requirements?.minIelts;
      return {
        lang: t.lang, name, prep: false, school: false, certificates: langCertificates("en"),
        level: min != null ? `IELTS ≥ ${comma(min)}` : "порог IELTS уточни у вуза",
        mine: profile?.ielts != null ? `IELTS ${comma(profile.ielts)}` : null,
      };
    }
    const school = Boolean(p.isLocal && (t.lang === "uz" || t.lang === "ru"));
    const s = findSkill(profile?.languages, t.lang);
    return {
      lang: t.lang, name, prep: Boolean(t.prep), school, certificates: school ? [] : langCertificates(t.lang),
      level: school
        ? "язык школы — отдельный уровень не нужен"
        : t.prep
          ? "есть подготовительный год: знать язык заранее не обязательно"
          : t.minLevel
            ? `не ниже ${t.minLevel}`
            : `обычно ${DEFAULT_LOCAL_MIN}–C1 — точный порог уточни у вуза`,
      mine: s ? skillLabel(s) : null,
    };
  });
}

/**
 * Языки, которые ученику ещё нужно подтвердить экзаменом для программы без английского трека:
 * ни один трек не закрыт уровнем с сертификатом (или родным) — берём основной язык программы.
 * Подготовительный год и язык школы экзамена заранее не требуют.
 */
export function langExamNeed(p: { languages?: ProgramLang[] | null; isLocal?: boolean }, skills: LangSkill[] | undefined): ProgramLang | null {
  if (hasEnglishTrack(p)) return null;
  const tracks = programLangs(p).filter((t) => !(p.isLocal && (t.lang === "uz" || t.lang === "ru")));
  if (!tracks.length || tracks.some((t) => t.prep)) return null;
  const closed = tracks.some((t) => {
    const s = findSkill(skills, t.lang);
    return Boolean(s && (s.cert || s.level === "native") && cefrRank(skillLevel(s)) >= cefrRank(t.minLevel ?? DEFAULT_LOCAL_MIN));
  });
  return closed ? null : tracks[0];
}

/**
 * Насколько языки ученика подходят программе (для порядка в подборе при равных метках, не для меток):
 * 2 — учится на языке, который знает на B2+, 1 — знает язык страны / подготовительного года на B1+, 0 — нет.
 */
export function languageAdvantage(skills: LangSkill[] | undefined, program: { country: string; languages?: ProgramLang[] | null }): number {
  if (!skills?.length) return 0;
  const tracks = programLangs(program).filter((t) => t.lang !== "en");
  for (const t of tracks) {
    const s = findSkill(skills, t.lang);
    if (s && cefrRank(skillLevel(s)) >= cefrRank("B2") && !t.prep) return 2;
  }
  const local = new Set<StudyLang>([...tracks.map((t) => t.lang), ...(COUNTRY_LANGS[program.country.toUpperCase()] ?? [])]);
  return skills.some((s) => local.has(s.lang) && s.lang !== "uz" && cefrRank(skillLevel(s)) >= cefrRank("B1")) ? 1 : 0;
}
