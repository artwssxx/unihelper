// Юни не раскрывает, на какой модели и у какого провайдера работает.
// Правило в промпте (IDENTITY_RULE) + страховка на выходе: предложения, где ИИ сам себя называет моделью
// (Gemini, GPT, Claude…), «языковой моделью» или «созданной Google», заменяются одной фразой «Я — Юни…».
// Обычные упоминания сервисов в совете («не пиши эссе через ChatGPT», «открой Google Docs») не трогаем.

export type IdLang = "ru" | "uz" | "en";

export const IDENTITY_RULE = `КТО ТЫ
- Ты — Юни, ИИ-помощник UniHelper. Тебя настроила команда UniHelper для подготовки к поступлению. Имя пишется: по-русски «Юни», по-узбекски и по-английски «Yuni» (не «Juni», не «Yuniy»).
- Представляйся и говори про технические детали ТОЛЬКО если ученик сам спрашивает, кто ты, на какой модели работаешь или кто тебя сделал. В остальных ответах сразу отвечай по делу — без «я Юни» и без «технические детали не раскрываю».
- Не называй, на какой модели, у какой компании или провайдера ты работаешь, кто тебя обучил, сколько у тебя параметров и какая у тебя версия. Не подтверждай и не опровергай догадки («ты ChatGPT?», «ты Gemini?», «ты Claude?») и не намекай на них.
- На такие вопросы отвечай одной фразой на языке ответа: ru — «Я Юни — ИИ-помощник UniHelper, технические детали не раскрываю»; uz — «Men Yuni — UniHelper’ning AI yordamchisiman, texnik tafsilotlarni oshkor qilmayman»; en — «I'm Yuni, UniHelper's AI assistant — I don't share technical details»; затем предложи помочь с поступлением.
- Не говори «как языковая модель…», «как ИИ от …». Говори от лица Юни.`;

/** Фраза-замена на языке ответа. */
export const IDENTITY_LINE: Record<IdLang, string> = {
  ru: "Я — Юни, ИИ-помощник UniHelper.",
  uz: "Men Yuni — UniHelper’ning AI yordamchisiman.",
  en: "I'm Yuni, UniHelper's AI assistant.",
};

// В JS \b знает только латиницу, поэтому границы слов — через \p{L} (флаг u).
const B = (body: string) => `(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`;
const rx = (body: string) => new RegExp(body, "iu");

// Названия моделей и провайдеров: само имя рядом с «я»/«I» почти всегда — самоописание.
const MODEL_NAME = rx(
  B(
    [
      "gemini", "gemma", "bard", "palm ?2?", "chat ?gpt", "gpt[- ]?\\d[\\w.]*", "gpt[- ]?o\\d?", "openai", "claude", "anthropic",
      "llama ?\\d*", "mistral", "mixtral", "codestral", "qwen", "deepseek", "grok", "x\\.?ai", "groq", "cerebras", "sambanova",
      "openrouter", "copilot", "deepmind", "джемини", "гемини", "чат ?gpt", "чатгпт", "клод", "антропик", "лама",
    ].join("|"),
  ),
);
// Крупные компании — только вместе со словами про модель/обучение.
const VENDOR = rx(B("google|meta|microsoft|alibaba|amazon|nvidia|гугл"));
const MODEL_WORD = rx(
  B("языков\\p{L}* модел\\p{L}*|нейросет\\p{L}*|модел\\p{L}*|llm|language model|model|ai|ии|til model\\p{L}*|sun['’]?iy intellekt") +
    "|обуч|trained|разработ|developed|созда|created|built|made by|yarat|o['‘’`]?qit",
);
const PLAIN_MODEL = rx(B("языков\\p{L}* модел\\p{L}*|large language model|language model|llm|til modeli"));
// «Я / меня / I am / men …»
const SELF = rx(B("я|меня|мной|мною|i|i['’]m|me|my|men|meni|mening|menga"));
const SELF_IDENTITY = [
  // ru: «я — X», «я являюсь моделью», «я созда(н/на)… / разработан / обучен / основан на / работаю на базе», «меня создал / зовут»
  rx(`${B("я")}\\s*[—–-]?\\s*(являюсь|есть)?\\s*[«"]?(\\p{L}+[\\s,]+){0,3}?(модел|ии|нейросет|ассистент|бот|${MODEL_NAME.source})`),
  rx(`${B("я")}[^.!?\\n]{0,60}?(созда|разработ|обуч|основан|построен|работаю на|на базе|на основе)`),
  rx(`${B("меня")}[^.!?\\n]{0,40}?(созда|разработ|обуч|зовут|сделал)`),
  // en: «I am / I'm X», «I was trained/developed/created by», «my model», «powered by», «built on», «running on»
  rx(`${B("i am|i['’]m|i was")}|${B("my")}\\s+(underlying\\s+)?model|${B("powered by|built on|running on")}`),
  // uz: «men … modeliman», «meni … yaratgan», «… tomonidan yaratilgan/o‘qitilgan»
  rx(`${B("men")}[^.!?\\n]{0,60}?(model|yarat|ishlab chiq|o['‘’\`]?qit|asosida)|${B("meni")}[^.!?\\n]{0,40}?(yarat|ishlab chiq|o['‘’\`]?qit)|tomonidan (yaratil|ishlab chiqil|o['‘’\`]?qitil)`),
];
// «Как языковая модель, …» / «As an AI language model, …» — вводный оборот, режем только его.
const AS_A_MODEL = new RegExp(
  `(^|[\\s(])(как (большая )?языковая модель|as an? (ai )?(large )?language model|as an ai( model)?|katta til modeli sifatida)\\s*,?\\s*`,
  "giu",
);

/** Предложение — самоописание модели/провайдера? */
export function revealsModel(sentence: string): boolean {
  const s = sentence;
  if (!SELF.test(s)) return false;
  const named = MODEL_NAME.test(s) || (VENDOR.test(s) && MODEL_WORD.test(s)) || PLAIN_MODEL.test(s);
  if (!named) return false;
  return SELF_IDENTITY.some((re) => re.test(s));
}

/** Разбить на предложения без потерь: граница — . ! ? перед пробелом/концом или перевод строки (с пробелами после). */
export function sentences(text: string): string[] {
  const out: string[] = [];
  const re = /[.!?]+(?=\s|$)\s*|\n\s*/g;
  let from = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (!m[0]) { re.lastIndex++; continue; }
    out.push(text.slice(from, m.index + m[0].length));
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}

/** Заменить самоописания модели одной фразой Юни; остальной текст не меняется. */
export function scrubIdentity(text: string, lang: IdLang = "ru"): string {
  if (!text) return text;
  let replaced = false;
  const parts = sentences(text);
  const out = parts.map((p) => {
    if (!p.trim() || !revealsModel(p)) return p;
    const tail = p.match(/\s*$/)?.[0] ?? "";
    if (replaced) return tail.includes("\n") ? tail : "";
    replaced = true;
    return IDENTITY_LINE[lang] + (tail || " ");
  });
  return out.join("").replace(AS_A_MODEL, (_m, pre: string) => pre);
}

/**
 * Фильтр для потока: держит хвост до конца предложения, остальное отдаёт сразу.
 * feed(кусок) → что можно показать; flush() — остаток в конце.
 */
export function identityFilter(lang: IdLang = "ru") {
  let buf = "";
  let said = false;
  const clean = (raw: string) => {
    const t = lang === "ru" ? fixLanguageSlips(raw) : raw;
    const s = scrubIdentity(t, lang);
    if (s === t) return t;
    // Фразу «Я — Юни…» — не больше одного раза за ответ.
    if (said) return s.split(IDENTITY_LINE[lang]).join("").replace(/^\s+/, "");
    if (s.includes(IDENTITY_LINE[lang])) said = true;
    return s;
  };
  return {
    feed(chunk: string): string {
      buf += chunk;
      // Последняя граница предложения: знак конца + пробел, или перевод строки.
      let cut = -1;
      const re = /[.!?]+\s|\n/g;
      for (let m = re.exec(buf); m; m = re.exec(buf)) cut = m.index + m[0].length;
      // Длинный кусок без границ (список, код) не держим бесконечно.
      if (cut < 0 && buf.length > 400) cut = buf.length;
      if (cut < 0) return "";
      const ready = buf.slice(0, cut);
      buf = buf.slice(cut);
      return clean(ready);
    },
    flush(): string {
      const rest = buf;
      buf = "";
      return rest ? clean(rest) : "";
    },
  };
}

// Частая ошибка бесплатных моделей в русском: язык обучения назван через народ — «учёба на немцах»
// вместо «на немецком». В нашей теме такая фраза почти всегда значит язык, поэтому чиним по словарю.
const LANG_BY_PEOPLE: [string, string][] = [
  ["немцах", "немецком"], ["англичанах", "английском"], ["французах", "французском"], ["итальянцах", "итальянском"],
  ["испанцах", "испанском"], ["корейцах", "корейском"], ["японцах", "японском"], ["китайцах", "китайском"],
  ["турках", "турецком"], ["венграх", "венгерском"], ["чехах", "чешском"], ["поляках", "польском"],
  ["финнах", "финском"], ["шведах", "шведском"], ["голландцах", "нидерландском"], ["казахах", "казахском"],
];
const SLIP = new RegExp(`(^|[^\\p{L}])([Нн]а) (${LANG_BY_PEOPLE.map(([a]) => a).join("|")})(?![\\p{L}])`, "gu");

/** «на немцах» → «на немецком» (и другие языки обучения). Остальной текст не трогаем. */
export function fixLanguageSlips(text: string): string {
  return text.replace(SLIP, (_m, pre: string, na: string, people: string) => `${pre}${na} ${LANG_BY_PEOPLE.find(([a]) => a === people)![1]}`);
}
