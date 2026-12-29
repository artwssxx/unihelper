import type { AnswerRules, Question } from "./types";

// Проверка вписанного ответа IELTS Reading по правилам ielts.org и Cambridge (факты ielts-word-limit,
// ielts-spelling, ielts-one-answer-only, ielts-reading-answer-order):
// - ответ длиннее лимита из инструкции группы («NO MORE THAN TWO WORDS», «ONE WORD ONLY», «… AND/OR A NUMBER») — неверный;
//   слово через дефис (check-in) — одно слово; артикль — тоже слово;
// - британское и американское написание верного ответа — оба верны (только варианты ВЕРНОГО слова из списков ниже:
//   colour/color, organise/organize, analyse/analyze, centre/center, travelled/traveled…; любая другая опечатка — неверно);
// - два ответа там, где нужен один (через «/», «or», «,», «;»), — неверный, даже если один из них верный;
// - в Short-answer questions число можно написать цифрами или словами.
// Чистые функции без зависимостей — общие для сервера, сайта и приложения.

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/** Правила ответа из инструкции группы; null — в инструкции нет лимита (выбор варианта, TRUE/FALSE…). */
export function parseRules(group: string | undefined | null): AnswerRules | null {
  if (!group) return null;
  const g = group.replace(/\s+/g, " ").toUpperCase();
  const short = /ANSWER THE QUESTIONS?\b/.test(g) || /SHORT[- ]ANSWER/.test(g);
  const n = (w: string) => NUM_WORDS[w.toLowerCase()] ?? (Number(w) || null);
  // «NO MORE THAN TWO WORDS AND/OR A NUMBER», «ONE WORD ONLY», «TWO WORDS AND/OR A NUMBER». «List of words» — не лимит.
  const m = g.match(/\b(ONE|TWO|THREE|FOUR|FIVE|\d) WORDS?\b( AND\/OR A NUMBER)?/);
  if (m && n(m[1])) return { maxWords: n(m[1])!, number: Boolean(m[2]), ...(short ? { numbersAsWords: true } : {}) };
  if (/\b(?:A|ONE) NUMBER ONLY\b|\bWRITE A NUMBER\b/.test(g)) return { maxWords: 0, number: true, ...(short ? { numbersAsWords: true } : {}) };
  return short ? { numbersAsWords: true } : null;
}

/**
 * Инструкция группы стоит только у первого вопроса блока — правила переносим на все вопросы блока (до следующей
 * инструкции того же текста). Вопросы должны идти в порядке теста. Явно заданные правила не трогаем.
 */
export function withAnswerRules<Q extends Pick<Question, "answerType" | "group" | "passageId" | "rules">>(qs: Q[]): Q[] {
  const current = new Map<string, string>();
  return qs.map((q) => {
    const key = q.passageId ?? "";
    if (q.group) current.set(key, q.group);
    if (q.answerType !== "text" || q.rules) return q;
    const rules = parseRules(current.get(key));
    return rules ? { ...q, rules } : q;
  });
}

/** Ввод ученика: пробелы, кавычки, тире, точка в конце. */
const clean = (s: string) =>
  s.trim().replace(/[’‘`´]/g, "'").replace(/[‐‑–—−]/g, "-").replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();

/** Число цифрами: «1200», «1,200», «3.5»; null — не число. */
function digitsValue(s: string): number | null {
  if (!/^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s.replace(/,/g, ""));
}

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** Число словами: «twelve», «twenty-one», «one hundred and fifty», «two thousand»; null — не число. */
export function wordsValue(s: string): number | null {
  const toks = s.toLowerCase().replace(/-/g, " ").split(/\s+/).filter((t) => t && t !== "and");
  if (!toks.length) return null;
  let total = 0, cur = 0, any = false;
  for (const t of toks) {
    if (t in UNITS) cur += UNITS[t];
    else if (t in TENS) cur += TENS[t];
    else if (t === "a" && !any) cur += 1;
    else if (t === "hundred") cur = (cur || 1) * 100;
    else if (t === "thousand" || t === "million") {
      total += (cur || 1) * (t === "thousand" ? 1000 : 1_000_000);
      cur = 0;
    } else return null;
    any = true;
  }
  return total + cur;
}

const isNumberToken = (t: string) => digitsValue(t.replace(/%$/, "")) != null;

/** Помещается ли ответ в лимит: слова через пробел, через дефис — одно слово; при «AND/OR A NUMBER» — плюс одно число. */
export function fitsLimit(answer: string, rules: AnswerRules | undefined | null): boolean {
  if (!rules || rules.maxWords == null) return true;
  // Short-answer: число словами («one hundred and fifty») — это одно число, а не четыре слова.
  if (rules.numbersAsWords && wordsValue(clean(answer)) != null) return Boolean(rules.number) || rules.maxWords >= 1;
  const toks = clean(answer).split(" ").filter(Boolean);
  if (!rules.number) return toks.length <= rules.maxWords;
  const nums = toks.filter(isNumberToken).length;
  return nums <= 1 && toks.length - nums <= rules.maxWords;
}

/** Похоже на несколько ответов вместо одного: «boats/ships», «boats or ships», «boats, ships». */
export function looksMultiple(answer: string): boolean {
  const s = clean(answer).replace(/(\d),(?=\d{3}\b)/g, "$1");
  return /[/;,]|\bor\b|\band\/or\b/i.test(s);
}

// ───── Британское и американское написание ─────

const PAIRS: [string, string][] = [
  ["grey", "gray"], ["programme", "program"], ["programmes", "programs"], ["jewellery", "jewelry"], ["ageing", "aging"],
  ["judgement", "judgment"], ["judgements", "judgments"], ["acknowledgement", "acknowledgment"], ["aluminium", "aluminum"],
  ["plough", "plow"], ["ploughs", "plows"], ["ploughed", "plowed"], ["mould", "mold"], ["moulds", "molds"], ["mouldy", "moldy"],
  ["sceptical", "skeptical"], ["sceptic", "skeptic"], ["sceptics", "skeptics"], ["pyjamas", "pajamas"], ["moustache", "mustache"],
  ["cosy", "cozy"], ["doughnut", "donut"], ["doughnuts", "donuts"], ["enrol", "enroll"], ["enrols", "enrolls"], ["enrolment", "enrollment"],
  ["fulfil", "fulfill"], ["fulfils", "fulfills"], ["fulfilment", "fulfillment"], ["skilful", "skillful"], ["wilful", "willful"],
  ["instalment", "installment"], ["instalments", "installments"], ["distil", "distill"], ["catalogue", "catalog"], ["catalogues", "catalogs"],
  ["dialogue", "dialog"], ["analogue", "analog"], ["defence", "defense"], ["defences", "defenses"], ["offence", "offense"],
  ["offences", "offenses"], ["pretence", "pretense"], ["paediatric", "pediatric"], ["encyclopaedia", "encyclopedia"],
  ["anaemia", "anemia"], ["haemoglobin", "hemoglobin"], ["oesophagus", "esophagus"], ["foetus", "fetus"], ["manoeuvre", "maneuver"],
  ["manoeuvres", "maneuvers"], ["archaeology", "archeology"], ["archaeologist", "archeologist"], ["archaeologists", "archeologists"],
  ["archaeological", "archeological"], ["palaeontology", "paleontology"], ["orthopaedic", "orthopedic"], ["oestrogen", "estrogen"],
  ["anaesthetic", "anesthetic"],
];
// Только в одну сторону: британский вариант → американский (обратное — другое слово или ошибка в британском).
const ONE_WAY: [string, string][] = [["licence", "license"], ["licences", "licenses"], ["practise", "practice"], ["practised", "practiced"], ["practising", "practicing"]];

const OUR_ROOTS = [
  "colour", "favour", "flavour", "honour", "humour", "labour", "neighbour", "rumour", "vapour", "harbour", "behaviour", "odour",
  "armour", "endeavour", "savour", "tumour", "valour", "vigour", "rigour", "clamour", "splendour", "parlour", "candour", "fervour",
  "ardour", "demeanour", "saviour",
];
const OUR_SUFFIX = new Set(["", "s", "ed", "ing", "ings", "ful", "fully", "less", "ite", "ites", "able", "ably", "er", "ers", "hood", "hoods", "ly", "al", "ally", "ism", "ist", "ists", "y"]);

const ISE_ROOTS = [
  "organ", "real", "recogn", "special", "apolog", "critic", "emphas", "summar", "priorit", "minim", "maxim", "util", "civil",
  "modern", "standard", "central", "global", "industrial", "urban", "visual", "final", "capital", "categor", "character", "harmon",
  "memor", "mobil", "neutral", "optim", "author", "legal", "normal", "social", "symbol", "sympath", "theor", "stabil", "steril",
  "fertil", "immun", "crystall", "colon", "commercial", "custom", "democrat", "energ", "equal", "fossil", "hospital", "hypothes",
  "ideal", "individual", "internal", "jeopard", "liberal", "local", "magnet", "material", "mechan", "metabol", "natural", "national",
  "oxid", "patron", "personal", "polar", "popular", "privat", "public", "rational", "regular", "scrutin", "sensit", "subsid",
  "terror", "trivial", "vandal", "vocal", "western", "sanit", "satir", "galvan", "digit", "computer", "motor", "agon", "antagon",
  "fantas", "monopol", "familiar", "general", "spiritual", "decentral", "homogen", "immobil", "marginal", "plagiar", "pulver",
  "radical", "revolution", "romantic", "synchron", "vapor", "vapour", "visual", "commercial", "hospital", "tranquil", "evangel",
];
const ISE_SUFFIX = new Set(["e", "es", "ed", "ing", "ation", "ations", "er", "ers", "able"]);
const YSE_ROOTS = ["analy", "paraly", "cataly", "hydroly", "electroly", "dialy", "breathaly"];
const YSE_SUFFIX = new Set(["e", "ed", "ing", "er", "ers"]);
// -tre/-ter: «centre» = «cent» + «re».
const TRE_ROOTS = ["cent", "met", "theat", "fib", "lit", "lust", "somb", "spect", "sab", "calib", "kilomet", "centimet", "millimet", "meag", "scept"];
// Британское удвоение l: travelled / traveled.
const LL_ROOTS = [
  "travel", "cancel", "label", "model", "fuel", "signal", "level", "marvel", "jewel", "counsel", "quarrel", "total", "dial",
  "channel", "tunnel", "panel", "pedal", "shovel", "snorkel", "duel", "equal", "funnel", "libel", "rival", "spiral", "stencil",
  "swivel", "towel", "grovel", "label", "model",
];
const LL_SUFFIX = new Set(["ed", "ing", "ings", "er", "ers", "or", "ors", "ous"]);

/** Британский и американский варианты одного слова (само слово — первым). */
export function wordVariants(word: string): string[] {
  const w = word.toLowerCase();
  const out = new Set([w]);
  for (const [uk, us] of PAIRS) {
    if (w === uk) out.add(us);
    if (w === us) out.add(uk);
  }
  for (const [uk, us] of ONE_WAY) if (w === uk) out.add(us);
  for (const uk of OUR_ROOTS) {
    const us = uk.replace(/our$/, "or");
    if (w.startsWith(uk) && OUR_SUFFIX.has(w.slice(uk.length))) out.add(us + w.slice(uk.length));
    if (w.startsWith(us) && OUR_SUFFIX.has(w.slice(us.length))) out.add(uk + w.slice(us.length));
  }
  for (const r of ISE_ROOTS) {
    for (const [a, b] of [["is", "iz"], ["iz", "is"]]) {
      if (w.startsWith(r + a) && ISE_SUFFIX.has(w.slice(r.length + 2))) out.add(r + b + w.slice(r.length + 2));
    }
  }
  // -isation ↔ -ization — для любого слова, кроме improvisation (там только -isation).
  const isa = w.match(/^(.+)(is|iz)(ations?)$/);
  if (isa && isa[1].length >= 3 && !/^improv$/.test(isa[1])) out.add(isa[1] + (isa[2] === "is" ? "iz" : "is") + isa[3]);
  for (const r of YSE_ROOTS) {
    for (const [a, b] of [["s", "z"], ["z", "s"]]) {
      if (w.startsWith(r + a) && YSE_SUFFIX.has(w.slice(r.length + 1))) out.add(r + b + w.slice(r.length + 1));
    }
  }
  for (const r of TRE_ROOTS) {
    const uk: Record<string, string> = { re: "er", res: "ers", red: "ered", ring: "ering" };
    if (w.startsWith(r)) {
      const tail = w.slice(r.length);
      if (tail in uk) out.add(r + uk[tail]);
      const back = Object.entries(uk).find(([, v]) => v === tail);
      if (back) out.add(r + back[0]);
    }
  }
  for (const r of LL_ROOTS) {
    if (w.startsWith(r + "l") && LL_SUFFIX.has(w.slice(r.length + 1))) out.add(r + w.slice(r.length + 1));
    else if (w.startsWith(r) && LL_SUFFIX.has(w.slice(r.length))) out.add(r + "l" + w.slice(r.length));
  }
  return [...out];
}

/** Варианты написания фразы: каждое слово — британское или американское (не больше 32 сочетаний). */
export function spellingVariants(phrase: string): string[] {
  let acc = [""];
  for (const tok of phrase.toLowerCase().split(/\s+/).filter(Boolean)) {
    // Слово через дефис: варианты каждой части (centre-based → center-based).
    const alts = tok.split("-").reduce<string[]>((ps, part) => ps.flatMap((p) => wordVariants(part).map((v) => (p ? `${p}-${v}` : v))), [""]);
    acc = acc.flatMap((a) => alts.map((v) => (a ? `${a} ${v}` : v))).slice(0, 32);
  }
  return acc;
}

/** Сравнение без регистра, лишних пробелов, артикля в начале и разделителей тысяч. */
export const normAnswer = (s: string) =>
  clean(s).toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/^(the|a|an) /, "");

export type TextVerdict = { ok: true } | { ok: false; reason: "empty" | "limit" | "multiple" | "wrong" };

/** Проверка вписанного ответа IELTS (answerType "text") по правилам выше. */
export function checkText(q: Pick<Question, "answer" | "accept" | "rules">, given: string | null | undefined): TextVerdict {
  const raw = clean(given ?? "");
  if (!raw) return { ok: false, reason: "empty" };
  if (!fitsLimit(raw, q.rules)) return { ok: false, reason: looksMultiple(raw) ? "multiple" : "limit" };
  const accepted = [q.answer, ...(q.accept ?? [])].filter((a) => a && fitsLimit(a, q.rules));
  const g = normAnswer(raw);
  if (accepted.some((a) => spellingVariants(normAnswer(a)).includes(g))) return { ok: true };
  // Short-answer: число цифрами или словами (12 = twelve).
  if (q.rules?.numbersAsWords) {
    const v = digitsValue(g) ?? wordsValue(g);
    if (v != null && accepted.some((a) => (digitsValue(normAnswer(a)) ?? wordsValue(normAnswer(a))) === v)) return { ok: true };
  }
  return { ok: false, reason: looksMultiple(raw) ? "multiple" : "wrong" };
}

/** Почему не засчитан ответ, который мог бы быть верным: для разбора ошибок. null — просто неверный ответ. */
export function textNote(q: Pick<Question, "answer" | "accept" | "rules" | "group">, given: string | null | undefined): string | null {
  const v = checkText(q, given);
  if (v.ok) return null;
  if (v.reason === "limit") {
    const lim = q.rules?.maxWords;
    const what = lim === 1 ? "одно слово" : lim ? `не больше ${["", "", "двух", "трёх", "четырёх", "пяти"][lim] ?? lim} слов` : "только число";
    return `Ответ длиннее лимита: по инструкции — ${what}${q.rules?.number && lim ? " и/или число" : ""}. На экзамене такой ответ не засчитывают, даже если нужное слово в нём есть. Слово через дефис считается одним словом.`;
  }
  if (v.reason === "multiple") return "Здесь нужен один ответ, а написано несколько. На экзамене это ноль баллов, даже если один из вариантов верный.";
  return null;
}
