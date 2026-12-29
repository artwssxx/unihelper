// База проверенных знаний Юни: факты с официальных страниц (URL + дословная цитата) и поиск под вопрос ученика.
// Чистая логика без сервера и сети — индекс строится из переданных фактов, поиск работает по-русски, по-узбекски и по-английски.

export type KnowledgeTopic = "tests" | "admissions" | "scholarships" | "uzbekistan" | "essays" | "country";

export interface KnowledgeFact {
  id: string;
  topic: KnowledgeTopic;
  title: string;
  text: string;
  tags: string[];
  countries?: string[];
  source_url: string;
  excerpt?: string;
  as_of: string;
  kind?: "official" | "statistics";
}

// ── Страны: как их называют в вопросах (начало слова, без окончаний) ──
const COUNTRY_ALIASES: Record<string, string[]> = {
  US: ["=сша", "америк", "=usa", "=the us", "=u s", "=the states", "america", "aqsh", "amerika"],
  GB: ["великобритан", "британ", "англи", "лондон", "=uk", "britain", "england", "buyuk britaniya", "angliya"],
  CA: ["канад", "canad", "kanada"],
  DE: ["германи", "немецк", "germany", "german", "deutschland", "germaniya"],
  KR: ["коре", "сеул", "korea", "seoul", "koreya", "janubiy koreya"],
  JP: ["япони", "токио", "japan", "tokyo", "yaponiya"],
  CN: ["кита", "пекин", "шанха", "china", "chinese", "beijing", "xitoy"],
  TR: ["турци", "турецк", "стамбул", "turkey", "turkiye", "türkiye", "istanbul", "turkiya"],
  HU: ["венгри", "будапешт", "hungar", "budapest", "vengriya"],
  IT: ["итали", "italy", "italian", "italiya"],
  FR: ["франци", "париж", "france", "french", "paris", "fransiya"],
  NL: ["нидерланд", "голланд", "netherland", "holland", "dutch", "niderlandiya", "gollandiya"],
  PL: ["польш", "польск", "варшав", "poland", "polish", "polsha"],
  CZ: ["чехи", "чешск", "праг", "czech", "chexiya"],
  AT: ["австри", "вена", "вене", "austria", "vienna", "avstriya"],
  SE: ["швеци", "sweden", "swedish", "shvetsiya"],
  FI: ["финлянд", "finland", "finnish", "finlyandiya"],
  ES: ["испани", "spain", "spanish", "ispaniya"],
  BE: ["бельги", "belgi", "belgiya"],
  IE: ["ирланди", "ireland", "irish", "irlandiya"],
  CH: ["швейцари", "switzerland", "swiss", "shveytsariya"],
  LV: ["латви", "рига", "latvia", "latviya"],
  LT: ["литв", "lithuania", "litva"],
  EE: ["эстони", "estonia", "estoniya"],
  SK: ["словаки", "slovakia", "slovak", "slovakiya"],
  RO: ["румыни", "romania", "ruminiya"],
  RU: ["росси", "москв", "russia", "russian", "rossiya", "moskva"],
  KZ: ["казахстан", "алмат", "астан", "kazakhstan", "qozog", "qozogiston"],
  KG: ["кыргыз", "киргиз", "бишкек", "kyrgyz", "qirgiz", "qirg'iz"],
  MY: ["малайзи", "malaysia", "malayziya"],
  SG: ["сингапур", "singapore", "singapur"],
  HK: ["гонконг", "hong kong", "hongkong", "gonkong"],
  AE: ["=оаэ", "эмират", "дуба", "абу-даби", "=uae", "emirates", "dubai", "abu dhabi", "=baa"],
  SA: ["саудовск", "saudi", "saudiya"],
  QA: ["катар", "qatar", "qatar"],
  IN: ["инди", "india", "hindiston"],
  ID: ["индонези", "indonesia", "indoneziya"],
  TH: ["таиланд", "тайланд", "thailand", "tailand"],
  BN: ["бруне", "brunei", "bruney"],
  AU: ["австрали", "australia", "avstraliya"],
  UZ: ["узбекистан", "ташкент", "uzbekistan", "tashkent", "o'zbekiston", "ozbekiston", "toshkent"],
};

// ── Понятия: разные слова на трёх языках → один знак (начало слова) ──
const CONCEPTS: [string, string[]][] = [
  ["#grant", ["стипенд", "грант", "бесплатн", "фондир", "scholarsh", "stipend", "grant", "fully funded", "funding", "financial aid", "stipendiya", "grant", "bepul", "moliyal"]],
  ["#sat", ["=sat", "=сат", "digital sat", "bluebook"]],
  ["#ielts", ["ielts", "айелтс", "айлтс", "ielts"]],
  ["#toefl", ["toefl", "тофл"]],
  ["#det", ["duolingo", "дуолинго", "=det"]],
  ["#english", ["английск", "english", "ingliz"]],
  ["#essay", ["эссе", "essay", "insho", "мотивацион", "motivation", "statement", "сочинен", "personal statement", "study plan", "letter of intent"]],
  ["#rec", ["рекомендац", "recommend", "reference", "tavsiya"]],
  ["#interview", ["интервью", "собеседован", "interview", "suhbat", "intervyu"]],
  ["#visa", ["виза", "визу", "визы", "визе", "visa", "viza", "посольств", "embassy", "elchixona"]],
  ["#deadline", ["дедлайн", "срок", "когда подав", "deadline", "muddat", "qachon"]],
  ["#foundation", ["foundation", "фундамент", "подготовит", "studienkolleg", "штудиенколлег", "preparatory", "tayyorlov", "prep year", "feststellung"]],
  ["#attestat", ["аттестат", "attestat", "11 лет", "12 лет", "11 класс", "school certificate", "school leaving", "shahodatnoma", "11 yil", "12 yil"]],
  ["#apostille", ["апостил", "apostil", "легализ", "legaliz", "нотариал", "notarial", "перевод документ"]],
  ["#cost", ["стоимост", "сколько стоит", "цена", "плата", "контракт", "tuition", "fee", "narx", "to'lov", "tolov", "kontrakt"]],
  ["#living", ["проживан", "жиль", "жить", "жизн", "общежит", "cost of living", "living", "accommodation", "dormitor", "yotoqxona", "yashash"]],
  ["#work", ["подработ", "работать", "work right", "part-time", "ishlash"]],
  ["#bank", ["блокированн", "sperrkonto", "blocked account", "финансовые гарант", "proof of funds", "bank statement"]],
  ["#commonapp", ["common app", "коммон", "commonapp"]],
  ["#ucas", ["=ucas", "юкас"]],
  ["#activities", ["активност", "внеклассн", "extracurricular", "activit", "faoliyat", "волонт", "volunteer"]],
  ["#needblind", ["need-blind", "need blind", "need-aware", "meets full need", "финансовая помощь", "financial aid", "css profile"]],
  ["#ed", ["early decision", "early action", "ранн", "regular decision"]],
  ["#testoptional", ["test-optional", "test optional", "без sat", "без экзамен", "test-required"]],
  ["#bachelor", ["бакалавр", "bachelor", "undergrad", "bakalavr"]],
  ["#master", ["магистр", "master", "graduate", "magistr"]],
  ["#dtm", ["=дтм", "=dtm", "uzbmb", "абитуриент", "вступительн", "abituriyent", "test sinov"]],
  ["#elyurt", ["эл-юрт", "эл юрт", "el-yurt", "el yurt", "elyurt", "umidi"]],
  ["#gpa", ["=gpa", "средний балл", "оценк", "o'rtacha ball", "baho"]],
  ["#reading", ["reading", "чтени", "o'qish"]],
  ["#listening", ["listening", "аудирован", "tinglash"]],
  ["#writing", ["writing", "письм", "yozish"]],
  ["#speaking", ["speaking", "говорени", "gapirish"]],
  ["#math", ["math", "математ", "matematika", "алгебр", "геометр"]],
  ["#score", ["балл", "score", "band", "шкал", "ball", "результат"]],
  ["#format", ["формат", "структур", "сколько вопрос", "сколько времени", "format", "structure", "how many", "tuzilish"]],
  ["#stats", ["статистик", "сколько студент", "statistic", "how many students", "статистика"]],
];

const STOP = new Set(
  "и в во на по с со к ко о об от до из за для не ни но а же ли бы то это как что чтобы или у я ты мы вы он она они мне меня мой моя мои твой есть быть будет можно нужно надо какой какая какие какое где когда сколько ещё еще уже очень the a an of to in on for is are be can i my me you your do does what how which with and or at by from it this that va bilan uchun men sen biz siz u qanday qaysi qachon nima bu ham yoki mumkin kerak".split(
    " ",
  ),
);

// Слишком общие слова: «университет» есть почти в каждом факте и сам по себе не тема вопроса.
const GENERIC = new Set(["univer", "универ", "colleg", "вуз", "вуза", "вузы", "вузе", "вузов", "oliy", "studen", "студен", "учиться", "учитьс", "study", "studyi"]);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/ё/g, "е");

const spacedOf = (text: string) => ` ${norm(text).replace(/[^\p{L}\p{N}']+/gu, " ")} `;
/** Совпадение: «=слово» — целое слово, фраза с пробелом — подстрока, иначе — начало слова. */
const hasAlias = (spaced: string, a: string) =>
  a.startsWith("=") ? spaced.includes(` ${a.slice(1)} `) : spaced.includes(` ${a.replace(/[^\p{L}\p{N}' ]+/gu, " ")}`);

/** Страны, названные в тексте (ISO-2). */
export function mentionedCountries(text: string): string[] {
  const t = spacedOf(text);
  return Object.entries(COUNTRY_ALIASES)
    .filter(([, aliases]) => aliases.some((a) => hasAlias(t, a)))
    .map(([code]) => code);
}

/** Токены для поиска: понятия (#grant…), страны (@DE) и основы слов (первые 6 букв). */
export function tokens(text: string): string[] {
  const t = norm(text);
  const out: string[] = [];
  const spaced = spacedOf(text);
  for (const [concept, words] of CONCEPTS) if (words.some((w) => hasAlias(spaced, w))) out.push(concept);
  for (const c of mentionedCountries(text)) out.push(`@${c}`);
  for (const w of t.split(/[^\p{L}\p{N}']+/u)) {
    const word = w.replace(/^'+|'+$/g, "");
    // Числа без слов («11» в задаче) не тема: возраст, класс и годы ловят понятия (#attestat и т. п.).
    if (!word || STOP.has(word) || word.length < 3 || /^\d+$/.test(word)) continue;
    const stem = word.length > 6 ? word.slice(0, 6) : word;
    if (GENERIC.has(stem)) continue;
    out.push(stem);
  }
  return out;
}

export interface KnowledgeIndex {
  facts: KnowledgeFact[];
  head: Set<string>[]; // заголовок + теги + страны
  body: Set<string>[]; // текст
  df: Map<string, number>;
}

export function buildIndex(facts: KnowledgeFact[]): KnowledgeIndex {
  const head: Set<string>[] = [];
  const body: Set<string>[] = [];
  const df = new Map<string, number>();
  for (const f of facts) {
    const h = new Set([...tokens(`${f.title} ${f.tags.join(" ")}`), ...(f.countries ?? []).map((c) => `@${c}`)]);
    const b = new Set(tokens(f.text));
    head.push(h);
    body.push(b);
    for (const tok of new Set([...h, ...b])) df.set(tok, (df.get(tok) ?? 0) + 1);
  }
  return { facts, head, body, df };
}

export interface SearchOptions {
  /** Страны из профиля ученика — небольшой плюс, если в вопросе стран нет. */
  profileCountries?: string[];
  limit?: number;
  /** Минимальная сумма очков: ниже — факт не по теме. */
  minScore?: number;
  topics?: KnowledgeTopic[];
  /** Страны, о которых спрашивают, но не названные словами (страна вуза из вопроса). */
  askedCountries?: string[];
  /** Вопрос точно про эти страны (назван их вуз): факты других стран не берём совсем. */
  strictCountries?: boolean;
}

/** Лучшие факты под вопрос. Пустой массив — в базе ничего по теме. */
export function searchKnowledge(index: KnowledgeIndex, query: string, o: SearchOptions = {}): KnowledgeFact[] {
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const asked = [...new Set([...q.filter((t) => t.startsWith("@")).map((t) => t.slice(1)), ...(o.askedCountries ?? [])])];
  const n = index.facts.length;
  const idf = (tok: string) => Math.log(1 + (n - (index.df.get(tok) ?? 0) + 0.5) / ((index.df.get(tok) ?? 0) + 0.5));
  const scored: { f: KnowledgeFact; s: number }[] = [];
  index.facts.forEach((f, i) => {
    if (o.topics && !o.topics.includes(f.topic)) return;
    let s = 0;
    // «Якорь» — совпало понятие (#grant…) или слово из заголовка/тегов. Одни общие слова в тексте
    // («получается», «нужно») не делают факт ответом на вопрос.
    let anchor = false;
    for (const tok of q) {
      if (tok.startsWith("@")) continue; // страны — отдельно ниже
      const concept = tok.startsWith("#");
      const w = concept ? 1.6 : 1;
      if (index.head[i].has(tok)) {
        s += 2 * w * idf(tok);
        anchor = true;
      } else if (index.body[i].has(tok)) {
        s += w * idf(tok);
        if (concept) anchor = true;
      }
    }
    if (!anchor) return;
    const fc = f.countries ?? [];
    if (asked.length) {
      if (fc.some((c) => asked.includes(c))) s += 2.5;
      else if (fc.length) s *= 0.35; // спросили про другую страну
    } else if (o.profileCountries?.length && fc.some((c) => o.profileCountries!.includes(c))) s += 0.8;
    scored.push({ f, s });
  });
  const min = o.minScore ?? 3;
  let ok = scored.filter((x) => x.s >= min);
  // Спросили про конкретные страны — факты других стран не показываем, если есть свои.
  if (asked.length) {
    const own = ok.filter((x) => !x.f.countries?.length || x.f.countries.some((c) => asked.includes(c)));
    if (own.length || o.strictCountries) ok = own;
  }
  return ok
    .sort((a, b) => b.s - a.s)
    .slice(0, o.limit ?? 6)
    .map((x) => x.f);
}

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

/** Блок для промпта: факт, источник и дата проверки. */
export function formatKnowledge(facts: KnowledgeFact[], maxChars = 520): string {
  return facts
    .map((f, i) => {
      const text = f.text.length > maxChars ? `${f.text.slice(0, maxChars).replace(/\s+\S*$/, "")}…` : f.text;
      return `${i + 1}. ${f.title}. ${text} [источник: ${host(f.source_url)}; ${f.as_of}]`;
    })
    .join("\n");
}

/** Проверка записи базы: обязательные поля, https-источник, цитата. Возвращает список проблем. */
export function factProblems(f: Partial<KnowledgeFact>): string[] {
  const p: string[] = [];
  if (!f.id || !/^[a-z0-9][a-z0-9_-]*$/.test(f.id)) p.push("id");
  if (!f.title?.trim()) p.push("title");
  if (!f.text?.trim() || f.text.trim().length < 5) p.push("text");
  if (!f.source_url || !/^https:\/\//.test(f.source_url)) p.push("source_url");
  if (!f.as_of?.trim()) p.push("as_of");
  if (!Array.isArray(f.tags)) p.push("tags");
  if (f.countries && !f.countries.every((c) => /^[A-Z]{2}$/.test(c))) p.push("countries");
  return p;
}
