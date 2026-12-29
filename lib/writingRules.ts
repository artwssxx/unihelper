// IELTS Writing: что видно по тексту без ИИ. Подсчёт слов (как у сервера), итог двух заданий для истории
// и разбор по правилам — объём, абзацы, обзор (Task 1), позиция и вывод (Task 2), связки, длина предложений,
// повторы, сокращения. Это проверка формы, а не band: оценку по 4 критериям даёт только ИИ (Pro или UniCoins).
// Официальные правила (факты ielts-writing-* в data/knowledge/tests.json) код применяет сам — и к разбору по
// правилам, и как потолки поверх оценки ИИ (capWritingEval): 20 слов и меньше — Band 1 по всем критериям;
// переписанное из задания не засчитывается (ни в слова, ни в оценку); Task 1 без обзора — Task Achievement не
// выше 6; недобор слов — не штраф, а «мало свидетельств для высокого балла»; итог — Task 2 весит вдвое больше.
// Чистые функции, с тестами; общие для сайта и приложения.

export type WritingTaskNo = 1 | 2;

/** Слова — как у сервера (/api/mocks/writing): всё, что разделено пробелами. */
export const countWords = (s: string) => (s.trim().match(/\S+/g) ?? []).length;

/** Абзацы: блоки, разделённые пустой строкой; если пустых строк нет — переносы строк. */
export function paragraphs(text: string): string[] {
  const t = text.replace(/\r/g, "").trim();
  if (!t) return [];
  const byBlank = t.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
  if (byBlank.length > 1) return byBlank;
  return t.split(/\n+/).map((p) => p.trim()).filter(Boolean);
}

/** Предложения: по . ! ? (числа вроде 3.5 и сокращения e.g. не режут предложение). */
export function sentences(text: string): string[] {
  const t = text.replace(/\b(e\.g|i\.e|etc|vs|approx)\./gi, "$1").replace(/(\d)\.(\d)/g, "$1,$2");
  return t.split(/[.!?]+(?=\s|$)/).map((s) => s.trim()).filter((s) => countWords(s) > 0);
}

const LINKERS = [
  "however", "moreover", "furthermore", "in addition", "additionally", "therefore", "thus", "as a result", "consequently",
  "for example", "for instance", "such as", "on the other hand", "in contrast", "whereas", "while", "although", "despite",
  "in conclusion", "to conclude", "to sum up", "overall", "firstly", "secondly", "finally", "similarly", "meanwhile",
  "nevertheless", "on the contrary", "in particular", "because", "since", "due to",
];
const OVERVIEW = /\b(overall|in general|generally|on the whole|as a whole|it is (?:clear|evident|noticeable|apparent)|it can be seen|the most (?:noticeable|striking|significant)|(?:a|the) (?:clear|main|general|overall) (?:trend|pattern)|in summary|to summari[sz]e)\b/i;
const POSITION = /\b(i (?:strongly |firmly |would )?(?:believe|think|feel|agree|disagree|argue|would argue)|in my (?:opinion|view)|my (?:view|opinion) is|from my (?:perspective|point of view)|personally)\b/i;
const CONCLUSION = /\b(in conclusion|to conclude|to sum up|in summary|overall|all in all|to summarise|to summarize)\b/i;
const CONTRACTION = /\b(?:[a-z]+n't|it's|that's|there's|i'm|i've|i'd|i'll|we're|they're|you're|he's|she's|what's|let's|can't|won't)\b/gi;
const STOP = new Set(
  "about above after again against because before being below between both could does doing during each from further having here itself just more most other ought over same should some such than that their theirs them themselves then there these they this those through under until very were what when where which while whom with would your yours people also many much into only".split(" "),
);

export interface WritingStats {
  words: number;
  paragraphs: number;
  sentences: number;
  /** Средняя длина предложения в словах. */
  avgSentence: number;
  /** Предложения длиннее 35 слов. */
  longSentences: number;
  /** Разные связки, найденные в тексте. */
  linkers: string[];
  /** Слова (от 5 букв, не служебные), повторённые чаще 4 раз. */
  repeated: { word: string; n: number }[];
  /** Сокращения (don't, it's) — в академическом письме их избегают. */
  contractions: number;
  /** Числа в тексте (для Task 1 — данные из диаграммы). */
  numbers: number;
}

export function writingStats(text: string): WritingStats {
  const words = countWords(text);
  const sents = sentences(text);
  const lower = ` ${text.toLowerCase().replace(/[’‘`]/g, "'")} `;
  const linkers = LINKERS.filter((l) => new RegExp(`\\b${l.replace(/ /g, "\\s+")}\\b`).test(lower));
  const freq = new Map<string, number>();
  for (const w of lower.match(/[a-z]{5,}/g) ?? []) if (!STOP.has(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
  const repeated = [...freq.entries()].filter(([, n]) => n > 4).map(([word, n]) => ({ word, n })).sort((a, b) => b.n - a.n).slice(0, 5);
  return {
    words,
    paragraphs: paragraphs(text).length,
    sentences: sents.length,
    avgSentence: sents.length ? Math.round((sents.reduce((s, x) => s + countWords(x), 0) / sents.length) * 10) / 10 : 0,
    longSentences: sents.filter((s) => countWords(s) > 35).length,
    linkers,
    repeated,
    contractions: (lower.match(CONTRACTION) ?? []).length,
    numbers: (text.match(/\d+(?:[.,]\d+)?/g) ?? []).length,
  };
}

/** 20 слов и меньше — Band 1 по всем критериям (ielts-writing-band1-20words). */
export const BAND1_MAX_WORDS = 20;
/** Сколько слов подряд из задания считается переписанным заданием. Короче — обычные слова темы. */
const COPY_RUN = 8;

/**
 * Текст без фрагментов, переписанных из задания (8+ слов подряд, как в задании): по правилам IELTS такой текст
 * не засчитывается — ни в число слов, ни в оценку. copied — сколько слов убрано.
 */
export function stripCopied(prompt: string, text: string): { text: string; copied: number } {
  if (!prompt.trim() || !text.trim()) return { text, copied: 0 };
  const tok = (s: string) => [...s.matchAll(/[A-Za-z0-9]+(?:'[A-Za-z]+)?/g)];
  const p = tok(prompt).map((m) => m[0].toLowerCase());
  const grams = new Set<string>();
  for (let i = 0; i + COPY_RUN <= p.length; i++) grams.add(p.slice(i, i + COPY_RUN).join(" "));
  const t = tok(text);
  const low = t.map((m) => m[0].toLowerCase());
  const cut = new Array<boolean>(t.length).fill(false);
  for (let i = 0; i + COPY_RUN <= t.length; i++) {
    if (grams.has(low.slice(i, i + COPY_RUN).join(" "))) for (let j = i; j < i + COPY_RUN; j++) cut[j] = true;
  }
  if (!cut.some(Boolean)) return { text, copied: 0 };
  // Вырезаем отрезки от первого до последнего скопированного слова подряд (со знаками между ними).
  let out = "", pos = 0;
  for (let i = 0; i < t.length; i++) {
    if (!cut[i] || (i > 0 && cut[i - 1])) continue;
    let j = i;
    while (j + 1 < t.length && cut[j + 1]) j++;
    out += text.slice(pos, t[i].index);
    pos = t[j].index! + t[j][0].length;
  }
  out += text.slice(pos);
  const cleaned = out
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .replace(/(^|[\n.!?]\s*)[,.;:]+\s*/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]+|[ \t]+$/gm, "")
    .trim();
  return { text: cleaned, copied: Math.max(0, countWords(text) - countWords(cleaned)) };
}

/** Строки-пункты списка: «- …», «• …», «1) …» (ielts-writing-penalties: заметки и списки снижают балл). */
export const bulletLines = (text: string) => text.split(/\n/).filter((l) => /^\s*(?:[-*•·–—]|\d{1,2}[.)])\s+\S/.test(l)).length;

/** Обзор (overview) в Task 1 по словам-маркерам: overall, in general, the main trend… */
export const hasOverview = (text: string) => OVERVIEW.test(text);

const INSTRUCTION_WORDS = new Set(
  "below shows chart graph table diagram summarise summarize information selecting reporting features comparisons relevant write least words discuss views opinion reasons answer include examples knowledge experience extent agree disagree outweigh advantages disadvantages positive negative development causes problem measures think believe others people".split(" "),
);

/** Ключевые слова темы из задания (без слов инструкции): по ним видно, по теме ли текст. */
export function topicWords(prompt: string): string[] {
  const out = new Set<string>();
  for (const w of prompt.toLowerCase().match(/[a-z]{5,}/g) ?? []) if (!STOP.has(w) && !INSTRUCTION_WORDS.has(w)) out.add(w);
  return [...out];
}

/** Факты о тексте, которые нужны правилам: слова без переписанного задания, обзор, списки, вступление и вывод. */
export interface WritingFacts {
  task: WritingTaskNo;
  /** Свои слова — без переписанного из задания. */
  words: number;
  copied: number;
  minWords: number;
  /** Текст, который оценивается (без переписанного задания). */
  text: string;
  band1: boolean;
  underlength: boolean;
  overview: boolean;
  bullets: number;
  /** Task 2: есть ли вступление и вывод отдельными абзацами. */
  introConclusion: boolean;
  /** Похоже, что текст не по теме задания (нет ни одного ключевого слова темы). */
  offTopic: boolean;
}

export function writingFacts(task: WritingTaskNo, prompt: string, text: string, minWords = task === 1 ? 150 : 250): WritingFacts {
  const own = stripCopied(prompt, text);
  const words = countWords(own.text);
  const paras = paragraphs(own.text);
  const last = paras.length > 2 ? paras[paras.length - 1] : "";
  const keys = topicWords(prompt);
  const lower = own.text.toLowerCase();
  // Ключевое слово засчитываем и по основе (universities → universit), чтобы не путать формы слова.
  const onTopic = keys.filter((k) => lower.includes(k.slice(0, Math.max(5, k.length - 2)))).length;
  return {
    task, words, copied: own.copied, minWords, text: own.text,
    band1: text.trim().length > 0 && words <= BAND1_MAX_WORDS,
    underlength: words < minWords,
    overview: task === 1 ? hasOverview(own.text) : true,
    bullets: bulletLines(own.text),
    introConclusion: task === 2 ? paras.length >= 3 && CONCLUSION.test(last) : true,
    offTopic: keys.length >= 2 && words >= 40 && onTopic === 0,
  };
}

/** Оценка задания (как у ИИ): 4 критерия, итог диапазоном, советы; rules — какие официальные правила применил код. */
export interface CriterionBand { name: string; band: number; quotes: string[]; comment: string }
export interface TaskEval { criteria: CriterionBand[]; overallLow: number; overallHigh: number; tips: string[]; rules?: string[] }

const half = (n: number) => Math.round(Math.max(0, Math.min(9, n)) * 2) / 2;
const floorHalf = (n: number) => Math.floor(n * 2) / 2;
const ceilHalf = (n: number) => Math.ceil(n * 2) / 2;
const CRITERIA = (task: WritingTaskNo) => [task === 1 ? "Task Achievement" : "Task Response", "Coherence and Cohesion", "Lexical Resource", "Grammatical Range and Accuracy"];

/** «1 слово», «3 слова», «24 слова», «150 слов». */
export const wordsLabel = (n: number) => {
  const m10 = n % 10, m100 = n % 100;
  return `${n} ${m10 === 1 && m100 !== 11 ? "слово" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "слова" : "слов"}`;
};

export const RULE_TEXT = {
  band1: "20 слов и меньше — по официальным дескрипторам IELTS это Band 1 по всем критериям.",
  copied: (n: number) => `Переписано из задания: ${wordsLabel(n)}. По правилам IELTS это не засчитывается — ни в число слов, ни в оценку.`,
  overview: "Нет обзора (overview) — Task Achievement не выше 6: для Band 7 нужен ясный обзор главных тенденций.",
  underlength: (min: number) => `Меньше ${min} слов: прямого штрафа нет, но короткий текст даёт мало свидетельств для высокого балла.`,
  bullets: "Пункты списка вместо связного текста: по правилам IELTS за заметки и списки балл снижают.",
  introConclusion: "Нет вступления или вывода отдельным абзацем: балл может снизиться по Task Response и Coherence and Cohesion.",
  offTopic: "Текст, похоже, не по теме задания: за ответ не по теме балл снижают.",
};

/** Оценка без ИИ для текста из 20 слов и меньше: Band 1 по всем критериям. */
export function band1Eval(task: WritingTaskNo, f: Pick<WritingFacts, "copied">): TaskEval {
  return {
    criteria: CRITERIA(task).map((name) => ({ name, band: 1, quotes: [], comment: RULE_TEXT.band1 })),
    overallLow: 1, overallHigh: 1,
    tips: [task === 1 ? "Напиши не меньше 150 слов: вступление, обзор главного и 1–2 абзаца с цифрами." : "Напиши не меньше 250 слов: вступление с позицией, 2–3 абзаца с аргументами и примерами, вывод."],
    rules: [RULE_TEXT.band1, ...(f.copied ? [RULE_TEXT.copied(f.copied)] : [])],
  };
}

/**
 * Официальные правила поверх оценки ИИ: код ставит потолок, ИИ только объясняет. 20 слов и меньше — Band 1;
 * Task 1 без обзора — Task Achievement не выше 6 (обзор есть, если его видит код по маркерам или ИИ дословной цитатой
 * из текста). Итог задания — среднее 4 критериев (ielts-writing-criteria): если потолок сработал, диапазон итога
 * не выше нового среднего. Остальные правила (недобор слов, списки, вступление и вывод) — пометки без потолка.
 */
export function capWritingEval(ev: TaskEval, f: WritingFacts, ai?: { overview?: boolean; overviewQuote?: string }): TaskEval {
  if (f.band1) return band1Eval(f.task, f);
  const rules: string[] = [];
  let capped = false;
  const criteria = ev.criteria.map((c) => ({ ...c, band: half(c.band) }));
  if (f.task === 1) {
    const quote = ai?.overviewQuote?.trim();
    const aiSees = Boolean(ai?.overview && quote && quote.length >= 12 && f.text.toLowerCase().replace(/\s+/g, " ").includes(quote.toLowerCase().replace(/\s+/g, " ")));
    if (!f.overview && !aiSees) {
      const i = Math.max(0, criteria.findIndex((c) => /task (achievement|response)/i.test(c.name)));
      if (criteria[i] && criteria[i].band > 6) {
        criteria[i] = { ...criteria[i], band: 6 };
        capped = true;
      }
      rules.push(RULE_TEXT.overview);
    }
  }
  if (f.copied) rules.push(RULE_TEXT.copied(f.copied));
  if (f.underlength) rules.push(RULE_TEXT.underlength(f.minWords));
  if (f.bullets >= 2) rules.push(RULE_TEXT.bullets);
  if (!f.introConclusion) rules.push(RULE_TEXT.introConclusion);
  if (f.offTopic) rules.push(RULE_TEXT.offTopic);
  let low = half(Math.min(ev.overallLow, ev.overallHigh));
  let high = half(Math.max(ev.overallLow, ev.overallHigh));
  if (capped && criteria.length) {
    const avg = criteria.reduce((a, c) => a + c.band, 0) / criteria.length;
    low = Math.min(low, floorHalf(avg));
    high = Math.min(high, Math.max(low, ceilHalf(avg)));
  }
  return { ...ev, criteria, overallLow: low, overallHigh: high, ...(rules.length ? { rules } : {}) };
}

export interface WritingCheck {
  key: "band1" | "copied" | "length" | "bullets" | "topic" | "paragraphs" | "overview" | "data" | "position" | "conclusion" | "linkers" | "sentences" | "repeats" | "style";
  ok: boolean;
  title: string;
  detail: string;
}

/**
 * Разбор по правилам — то, что видно по форме текста. Не заменяет оценку по критериям:
 * хорошая форма не гарантирует высокий band, а слабая почти всегда его снижает.
 */
export function writingChecks(task: WritingTaskNo, original: string, minWords = task === 1 ? 150 : 250, prompt = ""): WritingCheck[] {
  if (!original.trim()) return [];
  const f = writingFacts(task, prompt, original, minWords);
  const text = f.text;
  const s = writingStats(text);
  const paras = paragraphs(text);
  const out: WritingCheck[] = [];
  if (f.band1) out.push({ key: "band1", ok: false, title: `Своих слов: ${f.words}`, detail: RULE_TEXT.band1 });
  if (f.copied) out.push({ key: "copied", ok: false, title: `Переписано из задания: ${wordsLabel(f.copied)}`, detail: "По правилам IELTS это не засчитывается — ни в число слов, ни в оценку. Перескажи задание своими словами." });
  out.push(
    s.words >= minWords
      ? { key: "length", ok: true, title: `Объём: ${s.words} слов`, detail: `Минимум ${minWords} слов выполнен.` }
      : { key: "length", ok: false, title: `Объём: ${s.words} слов из ${minWords}`, detail: `${RULE_TEXT.underlength(minWords)} Без цифр и примеров сложно показать уровень.` },
  );
  if (f.bullets >= 2) out.push({ key: "bullets", ok: false, title: `Пункты списка: ${f.bullets}`, detail: `${RULE_TEXT.bullets} Пиши абзацами со связками.` });
  if (f.offTopic) out.push({ key: "topic", ok: false, title: "Не видно темы задания", detail: `${RULE_TEXT.offTopic} Ответь именно на вопрос задания.` });
  const needParas = task === 1 ? 3 : 4;
  out.push(
    s.paragraphs >= needParas
      ? { key: "paragraphs", ok: true, title: `Абзацев: ${s.paragraphs}`, detail: task === 1 ? "Есть вступление, обзор и детали." : "Есть вступление, основная часть и вывод." }
      : {
          key: "paragraphs", ok: false, title: `Абзацев: ${s.paragraphs}`,
          detail: task === 1 ? "Раздели текст: вступление (перефраз задания), обзор главного, 1–2 абзаца с цифрами." : "Раздели текст на 4–5 абзацев: вступление с позицией, 2–3 абзаца с аргументами, вывод.",
        },
  );
  if (task === 1) {
    out.push(
      OVERVIEW.test(text)
        ? { key: "overview", ok: true, title: "Есть обзор (overview)", detail: "Главные тенденции названы отдельно — это важно для Task Achievement." }
        : { key: "overview", ok: false, title: "Не видно обзора (overview)", detail: "Начни абзац с «Overall, …» и назови 2 главные тенденции без цифр. Без обзора Task Achievement не выше 6: для 7 нужен ясный обзор." },
    );
    out.push(
      s.numbers >= 4
        ? { key: "data", ok: true, title: `Цифры из диаграммы: ${s.numbers}`, detail: "Детали подкреплены данными." }
        : { key: "data", ok: false, title: "Мало цифр из диаграммы", detail: "Подкрепи сравнения точными значениями: «rose from 34% to 52%»." },
    );
  } else {
    const intro = paras[0] ?? "";
    out.push(
      POSITION.test(text)
        ? { key: "position", ok: true, title: "Позиция выражена", detail: POSITION.test(intro) ? "Мнение видно уже во вступлении." : "Скажи её уже во вступлении — так её легче проследить." }
        : { key: "position", ok: false, title: "Не видно твоей позиции", detail: "Во вступлении и выводе прямо скажи, что думаешь: «I believe that…», «In my view…»." },
    );
    const last = paras.length > 1 ? paras[paras.length - 1] : "";
    out.push(
      CONCLUSION.test(last)
        ? { key: "conclusion", ok: true, title: "Есть вывод", detail: "Последний абзац подводит итог." }
        : { key: "conclusion", ok: false, title: "Нет явного вывода", detail: "Закончи отдельным абзацем: «In conclusion, …» — повтори позицию другими словами. Без вступления и вывода балл может снизиться по Task Response и Coherence and Cohesion." },
    );
  }
  out.push(
    s.linkers.length >= 4
      ? { key: "linkers", ok: true, title: `Связки: ${s.linkers.length}`, detail: s.linkers.slice(0, 6).join(", ") }
      : { key: "linkers", ok: false, title: `Связок мало: ${s.linkers.length}`, detail: "Связывай мысли: however, for example, as a result, in contrast — это Coherence and Cohesion." },
  );
  if (s.sentences >= 3) {
    const short = s.avgSentence < 10;
    const long = s.avgSentence > 28 || s.longSentences > 1;
    out.push(
      !short && !long
        ? { key: "sentences", ok: true, title: `Предложения: в среднем ${String(s.avgSentence).replace(".", ",")} слова`, detail: "Длина предложений разная и читается легко." }
        : {
            key: "sentences", ok: false, title: `Предложения: в среднем ${String(s.avgSentence).replace(".", ",")} слова`,
            detail: short ? "Много коротких предложений — соединяй их: because, although, which." : "Есть слишком длинные предложения — раздели их, так меньше грамматических ошибок.",
          },
    );
  }
  out.push(
    s.repeated.length
      ? { key: "repeats", ok: false, title: "Повторы слов", detail: `${s.repeated.map((r) => `${r.word} ×${r.n}`).join(", ")} — ищи синонимы (Lexical Resource).` }
      : { key: "repeats", ok: true, title: "Без частых повторов", detail: "Ни одно значимое слово не повторяется больше 4 раз." },
  );
  if (s.contractions) out.push({ key: "style", ok: false, title: `Сокращения: ${s.contractions}`, detail: "В академическом письме пиши полностью: do not, it is." });
  return out;
}

export interface TaskBand { overallLow: number; overallHigh: number }

/** Вес заданий в итоге Writing: Task 2 — вдвое больше Task 1 (ielts-writing-task2-weight). */
export const TASK_WEIGHT = [1, 2] as const;

/**
 * Итог Writing с шагом 0,5: середины диапазонов заданий, Task 2 весит вдвое больше (ielts-writing-task2-weight).
 * tasks — по порядку [Task 1, Task 2]; есть только одно задание — его середина. Нет оценок — null.
 */
export function writingBand(tasks: (TaskBand | null | undefined)[]): number | null {
  let sum = 0, w = 0;
  tasks.slice(0, 2).forEach((t, i) => {
    if (!t) return;
    sum += ((t.overallLow + t.overallHigh) / 2) * TASK_WEIGHT[i];
    w += TASK_WEIGHT[i];
  });
  if (!w) return null;
  return Math.round((sum / w) * 2) / 2;
}

/** Поля строки истории (store.mocks): полный Writing — band (Task 2 ×2), одно задание — часть и уровень. tasks — [Task 1, Task 2]. */
export function writingHistoryFields(tasks: (TaskBand | null | undefined)[], part: string | null): { band?: number; part?: string; level?: number } {
  const band = writingBand(tasks);
  if (part) return { part, ...(band != null ? { level: band } : {}) };
  return band != null ? { band } : {};
}
