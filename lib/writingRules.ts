// IELTS Writing: что видно по тексту без ИИ. Подсчёт слов (как у сервера), итог двух заданий для истории
// и разбор по правилам — объём, абзацы, обзор (Task 1), позиция и вывод (Task 2), связки, длина предложений,
// повторы, сокращения. Это проверка формы, а не band: оценку по 4 критериям даёт только ИИ (Pro или UniCoins).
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
const OVERVIEW = /\b(overall|in general|generally|it is (?:clear|evident|noticeable|apparent)|the most (?:noticeable|striking|significant)|a clear trend|in summary)\b/i;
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

export interface WritingCheck {
  key: "length" | "paragraphs" | "overview" | "data" | "position" | "conclusion" | "linkers" | "sentences" | "repeats" | "style";
  ok: boolean;
  title: string;
  detail: string;
}

/**
 * Разбор по правилам — то, что видно по форме текста. Не заменяет оценку по критериям:
 * хорошая форма не гарантирует высокий band, а слабая почти всегда его снижает.
 */
export function writingChecks(task: WritingTaskNo, text: string, minWords = task === 1 ? 150 : 250): WritingCheck[] {
  if (!text.trim()) return [];
  const s = writingStats(text);
  const paras = paragraphs(text);
  const crit = task === 1 ? "Task Achievement" : "Task Response";
  const out: WritingCheck[] = [];
  out.push(
    s.words >= minWords
      ? { key: "length", ok: true, title: `Объём: ${s.words} слов`, detail: `Минимум ${minWords} слов выполнен.` }
      : { key: "length", ok: false, title: `Объём: ${s.words} слов из ${minWords}`, detail: `Короче минимума — на экзамене это снижает ${crit}.` },
  );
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
        : { key: "overview", ok: false, title: "Не видно обзора (overview)", detail: "Начни абзац с «Overall, …» и назови 2 главные тенденции без цифр. Без обзора Task Achievement обычно не выше 5." },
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
        : { key: "conclusion", ok: false, title: "Нет явного вывода", detail: "Закончи отдельным абзацем: «In conclusion, …» — повтори позицию другими словами." },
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

/** Итог Writing — как у сайта: среднее середин диапазонов заданий с шагом 0,5. Нет оценок — null. */
export function writingBand(tasks: (TaskBand | null | undefined)[]): number | null {
  const mids = tasks.filter((t): t is TaskBand => Boolean(t)).map((t) => (t.overallLow + t.overallHigh) / 2);
  if (!mids.length) return null;
  return Math.round((mids.reduce((a, b) => a + b, 0) / mids.length) * 2) / 2;
}

/** Поля строки истории (store.mocks) — как у сайта: полный Writing — band, одно задание — часть и уровень. */
export function writingHistoryFields(tasks: (TaskBand | null | undefined)[], part: string | null): { band?: number; part?: string; level?: number } {
  const band = writingBand(tasks);
  if (part) return { part, ...(band != null ? { level: band } : {}) };
  return band != null ? { band } : {};
}
