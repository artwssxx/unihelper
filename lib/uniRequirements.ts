// Требования конкретных вузов для Юни: факты с официальных страниц вуза (или официальных национальных порталов приёма),
// у каждого — ссылка и дословная цитата. Данные — data/knowledge/unis/<страна>.json, сверка цитат — scripts/knowledge/verify.mjs.
// Здесь только чистая логика: какие вузы названы в вопросе (в том числе по-русски, по-узбекски и с опечатками) и блок для промпта.

export const REQ_FIELDS = ["apply", "deadline", "school", "english", "language", "tests", "grades", "documents", "interview", "cost", "aid", "stats"] as const;
export type ReqField = (typeof REQ_FIELDS)[number];

export const REQ_LABEL: Record<ReqField, string> = {
  apply: "Как подать",
  deadline: "Сроки",
  school: "Аттестат и подготовительный год",
  english: "Английский",
  language: "Язык обучения (не английский)",
  tests: "Тесты и вступительные экзамены",
  grades: "Оценки",
  documents: "Документы",
  interview: "Интервью",
  cost: "Стоимость",
  aid: "Гранты и финпомощь",
  stats: "Статистика приёма",
};

export const REQ_LEVELS = ["bachelor", "master", "foundation", "all"] as const;
export type ReqLevel = (typeof REQ_LEVELS)[number];
const LEVEL_LABEL: Record<ReqLevel, string> = { bachelor: "бакалавриат", master: "магистратура", foundation: "подготовительный год", all: "" };

export interface UniReqFact {
  id: string;
  field: ReqField;
  level?: ReqLevel;
  /** Коротко по-русски, только то, что есть в цитате. */
  text: string;
  source_url: string;
  /** Дословная цитата со страницы (части можно соединить « … »). */
  excerpt: string;
  /** Когда факт собран (ISO-дата). */
  as_of: string;
}

export interface UniReq {
  /** Уникальный ключ: <страна>-<короткое имя>, латиница. */
  key: string;
  name: string;
  /** Как вуз называют в вопросах: официальное и местное название, сокращения, частые опечатки, по-русски и по-узбекски. */
  aliases: string[];
  country: string;
  city?: string;
  site: string;
  /** Другие официальные домены вуза (сайт приёма на отдельном домене). */
  domains?: string[];
  facts: UniReqFact[];
}

/** Официальные национальные порталы приёма и стипендий, на которые можно ссылаться в фактах вуза. */
export const OFFICIAL_HOSTS = [
  "ucas.com", "commonapp.org", "uni-assist.de", "daad.de", "study-in-germany.de", "hochschulstart.de", "anabin.kmk.org", "kmk.org",
  "campusfrance.org", "parcoursup.fr", "monmaster.gouv.fr", "studielink.nl", "nuffic.nl", "studyinnl.org", "universitaly.it",
  "studyinkorea.go.kr", "niied.go.kr", "jasso.go.jp", "mext.go.jp", "studyinjapan.go.jp", "campuschina.org", "csc.edu.cn",
  "turkiyeburslari.gov.tr", "yok.gov.tr", "stipendiumhungaricum.hu", "tempus.hu", "educationmalaysia.gov.my", "studymalaysia.com",
  "education-in-russia.com", "russia.study", "studyinrussia.ru", "nawa.gov.pl", "study.gov.pl", "msmt.gov.cz", "msmt.cz", "studyin.cz",
  "uzbmb.uz", "edu.uz", "gov.uz", "lex.uz", "educationusa.state.gov", "studyinholland.nl", "moe.gov.sg", "enic.kz", "edu.gov.kz", "gov.kz",
  "egov.kz", "mohesr.gov.ae", "moe.gov.ae", "canada.ca", "educanada.ca", "gov.uk", "study-in.de", "studiare-in-italia.it", "mur.gov.it",
  "studyinkorea.go.kr", "gks.go.kr", "studyinturkiye.gov.tr", "dzu.gov.cz",
];

/** Домен без www и поддоменов вида admissions.: последние две части (для .ac.uk, .edu.cn и т. п. — три). */
export function baseDomain(urlOrHost: string): string {
  let host = urlOrHost;
  try {
    host = new URL(urlOrHost.includes("://") ? urlOrHost : `https://${urlOrHost}`).hostname;
  } catch {
    /* оставляем как есть */
  }
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  const second = parts[parts.length - 2] ?? "";
  const keep = parts.length > 2 && /^(ac|edu|co|com|gov|org|go|or|ne|net)$/.test(second) && (parts[parts.length - 1] ?? "").length === 2 ? 3 : 2;
  return parts.slice(-keep).join(".");
}

/** Ссылка факта — с официального сайта вуза или национального портала. */
export function isOfficialSource(uni: Pick<UniReq, "site" | "domains">, url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  const own = [uni.site, ...(uni.domains ?? [])].map(baseDomain);
  const ok = (d: string) => host === d || host.endsWith(`.${d}`);
  return own.some(ok) || OFFICIAL_HOSTS.some(ok);
}

// ── Поиск вузов в тексте ──

/** Нормализация: без диакритики и регистра, ё → е, знаки → пробел. */
export function normText(s: string): string {
  return ` ${s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[ʻʼ'’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;
}

const CYR = /[а-яіїўқғҳ]/;
// Узбекские окончания у латинских названий: «KAISTga», «Sorbonnada», «TUMni».
const UZ_SUFFIX = "(?:ga|ka|qa|da|ta|dan|tan|ni|ning|dagi|lar|larga|larda)?";

interface AliasRe {
  uni: UniReq;
  re: RegExp;
  /** Короткое сокращение (MIT, UCL): только заглавными в исходном тексте. */
  upper: boolean;
  len: number;
}

export interface UniReqIndex {
  list: UniReq[];
  aliases: AliasRe[];
  byCountry: Map<string, UniReq[]>;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Названия-слова (Brown, Duke, Rice…): считаем вузом только с заглавной буквы и не внутри «British Columbia». */
const COMMON_WORDS = new Set(["brown", "duke", "rice", "mate", "columbia", "bauman", "notre", "berea", "trinity", "wake", "emory"]);

export function buildUniReqIndex(list: UniReq[]): UniReqIndex {
  const aliases: AliasRe[] = [];
  for (const uni of list) {
    const seen = new Set<string>();
    for (const raw of [uni.name, ...uni.aliases]) {
      const a = normText(raw).trim();
      if (a.length < 2 || seen.has(a)) continue;
      seen.add(a);
      const isAcronym = /^[A-ZÀ-Ö]{2,3}$/.test(raw.trim());
      if (COMMON_WORDS.has(a)) {
        const cap = a[0]!.toUpperCase() + a.slice(1);
        aliases.push({ uni, re: new RegExp(`(?<![\\p{L}\\p{N}])(?<!British\\s)(?:${cap}|${a.toUpperCase()})${UZ_SUFFIX}(?![\\p{L}\\p{N}])`, "gu"), upper: true, len: a.length });
        continue;
      }
      if (isAcronym) {
        aliases.push({ uni, re: new RegExp(`(?<![\\p{L}\\p{N}])${esc(raw.trim())}(?![A-Z\\p{N}])`, "gu"), upper: true, len: a.length });
        continue;
      }
      // Русские названия склоняются («в Сорбонну», «в Мюнхенском техническом университете»): у каждого слова — основа и окончание.
      const body = CYR.test(a)
        ? a
            .split(" ")
            .map((w) => (w.length >= 5 ? `${esc(w.replace(/[аяоеыиуюйь]{1,2}$/, ""))}[а-яіїўқғҳ]{0,4}` : esc(w)))
            .join(" ")
        : `${esc(a)}${a.length >= 4 ? UZ_SUFFIX : ""}`;
      aliases.push({ uni, re: new RegExp(` ${body}(?= )`, "gu"), upper: false, len: a.length });
    }
  }
  // Длинные названия раньше: «Technical University of Munich» важнее «University of Munich» внутри него.
  aliases.sort((x, y) => y.len - x.len);
  const byCountry = new Map<string, UniReq[]>();
  for (const u of list) byCountry.set(u.country, [...(byCountry.get(u.country) ?? []), u]);
  return { list, aliases, byCountry };
}

/** Вузы, названные в тексте, в порядке упоминания (не больше max). */
export function findUniReqs(idx: UniReqIndex, text: string, max = 3): UniReq[] {
  const norm = normText(text);
  const taken: [number, number][] = [];
  const hits: { uni: UniReq; at: number }[] = [];
  const overlaps = (s: number, e: number) => taken.some(([a, b]) => s < b && e > a);
  for (const al of idx.aliases) {
    const src = al.upper ? text : norm;
    al.re.lastIndex = 0;
    for (const m of src.matchAll(al.re)) {
      const s = m.index ?? 0;
      const e = s + m[0].length;
      // Позиции в исходном тексте и в нормализованном разные — сокращения проверяем по своему списку отдельно.
      if (!al.upper && overlaps(s, e)) continue;
      if (!al.upper) taken.push([s, e]);
      if (!hits.some((h) => h.uni.key === al.uni.key)) hits.push({ uni: al.uni, at: al.upper ? s / Math.max(1, text.length) * norm.length : s });
    }
  }
  return hits.sort((a, b) => a.at - b.at).slice(0, max).map((h) => h.uni);
}

// ── Блоки для промпта ──

const FIELD_ORDER = new Map(REQ_FIELDS.map((f, i) => [f, i]));

function factLine(f: UniReqFact): string {
  const level = f.level && f.level !== "all" ? ` (${LEVEL_LABEL[f.level]})` : "";
  return `- ${REQ_LABEL[f.field]}${level}: ${f.text.trim()} [источник: ${f.source_url}]`;
}

// О чём спрашивают → какие поля показать первыми (остальные — следом, пока хватает места).
const FOCUS: [RegExp, ReqField[]][] = [
  [/стоим|цен|плат|сколько стоит|деньг|tuition|fee|cost|narx|to'?lov|kontrakt|контракт/i, ["cost", "aid"]],
  [/грант|стипенд|скидк|финпомощ|бесплатн|scholarship|financial aid|need-blind|grant|stipendiya|chegirma/i, ["aid", "cost"]],
  [/ielts|toefl|duolingo|англ|english|ingliz/i, ["english", "tests"]],
  [/sat|act|экзамен|тест|exam|test|imtihon/i, ["tests", "english"]],
  [/срок|дедлайн|когда подав|deadline|muddat|qachon/i, ["deadline", "apply"]],
  [/аттестат|11 класс|foundation|studienkolleg|подготовит|diploma|shahodatnoma|attestat|litsey|лицей|колледж/i, ["school", "documents"]],
  [/шанс|пройду|поступлю|возьмут|chance|imkoniyat|kira olaman|gpa|оценк|балл/i, ["school", "grades", "english", "tests", "interview", "stats", "aid"]],
  [/документ|апостил|нострифик|перевод|document|hujjat/i, ["documents", "school"]],
  [/интервью|собеседован|interview|suhbat/i, ["interview"]],
];

/** Порядок полей под вопрос: сначала то, о чём спрашивают, затем обычный порядок. */
export function fieldPriority(question = ""): Map<ReqField, number> {
  const first: ReqField[] = [];
  for (const [re, fields] of FOCUS) if (re.test(question)) for (const f of fields) if (!first.includes(f)) first.push(f);
  const order = [...first, ...REQ_FIELDS.filter((f) => !first.includes(f))];
  return new Map(order.map((f, i) => [f, i]));
}

/** Требования названных вузов: заголовок вуза и факты (сначала — о чём спрашивают), в пределах maxChars. */
export function formatUniReqs(list: UniReq[], countryName: (code: string) => string = (c) => c, maxChars = 7000, question = ""): string {
  if (!list.length) return "";
  const perUni = Math.max(1400, Math.floor(maxChars / list.length));
  const prio = fieldPriority(question);
  return list
    .map((u) => {
      const asOf = u.facts.map((f) => f.as_of).sort().pop();
      const head = `▸ ${u.name} — ${countryName(u.country)}${u.city ? `, ${u.city}` : ""} (сайт: ${u.site}; данные на: ${asOf ?? "—"})`;
      const facts = [...u.facts].sort((a, b) => (prio.get(a.field) ?? 99) - (prio.get(b.field) ?? 99));
      const shown: UniReqFact[] = [];
      let size = head.length;
      for (const f of facts) {
        const line = factLine(f);
        if (size + line.length > perUni) continue;
        shown.push(f);
        size += line.length + 1;
      }
      // В блоке — обычный порядок полей (как подать → сроки → аттестат → …), отбор — по вопросу.
      shown.sort((a, b) => (FIELD_ORDER.get(a.field) ?? 99) - (FIELD_ORDER.get(b.field) ?? 99));
      const lines = [head, ...shown.map(factLine)];
      const have = new Set(facts.map((f) => f.field));
      const cut = [...new Set(facts.filter((f) => !shown.includes(f)).map((f) => f.field))];
      if (cut.length) lines.push(`- Ещё в базе (не вошло сюда): ${cut.map((f) => REQ_LABEL[f].toLowerCase()).join(", ")} — если спросят, предложи уточнить вопрос`);
      const missing = (["english", "tests", "school", "deadline", "cost", "aid"] as ReqField[]).filter((f) => !have.has(f));
      if (missing.length) lines.push(`- Нет в базе: ${missing.map((f) => REQ_LABEL[f].toLowerCase()).join(", ")} — это сверить на ${u.site}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

/** Вопрос о вузах страны вообще («какие вузы в Германии», «топ вузов Кореи»). */
export const ASKS_UNIS = /(вуз|универ|институт|колледж|university|universit|college|oliy|universitet|topl|рейтинг|ranking|куда поступ|qayerga|where to (apply|study))/i;

/** Короткий список вузов страны из базы: название, город и одна главная строка (язык или как подать). */
export function countryUniList(idx: UniReqIndex, country: string, max = 16, maxChars = 2200): string {
  const list = (idx.byCountry.get(country) ?? []).slice(0, max);
  const out: string[] = [];
  let size = 0;
  for (const u of list) {
    const f = u.facts.find((x) => x.field === "english") ?? u.facts.find((x) => x.field === "language") ?? u.facts.find((x) => x.field === "apply") ?? u.facts[0];
    const short = f ? `${REQ_LABEL[f.field]}: ${f.text.length > 120 ? `${f.text.slice(0, 117).trimEnd()}…` : f.text}` : "";
    const line = `- ${u.name}${u.city ? ` (${u.city})` : ""}${short ? ` — ${short}` : ""}`;
    if (size + line.length > maxChars) break;
    out.push(line);
    size += line.length + 1;
  }
  return out.join("\n");
}

// ── Проверка данных (тесты и сборщики) ──

export function reqProblems(u: UniReq, fileCountry?: string): string[] {
  const p: string[] = [];
  const at = (s: string) => p.push(`${u.key}: ${s}`);
  if (!/^[a-z]{2}-[a-z0-9-]+$/.test(u.key)) at("ключ — <страна>-<имя> латиницей");
  if (fileCountry && u.country !== fileCountry) at(`страна ${u.country}, а файл ${fileCountry}`);
  if (!u.name?.trim()) at("нет названия");
  if (!Array.isArray(u.aliases) || !u.aliases.length) at("нет вариантов названия");
  if (!/^https:\/\//.test(u.site ?? "")) at("сайт — https://…");
  if (!Array.isArray(u.facts) || u.facts.length < 3) at("меньше 3 фактов");
  for (const f of u.facts ?? []) {
    const ft = (s: string) => at(`${f.id}: ${s}`);
    if (!f.id?.startsWith(`${u.key}-`)) ft("id начинается с ключа вуза");
    if (!REQ_FIELDS.includes(f.field)) ft(`поле ${f.field}`);
    if (f.level && !REQ_LEVELS.includes(f.level)) ft(`уровень ${f.level}`);
    if (!f.text?.trim() || f.text.length > 480) ft("текст пустой или длиннее 480 знаков");
    if (!/^https:\/\//.test(f.source_url ?? "")) ft("ссылка — https://…");
    else if (!isOfficialSource(u, f.source_url)) ft(`не официальный источник ${f.source_url}`);
    if (!f.excerpt || f.excerpt.trim().length < 15 || f.excerpt.length > 600) ft("цитата 15–600 знаков");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.as_of ?? "")) ft("as_of — ГГГГ-ММ-ДД");
    if (/шанс|вероятност|\d+\s?%\s*(шанс|поступ)/i.test(f.text)) ft("без шансов и вероятностей");
  }
  return p;
}
