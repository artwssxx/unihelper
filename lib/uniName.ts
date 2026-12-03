// Ключ названия вуза для поиска дублей: «Akfa» и «Akfa University», «Inha University in Tashkent» и «Inha» —
// один вуз. Убираем регистр, диакритику, пунктуацию и общие слова (университет на разных языках, институт, Ташкент,
// of/the/in/de/di…), города приводим к английскому написанию (Wien → Vienna, München → Munich), порядок слов не важен:
// «Universität Wien» = «University of Vienna» = «Wiener Universität», «Technische Universität Wien» = «Vienna University
// of Technology». Значимые слова остаются: «Vienna University of Technology» ≠ «University of Vienna»,
// «Technische Universität München» ≠ «Ludwig-Maximilians-Universität München».

/** Буквы, которых нет в NFKD-разложении: «København», «Łódź», «Straße», «Kırıkkale». */
const LETTERS: Record<string, string> = { ø: "o", æ: "ae", œ: "oe", ß: "ss", ł: "l", đ: "d", ı: "i", þ: "th" };

// Диакритика снимается и у кириллицы («й» → «и»), поэтому словари ниже приводятся к той же форме.
const base = (s: string) =>
  s.toLowerCase().replace(/[øæœßłđıþ]/g, (c) => LETTERS[c] ?? c).normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9а-яё ]/gi, " ").replace(/\s+/g, " ").trim();

const GENERIC = new Set(
  [
    "university", "universiteti", "universitet", "университет", "университета", "institute", "instituti", "институт", "of", "the", "in", "and",
    "tashkent", "toshkent", "ташкент", "ташкентский", "ташкенте", "international", "xalqaro", "международный", "branch", "filiali", "филиал",
    // «Университет» на других языках
    "universität", "universitaet", "universidad", "universidade", "université", "università", "universiteit", "uniwersytet", "universitetet",
    "üniversitesi", "universitatea", "univerzita", "univerzitet", "univerza", "universitas", "universiti", "egyetem", "yliopisto", "daigaku", "daehakgyo",
    // Служебные слова: «Università degli Studi di Milano» = «University of Milan»
    "at", "for", "de", "di", "da", "do", "du", "des", "del", "della", "degli", "dei", "delle", "der", "die", "das", "zu", "la", "le", "les", "el",
    "los", "las", "y", "et", "und", "studi",
  ].map(base),
);

/** Одно написание для городов и частых слов: местное и прилагательное → английское. */
const SAME = new Map(
  Object.entries({
    wien: "vienna", wiener: "vienna",
    münchen: "munich", muenchen: "munich", münchner: "munich", münchener: "munich",
    köln: "cologne", koeln: "cologne", kölner: "cologne",
    praha: "prague", praze: "prague", pražská: "prague",
    warszawa: "warsaw", warszawie: "warsaw", warszawski: "warsaw", warszawska: "warsaw",
    roma: "rome", milano: "milan", firenze: "florence", napoli: "naples", torino: "turin", venezia: "venice", genova: "genoa", padova: "padua",
    lisboa: "lisbon", københavn: "copenhagen", københavns: "copenhagen", göteborg: "gothenburg", göteborgs: "gothenburg",
    moskva: "moscow", moskovskiy: "moscow", moskovskij: "moscow", moskovsky: "moscow", москва: "moscow", московский: "moscow",
    athina: "athens", beograd: "belgrade", bucurești: "bucharest", bucuresti: "bucharest", bruxelles: "brussels", brussel: "brussels",
    genève: "geneva", nürnberg: "nuremberg", sevilla: "seville", helsingin: "helsinki", karlova: "charles",
    // «Технический» на разных языках: «Technische Universität» = «University of Technology» = «Politecnico»
    technische: "tech", technical: "tech", technological: "tech", technology: "tech", technik: "tech", teknik: "tech", técnica: "tech",
    tecnica: "tech", tecnico: "tech", técnico: "tech", tecnológica: "tech", technická: "tech", technický: "tech", politecnico: "tech",
    politècnica: "tech", politecnica: "tech", polytechnic: "tech", polytechnique: "tech", politechnika: "tech", технический: "tech", tu: "tech",
    государственный: "state", национальный: "national", tudományegyetem: "university",
  }).map(([k, v]) => [base(k), v]),
);

/**
 * Известные сокращения и короткие названия → ключ полного названия (уже после замен выше):
 * «KAIST» = «Korea Advanced Institute of Science & Technology», «ELTE (Eötvös Loránd University)» = «Eötvös Loránd».
 */
const CANON: Record<string, string> = {
  kaist: "advanced korea science tech", "advanced korea science": "advanced korea science tech",
  mit: "massachusetts tech",
  tum: "munich tech",
  lmu: "ludwig maximilians munich", "lmu munich": "ludwig maximilians munich",
  elte: "eotvos lorand", "elte eotvos lorand": "eotvos lorand",
  metu: "east middle tech", odtu: "east middle tech", "dogu orta tech": "east middle tech",
  itu: "istanbul tech",
  eth: "eth zurich", "federal swiss tech zurich": "eth zurich",
  ucl: "college london",
};

export function uniKey(name: string): string {
  const words = base(name).split(" ").filter(Boolean).map((w) => SAME.get(w) ?? w);
  const core = words.filter((w) => !GENERIC.has(w));
  // Порядок слов не важен («Vienna University of Technology» = «Technische Universität Wien»), повторы — один раз.
  const key = [...new Set(core.length ? core : words)].sort().join(" ");
  return CANON[key] ?? key;
}

/** Ключ вуза с учётом страны: «Inha University» в Корее и «Inha University in Tashkent» — разные записи. */
export const uniCountryKey = (p: { university: string; country: string }) => `${String(p.country).toUpperCase()}:${uniKey(p.university)}`;
