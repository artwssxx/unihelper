// Эссе: модель данных, разбор текста и правила, по которым код (а не ИИ) ставит итог.
// Логика перенесена из IHT Admission (interhousedev/ihsp-backend: essay_review_core.py, essay_text.py,
// essay_flow.py; ihsp-web: essays/diff.ts, editor/paragraphs.ts) с разрешения автора.
// ИИ даёт оценки по критериям, цитаты и комментарии; код проверяет, что цитаты дословно есть в тексте,
// и сам считает балл, уровень, «шаблонность», превышение лимита и соответствие целям программы.

// ───────────── Типы ─────────────

export const CHECK_DIMS = ["hook", "theme", "detail", "authenticity", "reflection", "writing"] as const;
export type CheckDim = (typeof CHECK_DIMS)[number];
export const READ_DIMS = ["responsiveness", "hook", "detail", "voice", "reflection", "writing"] as const;
export type ReadDim = (typeof READ_DIMS)[number];
export const PRACTICE_DIMS = ["imagery", "voice", "structure", "originality"] as const;
export type PracticeDim = (typeof PRACTICE_DIMS)[number];

export type Band = "exceptional" | "strong" | "solid" | "developing" | "weak";
export type PromptFit = "yes" | "partial" | "no" | "unknown";
export type ParagraphRole = "hook" | "context" | "turn" | "evidence" | "insight" | "close";
export type Strength = "strong" | "ok" | "weak";
export type MomentKind = "surprising" | "fresh" | "earned";
export type Alignment = "strong" | "partial" | "missing";

export interface CheckDimension { dim: CheckDim; score: number; quote: string | null; comment: string }
export interface EssayCheck {
  score: number; // 0–100, считает код
  band: Band;
  dimensions: CheckDimension[];
  promptFit: PromptFit;
  promptFitReason: string;
  strongest: CheckDim;
  firstFix: string;
  flaggedParagraph: number | null; // с 0
  flaggedText: string | null;
  flaggedReason: string;
  summary: string;
  wordCount: number;
  wordLimit: number | null;
  overLimit: boolean;
  generic: boolean;
  source: "ai" | "rules";
  at: string;
  textHash: string;
}

export interface DeepRead {
  paragraphs: { paragraph: number; role: ParagraphRole; reveals: string; strength: Strength }[];
  uniqueness: number | null; // 0–100; null — без ИИ не оцениваем
  uniquenessNote: string;
  tropes: string[];
  moments: { paragraph: number; quote: string; kind: MomentKind }[];
  fix: { paragraph: number; dimension: ReadDim; problem: string; try: string } | null;
  source: "ai" | "rules";
  at: string;
  textHash: string;
}

export interface Goal { key: string; goal: string }
export interface GoalResult extends Goal { alignment: Alignment; evidence: string | null; suggestion: string }
export interface UniEssayReview {
  programId: string;
  name: string;
  family: GoalFamily;
  alignment: number; // 0–100, считает код по целям
  goals: GoalResult[];
  fitSummary: string;
  supplementTips: string[];
  risks: string[];
  reaction: { summary: string; positive: string[]; concerns: string[] } | null;
  source: "ai" | "rules";
  at: string;
  textHash: string;
}

export interface EssaySnap { v: number; at: string; text: string; score?: number }
export interface EssayDoc {
  id: string;
  title: string;
  prompt: string;
  wordLimit: number | null;
  text: string;
  updatedAt: string;
  versions: EssaySnap[];
  check?: EssayCheck;
  read?: DeepRead;
  uni?: Record<string, UniEssayReview>;
}

export interface PracticeEval {
  summary: string;
  scores: { key: PracticeDim; score: number; comment: string }[];
  praise: string[];
  tryNext: string[];
  ideaSeeds: string[];
  source: "ai" | "rules";
}
export interface PracticeEntry { day: string; theme: string; text: string; updatedAt: string; eval?: PracticeEval; textHash?: string }
export interface PracticeState { entries: PracticeEntry[]; ideas?: string[] }

// ───────────── Подписи ─────────────

export const CHECK_DIM_RU: Record<CheckDim, { name: string; what: string }> = {
  hook: { name: "Начало", what: "первые строки цепляют, без клише и определений из словаря" },
  theme: { name: "Главная мысль", what: "одна ясная идея проходит через весь текст и отвечает на тему" },
  detail: { name: "Конкретика", what: "моменты, люди, места и цифры вместо общих слов" },
  authenticity: { name: "Свой голос", what: "звучит как подросток, а не словарь или ИИ" },
  reflection: { name: "Вывод", what: "рост и понимание: что это изменило в тебе" },
  writing: { name: "Язык", what: "ясность, связность, грамотность и лимит слов" },
};
export const READ_DIM_RU: Record<ReadDim, string> = {
  responsiveness: "ответ на тему", hook: "начало", detail: "конкретика", voice: "свой голос", reflection: "вывод", writing: "язык",
};
export const PRACTICE_DIM_RU: Record<PracticeDim, { name: string; what: string }> = {
  imagery: { name: "Образность", what: "детали, которые можно увидеть, услышать, потрогать" },
  voice: { name: "Голос", what: "звучит как живой человек, а не шаблон" },
  structure: { name: "Форма", what: "вход, поворот и место, где текст приземляется" },
  originality: { name: "Свежесть", what: "угол, сравнение или память, до которых мало кто дойдёт" },
};
export const BAND_RU: Record<Band, string> = { exceptional: "Исключительно", strong: "Сильно", solid: "Хорошая основа", developing: "Развивается", weak: "Слабо" };
export const FIT_RU: Record<PromptFit, string> = { yes: "Отвечает на тему", partial: "Отвечает частично", no: "Не отвечает на тему", unknown: "Тема не указана" };
export const ROLE_RU: Record<ParagraphRole, string> = { hook: "Зацепка", context: "Контекст", turn: "Поворот", evidence: "Пример", insight: "Вывод", close: "Финал" };
export const STRENGTH_RU: Record<Strength, string> = { strong: "сильный", ok: "нормальный", weak: "слабый" };
export const MOMENT_RU: Record<MomentKind, string> = { surprising: "неожиданно", fresh: "свежо", earned: "заслуженный вывод" };
export const ALIGN_RU: Record<Alignment, string> = { strong: "видно", partial: "частично", missing: "нет" };

// ───────────── Текст ─────────────

const NFC = (s: string) => s.normalize("NFC");
/** Слова — как у бэкенда IHT: непрерывные куски без пробелов. */
export const wordCount = (text: string) => text.match(/\S+/g)?.length ?? 0;
/** Сплющенный текст для дословного сравнения цитат. */
export const flat = (text: string) => NFC(text).split(/\s+/).filter(Boolean).join(" ");

const BREAK_MAX = 12;
/** Строка-разделитель сцены (* * *, ---, §): переход, а не абзац. */
export const isSceneBreak = (line: string) => {
  const s = line.trim();
  return s.length > 0 && s.length <= BREAK_MAX && /^[^\p{L}\p{N}]+$/u.test(s);
};

/** Абзацы: куски между пустыми строками и разделителями сцен. Позиции — для подсветки. */
export function paragraphSpans(body: string): { n: number; start: number; end: number; text: string }[] {
  const out: { n: number; start: number; end: number; text: string }[] = [];
  let start = -1;
  let end = -1;
  let pos = 0;
  const flush = () => {
    if (start >= 0) {
      const text = body.slice(start, end).trim();
      if (text) out.push({ n: out.length + 1, start, end, text });
    }
    start = -1;
  };
  for (const line of body.split("\n")) {
    const lineEnd = pos + line.length;
    if (!line.trim() || isSceneBreak(line)) flush();
    else {
      if (start < 0) start = pos;
      end = lineEnd;
    }
    pos = lineEnd + 1;
  }
  flush();
  return out;
}
export const paragraphs = (body: string) => paragraphSpans(body).map((p) => p.text);

/** Короткий отпечаток текста: если текст изменился, разбор помечается устаревшим. */
export function textHash(text: string): string {
  let h = 2166136261;
  for (const ch of flat(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}

const QUOTE_MAX = 300;
const LINE_MAX = 300;
const SUMMARY_MAX = 600;
/** Цитата, только если она дословно есть в тексте (без учёта пробелов), иначе null. */
export function verbatim(quote: unknown, body: string): string | null {
  const q = flat(String(quote ?? "")).slice(0, QUOTE_MAX).replace(/^[«"“„']+|[»"”']+$/g, "").trim();
  return q && flat(body).includes(q) ? q : null;
}
const line = (v: unknown, max = LINE_MAX) => NFC(String(v ?? "")).replace(/[*_#`]/g, "").trim().slice(0, max);
const lines = (v: unknown, limit: number) => {
  const out: string[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const s = line(x);
    if (s && !out.includes(s)) out.push(s);
  }
  return out.slice(0, limit);
};
const int = (v: unknown, lo: number, hi: number, d = lo) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

// ───────────── Проверка: балл и уровень считает код ─────────────

const BANDS: [number, Band][] = [[85, "exceptional"], [60, "strong"], [35, "solid"], [15, "developing"], [0, "weak"]];
export const bandOf = (score: number): Band => BANDS.find(([floor]) => score >= floor)?.[1] ?? "weak";
/** Сумма шести критериев 0–5 → 0–100. */
export const scoreOf = (dims: { score: number }[]) => Math.round((dims.reduce((a, d) => a + d.score, 0) * 100) / (5 * Math.max(1, dims.length)));
/** «Шаблонное» эссе: три и больше критериев на 0–1. */
export const isGeneric = (dims: { score: number }[]) => dims.filter((d) => d.score <= 1).length >= 3;

/** Ответ ИИ → проверка, за которую отвечает код: цитаты сверены, балл и уровень посчитаны. */
export function checkFrom(raw: Record<string, unknown>, body: string, limit: number | null, hasPrompt: boolean, now = new Date()): EssayCheck {
  const given = new Map<string, Record<string, unknown>>();
  for (const d of Array.isArray(raw.dimensions) ? (raw.dimensions as Record<string, unknown>[]) : []) {
    const k = String(d?.dim ?? "");
    if ((CHECK_DIMS as readonly string[]).includes(k) && !given.has(k)) given.set(k, d);
  }
  const dimensions: CheckDimension[] = CHECK_DIMS.map((dim) => {
    const d = given.get(dim);
    return d ? { dim, score: int(d.score, 0, 5), quote: verbatim(d.quote, body), comment: line(d.comment) } : { dim, score: 0, quote: null, comment: "" };
  });
  const score = scoreOf(dimensions);
  const fit = String(raw.prompt_fit ?? raw.promptFit ?? "");
  const strongest = (CHECK_DIMS as readonly string[]).includes(String(raw.strongest)) ? (raw.strongest as CheckDim) : [...dimensions].sort((a, b) => b.score - a.score)[0].dim;
  const paras = paragraphs(body);
  const idx = paras.length ? int(raw.flagged_paragraph ?? raw.flaggedParagraph, 0, paras.length - 1, 0) : null;
  const count = wordCount(body);
  return {
    score,
    band: bandOf(score),
    dimensions,
    promptFit: !hasPrompt ? "unknown" : fit === "yes" || fit === "partial" || fit === "no" ? fit : "partial",
    promptFitReason: hasPrompt ? line(raw.prompt_fit_reason ?? raw.promptFitReason) : "",
    strongest,
    firstFix: line(raw.first_fix ?? raw.firstFix),
    flaggedParagraph: idx,
    flaggedText: idx == null ? null : flat(paras[idx]).slice(0, 1200),
    flaggedReason: line(raw.flagged_reason ?? raw.flaggedReason),
    summary: line(raw.summary, SUMMARY_MAX),
    wordCount: count,
    wordLimit: limit,
    overLimit: limit != null && count > limit,
    generic: isGeneric(dimensions),
    source: "ai",
    at: now.toISOString(),
    textHash: textHash(body),
  };
}

/** Метка оси «Эссе» в силе профиля по итогу проверки. */
export const essayAssessment = (score: number): "strong" | "ok" | "weak" => (score >= 60 ? "strong" : score >= 35 ? "ok" : "weak");

// ───────────── Проверка без ИИ (запасной вариант) ─────────────

const CLICHES = [
  "с детства мечтал", "с детства мечтала", "с самого детства", "изменить мир", "моя страсть", "я всегда хотел", "я всегда хотела", "согласно словарю",
  "bolaligimdan", "dunyoni o'zgartirish", "dunyoni o‘zgartirish",
  "since i was a child", "ever since i was young", "change the world", "my passion", "i have always wanted", "dream come true",
  "in today's world", "nowadays", "make a difference", "think outside the box", "hard work pays off", "according to the dictionary", "webster",
];

/** Грубая проверка по правилам, когда ИИ недоступен: те же 6 критериев, честно помечена. */
export function ruleCheck(body: string, limit: number | null, hasPrompt: boolean, now = new Date()): EssayCheck {
  const lower = body.toLowerCase();
  const paras = paragraphs(body);
  const sentences = body.split(/(?<=[.!?…])\s+/).filter((s) => s.trim());
  const count = wordCount(body);
  const numbers = (body.match(/\d+/g) ?? []).length;
  const quotes = (body.match(/[«"“]/g) ?? []).length;
  const first = sentences[0] ?? "";
  const cl = CLICHES.filter((c) => lower.includes(c));
  const firstCliche = CLICHES.some((c) => first.toLowerCase().includes(c));
  const reflect = (lower.match(/\b(понял|поняла|осознал|осознала|научил|научилась|научился|изменил|теперь|i learned|i realized|taught me|now i|tushundim|o‘rgandim|o'rgandim)/g) ?? []).length;
  const avgLen = sentences.length ? count / sentences.length : 0;
  const clamp = (n: number) => Math.max(0, Math.min(5, Math.round(n)));
  const pick = (re: RegExp) => sentences.find((s) => re.test(s))?.slice(0, QUOTE_MAX) ?? null;
  const dims: CheckDimension[] = [
    { dim: "hook", score: clamp(firstCliche ? 1 : first.length > 20 && first.length < 180 ? 3 : 2), quote: first ? first.slice(0, QUOTE_MAX) : null, comment: firstCliche ? "Начало похоже на клише." : "Оценено по правилам: проверь, цепляет ли первая фраза." },
    { dim: "theme", score: clamp(paras.length >= 3 ? 3 : 2), quote: null, comment: "Без ИИ главную мысль не оценить — прочитай текст и назови её одной фразой." },
    { dim: "detail", score: clamp(1 + Math.min(numbers, 3) + (quotes ? 1 : 0)), quote: pick(/\d/), comment: numbers ? "Есть цифры и конкретика." : "Мало цифр, имён и мест." },
    { dim: "authenticity", score: clamp(3 - cl.length), quote: null, comment: cl.length ? `Клише: ${cl.slice(0, 3).join(", ")}.` : "Явных клише не найдено." },
    { dim: "reflection", score: clamp(1 + Math.min(reflect, 3)), quote: pick(/(понял|осознал|научил|теперь|learned|realized|taught me|tushundim)/i), comment: reflect ? "Есть выводы о себе." : "Не видно, что это изменило в тебе." },
    { dim: "writing", score: clamp(4 - (avgLen > 28 ? 2 : avgLen > 22 ? 1 : 0) - (limit != null && count > limit ? 1 : 0) - (paras.length < 2 ? 1 : 0)), quote: null, comment: avgLen > 22 ? "Длинные предложения — раздели." : "Предложения читаются." },
  ].map((d) => ({ ...d, dim: d.dim as CheckDim, quote: d.quote ? verbatim(d.quote, body) : null }));
  const score = scoreOf(dims);
  const weakest = [...dims].sort((a, b) => a.score - b.score)[0];
  return {
    score, band: bandOf(score), dimensions: dims, promptFit: hasPrompt ? "partial" : "unknown", promptFitReason: hasPrompt ? "Без ИИ ответ на тему не проверить — сверь сам." : "",
    strongest: [...dims].sort((a, b) => b.score - a.score)[0].dim, firstFix: `Начни с критерия «${CHECK_DIM_RU[weakest.dim].name}»: ${CHECK_DIM_RU[weakest.dim].what}.`,
    flaggedParagraph: null, flaggedText: null, flaggedReason: "", summary: "Это проверка по правилам: ИИ сейчас недоступен. Оценки примерные.",
    wordCount: count, wordLimit: limit, overLimit: limit != null && count > limit, generic: isGeneric(dims), source: "rules", at: now.toISOString(), textHash: textHash(body),
  };
}

// ───────────── Глубокое чтение ─────────────

const ROLES: ParagraphRole[] = ["hook", "context", "turn", "evidence", "insight", "close"];
const STRENGTHS: Strength[] = ["strong", "ok", "weak"];
const MOMENTS: MomentKind[] = ["surprising", "fresh", "earned"];

export function readFrom(raw: Record<string, unknown>, body: string, now = new Date()): DeepRead {
  const n = paragraphs(body).length;
  const seen = new Set<number>();
  const paras = (Array.isArray(raw.paragraphs) ? (raw.paragraphs as Record<string, unknown>[]) : [])
    .map((p) => ({ paragraph: int(p.paragraph, 1, Math.max(1, n)), role: (ROLES.includes(p.role as ParagraphRole) ? p.role : "evidence") as ParagraphRole, reveals: line(p.reveals), strength: (STRENGTHS.includes(p.strength as Strength) ? p.strength : "ok") as Strength }))
    .filter((p) => !seen.has(p.paragraph) && seen.add(p.paragraph))
    .sort((a, b) => a.paragraph - b.paragraph)
    .slice(0, 12);
  const moments = (Array.isArray(raw.moments) ? (raw.moments as Record<string, unknown>[]) : [])
    .map((m) => ({ paragraph: int(m.paragraph, 1, Math.max(1, n)), quote: verbatim(m.quote, body), kind: (MOMENTS.includes(m.kind as MomentKind) ? m.kind : "fresh") as MomentKind }))
    .filter((m): m is { paragraph: number; quote: string; kind: MomentKind } => Boolean(m.quote))
    .slice(0, 4);
  const dim = String(raw.fix_dimension ?? "");
  return {
    paragraphs: paras,
    uniqueness: int(raw.uniqueness, 0, 100, 50),
    uniquenessNote: line(raw.uniqueness_note, SUMMARY_MAX),
    tropes: lines(raw.tropes, 4),
    moments,
    fix: n ? { paragraph: int(raw.fix_paragraph, 1, n), dimension: ((READ_DIMS as readonly string[]).includes(dim) ? dim : "detail") as ReadDim, problem: line(raw.fix_problem), try: line(raw.fix_try) } : null,
    source: "ai",
    at: now.toISOString(),
    textHash: textHash(body),
  };
}

/** Без ИИ: роли по месту абзаца, без оценки уникальности. */
export function ruleRead(body: string, now = new Date()): DeepRead {
  const ps = paragraphs(body);
  return {
    paragraphs: ps.map((_, i) => ({ paragraph: i + 1, role: i === 0 ? "hook" : i === ps.length - 1 ? "close" : i === 1 ? "context" : "evidence", reveals: "", strength: "ok" as Strength })),
    uniqueness: null, uniquenessNote: "ИИ сейчас недоступен: роли абзацев расставлены по их месту в тексте, уникальность не оценена.",
    tropes: [], moments: [], fix: null, source: "rules", at: now.toISOString(), textHash: textHash(body),
  };
}

/** Где в тексте стоит цитата: без учёта пробелов и регистра, сначала в своём абзаце. */
export function findQuote(body: string, quote: string, span?: { start: number; end: number }): [number, number] | null {
  const words = quote.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return null;
  const re = new RegExp(words.join("\\s+"), "iu");
  if (span) {
    const hit = re.exec(body.slice(span.start, span.end));
    if (hit) return [span.start + hit.index, span.start + hit.index + hit[0].length];
  }
  const hit = re.exec(body);
  return hit ? [hit.index, hit.index + hit[0].length] : null;
}

// ───────────── Эссе под вуз: цели программы ─────────────

export type GoalFamily = "gks" | "hungaricum" | "turkiye" | "germany" | "usa" | "uk" | "asia" | "uzbekistan" | "general";

/**
 * Что программа ждёт от мотивационного письма — по её официальным требованиям (формы GKS Personal Statement и
 * Study Plan, мотивационное письмо Stipendium Hungaricum, Türkiye Bursları, DAAD, Common App, UCAS). ИИ сверяет
 * эссе только с этими целями и своих не добавляет. Детали ученик сверяет на сайте программы.
 */
export const GOALS: Record<GoalFamily, { label: string; goals: Goal[] }> = {
  gks: {
    label: "GKS (Корея): Personal Statement и Study Plan",
    goals: [
      { key: "why_korea", goal: "Почему именно Корея и учёба там, а не в другой стране" },
      { key: "study_plan", goal: "Учебный план: что и зачем будешь изучать, как это связано со специальностью" },
      { key: "background", goal: "Прошлый опыт и подготовка, которые ведут к этой специальности" },
      { key: "future", goal: "Планы после учёбы и вклад — в Узбекистан и в связи с Кореей" },
      { key: "adaptation", goal: "План изучения корейского языка и готовность к жизни и учёбе в Корее" },
    ],
  },
  hungaricum: {
    label: "Stipendium Hungaricum: мотивационное письмо",
    goals: [
      { key: "why_program", goal: "Почему эта программа и этот вуз в Венгрии" },
      { key: "academic_fit", goal: "Академическая подготовка и интерес к предмету" },
      { key: "goals", goal: "Учебные и профессиональные цели и как программа к ним ведёт" },
      { key: "contribution", goal: "Чем знания пригодятся дома после учёбы" },
    ],
  },
  turkiye: {
    label: "Türkiye Bursları: мотивационное письмо",
    goals: [
      { key: "why_turkey", goal: "Почему Турция и выбранные программы — согласованность выбора" },
      { key: "academic", goal: "Академические успехи и интересы, связанные со специальностью" },
      { key: "career", goal: "Карьерные цели после учёбы" },
      { key: "social", goal: "Социальная активность и участие в жизни сообщества" },
    ],
  },
  germany: {
    label: "Германия (DAAD и вузы): мотивационное письмо",
    goals: [
      { key: "why_program", goal: "Почему именно эта программа и вуз" },
      { key: "academic_fit", goal: "Как прошлые знания и навыки готовят к программе" },
      { key: "career", goal: "Профессиональные цели и роль программы в них" },
      { key: "why_germany", goal: "Почему Германия: язык, система образования, возможности" },
    ],
  },
  usa: {
    label: "США: личное эссе (Common App)",
    goals: [
      { key: "growth", goal: "Личный рост и рефлексия: что изменилось и почему это важно" },
      { key: "curiosity", goal: "Интеллектуальное любопытство: что тебя по-настоящему увлекает" },
      { key: "impact", goal: "Влияние на окружающих: семью, школу, сообщество" },
      { key: "character", goal: "Характер и ценности, видные через поступки" },
      { key: "campus", goal: "Что ты принесёшь в студенческое сообщество" },
    ],
  },
  uk: {
    label: "Великобритания: personal statement (UCAS, 3 вопроса)",
    goals: [
      { key: "subject_interest", goal: "Вопрос 1 UCAS: почему ты хочешь изучать этот курс или предмет" },
      { key: "studies", goal: "Вопрос 2 UCAS: как учёба и квалификации подготовили тебя к курсу (не пересказ оценок — их вуз видит отдельно)" },
      { key: "outside", goal: "Вопрос 3 UCAS: что ещё ты сделал(а) вне учёбы и чем этот опыт полезен для курса" },
      { key: "why_uk", goal: "Почему Великобритания (UCAS советует иностранцам сказать это в ответе на вопрос 3)" },
    ],
  },
  asia: {
    label: "Вузы Азии (Япония, Китай, Сингапур и др.)",
    goals: [
      { key: "why_country", goal: "Почему эта страна и этот вуз" },
      { key: "study_plan", goal: "Что именно будешь изучать и зачем" },
      { key: "background", goal: "Подготовка и достижения по специальности" },
      { key: "future", goal: "Планы после учёбы" },
    ],
  },
  uzbekistan: {
    label: "Вузы Узбекистана: мотивационное письмо",
    goals: [
      { key: "why_program", goal: "Почему эта программа и этот вуз" },
      { key: "background", goal: "Подготовка и интерес к специальности" },
      { key: "goals", goal: "Цели после учёбы" },
    ],
  },
  general: {
    label: "Общие требования к мотивационному письму",
    goals: [
      { key: "why_program", goal: "Почему эта программа и этот вуз" },
      { key: "fit", goal: "Как опыт и достижения подходят к специальности" },
      { key: "goals", goal: "Цели после учёбы" },
      { key: "contribution", goal: "Что ты принесёшь в вуз и сообщество" },
    ],
  },
};

const ASIA = new Set(["JP", "CN", "SG", "MY", "HK", "TW", "TH", "ID", "IN", "AE", "SA", "QA"]);
/** Семейство целей по программе: стипендия в названии важнее страны. */
export function goalFamily(p: { name?: string; university?: string; country?: string }): GoalFamily {
  const t = `${p.name ?? ""} ${p.university ?? ""}`.toLowerCase();
  if (/gks|global korea|kgsp/.test(t)) return "gks";
  if (/hungaricum/.test(t)) return "hungaricum";
  if (/türkiye burs|turkiye burs|turkey burs/.test(t)) return "turkiye";
  if (/daad/.test(t)) return "germany";
  switch (p.country) {
    case "KR": return "gks";
    case "HU": return "hungaricum";
    case "TR": return "turkiye";
    case "DE": case "AT": case "CH": return "germany";
    case "US": case "CA": return "usa";
    case "GB": case "UK": case "IE": return "uk";
    case "UZ": return "uzbekistan";
    default: return p.country && ASIA.has(p.country) ? "asia" : "general";
  }
}

const ALIGN_POINTS: Record<Alignment, number> = { strong: 1, partial: 0.5, missing: 0 };
/** Соответствие целям 0–100 считает код: «видно» — 1, «частично» — 0,5, «нет» — 0. */
export const alignmentOf = (goals: { alignment: Alignment }[]) => (goals.length ? Math.round((goals.reduce((a, g) => a + ALIGN_POINTS[g.alignment], 0) * 100) / goals.length) : 0);

export function uniFrom(raw: Record<string, unknown>, program: { id: string; name: string }, family: GoalFamily, body: string, now = new Date()): UniEssayReview {
  const given = new Map<string, Record<string, unknown>>();
  for (const g of Array.isArray(raw.goals) ? (raw.goals as Record<string, unknown>[]) : []) {
    const k = String(g?.key ?? "");
    if (!given.has(k)) given.set(k, g);
  }
  const goals: GoalResult[] = GOALS[family].goals.map((g) => {
    const r = given.get(g.key);
    const a = String(r?.alignment ?? "");
    const alignment = (a === "strong" || a === "partial" ? a : "missing") as Alignment;
    const evidence = alignment === "missing" ? null : verbatim(r?.evidence, body);
    // «Видно» без дословной цитаты из эссе — не доказано: понижаем до «частично».
    return { ...g, alignment: alignment === "strong" && !evidence ? "partial" : alignment, evidence, suggestion: line(r?.suggestion) };
  });
  const ao = (raw.ao_reaction ?? raw.reaction) as Record<string, unknown> | undefined;
  return {
    programId: program.id, name: program.name, family, alignment: alignmentOf(goals), goals,
    fitSummary: line(raw.fit_summary, SUMMARY_MAX), supplementTips: lines(raw.supplement_tips, 3), risks: lines(raw.risks, 3),
    reaction: ao ? { summary: line(ao.summary, SUMMARY_MAX), positive: lines(ao.likely_positive, 3), concerns: lines(ao.likely_concerns, 3) } : null,
    source: "ai", at: now.toISOString(), textHash: textHash(body),
  };
}

/** Без ИИ: цели программы списком, без оценки — ученик сверяет сам. */
export function ruleUni(program: { id: string; name: string }, family: GoalFamily, body: string, now = new Date()): UniEssayReview {
  return {
    programId: program.id, name: program.name, family, alignment: 0,
    goals: GOALS[family].goals.map((g) => ({ ...g, alignment: "missing" as Alignment, evidence: null, suggestion: "ИИ недоступен — проверь сам, есть ли это в тексте." })),
    fitSummary: "ИИ сейчас недоступен: ниже — что программа ждёт от письма. Отметь для себя, что уже есть в тексте.", supplementTips: [], risks: [], reaction: null,
    source: "rules", at: now.toISOString(), textHash: textHash(body),
  };
}

// ───────────── Практика дня ─────────────

/** Темы для свободного письма на 10 минут: одна на день, у всех одинаковая. */
export const PRACTICE_THEMES: { key: string; ru: string; en: string }[] = [
  { key: "kitchen", ru: "Запах с твоей семейной кухни и воспоминание, которое он открывает.", en: "A smell from your family kitchen and the memory it opens." },
  { key: "mistake", ru: "Маленькая ошибка, о которой ты до сих пор думаешь.", en: "A small mistake you still think about." },
  { key: "object", ru: "Обычная вещь, которую ты вынес бы из пожара, и почему.", en: "An ordinary object you would save from a fire, and why." },
  { key: "street", ru: "Улица у твоего дома в шесть утра.", en: "The street outside your home at six in the morning." },
  { key: "argument", ru: "Спор, который ты проиграл и был рад проиграть.", en: "An argument you lost and were glad to lose." },
  { key: "teacher", ru: "Фраза учителя, которую ты понял только позже.", en: "Something a teacher said that you did not understand until later." },
  { key: "hands", ru: "Что умеют твои руки.", en: "What your hands are good at." },
  { key: "silence", ru: "Момент, когда молчание сказало больше слов.", en: "A moment when silence said more than words." },
  { key: "first", ru: "Первый раз, когда ты сделал что-то сам.", en: "The first time you did something alone." },
  { key: "map", ru: "Место, которого нет на картах, но оно важно для тебя.", en: "A place that is not on any map but matters to you." },
  { key: "question", ru: "Вопрос, который ты не можешь перестать задавать.", en: "A question you cannot stop asking." },
  { key: "rule", ru: "Правило, которое ты нарушил, или то, которое соблюдаешь, хотя никто не просил.", en: "A rule you broke, or one you keep that nobody asked you to." },
  { key: "sound", ru: "Звук, который означает «дом».", en: "A sound that means home." },
  { key: "change", ru: "Во что ты верил в двенадцать лет и больше не веришь.", en: "Something you believed at twelve and no longer believe." },
  { key: "stranger", ru: "Разговор с незнакомцем.", en: "A conversation with a stranger." },
  { key: "build", ru: "Что-то, что ты построил, починил или разобрал.", en: "Something you built, fixed or took apart." },
  { key: "language", ru: "Слово твоего языка, которое не переводится.", en: "A word in your language that has no translation." },
  { key: "weather", ru: "Опиши сегодняшнюю погоду так, будто это твоё настроение.", en: "Describe today's weather as if it were your mood." },
  { key: "photo", ru: "Фотография, которой нет в семейном альбоме.", en: "A photograph that is missing from your family album." },
  { key: "letter", ru: "Письмо себе через пять лет.", en: "A letter to yourself in five years." },
  { key: "work", ru: "Час работы, которую никто не видел.", en: "An hour of work nobody saw you do." },
];
export const PRACTICE_MIN_WORDS = 30;

/** День как YYYY-MM-DD по местному времени. */
export const dayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ordinal = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
/** Тема дня — одна для всех, каждый день новая. */
export const themeFor = (iso: string) => PRACTICE_THEMES[((ordinal(iso) % PRACTICE_THEMES.length) + PRACTICE_THEMES.length) % PRACTICE_THEMES.length];
export const themeByKey = (key: string) => PRACTICE_THEMES.find((t) => t.key === key);

/** Серия дней подряд, заканчивая сегодня (или вчера, если сегодня ещё не писал). */
export function practiceStreak(days: string[], today: string): number {
  const have = new Set(days.map(ordinal));
  let d = ordinal(today);
  if (!have.has(d)) d -= 1;
  let n = 0;
  while (have.has(d)) {
    n++;
    d--;
  }
  return n;
}

export function practiceFrom(raw: Record<string, unknown>): PracticeEval {
  const given = new Map<string, Record<string, unknown>>();
  for (const s of Array.isArray(raw.scores) ? (raw.scores as Record<string, unknown>[]) : []) if (!given.has(String(s?.key))) given.set(String(s?.key), s);
  return {
    summary: line(raw.summary, SUMMARY_MAX),
    scores: PRACTICE_DIMS.map((key) => ({ key, score: int(given.get(key)?.score, 0, 5), comment: line(given.get(key)?.comment) })),
    praise: lines(raw.praise, 3), tryNext: lines(raw.try_next ?? raw.tryNext, 3), ideaSeeds: lines(raw.idea_seeds ?? raw.ideaSeeds, 3), source: "ai",
  };
}

export function rulePractice(text: string): PracticeEval {
  const senses = (text.toLowerCase().match(/(пах|запах|звук|слыш|видел|цвет|холод|тепл|вкус|smell|sound|heard|saw|color|colour|cold|warm|taste|hid|ovoz|rang)/g) ?? []).length;
  const paras = paragraphs(text).length;
  const clamp = (n: number) => Math.max(0, Math.min(5, Math.round(n)));
  return {
    summary: "ИИ сейчас недоступен — это быстрая проверка по правилам. Главное — ты написал сегодня.",
    scores: [
      { key: "imagery", score: clamp(1 + Math.min(senses, 3)), comment: senses ? "Есть детали для чувств." : "Добавь, что было видно, слышно, чем пахло." },
      { key: "voice", score: 3, comment: "Голос без ИИ не оценить." },
      { key: "structure", score: clamp(1 + Math.min(paras, 3)), comment: paras > 1 ? "Текст разбит на части." : "Попробуй вход, поворот и финал." },
      { key: "originality", score: 3, comment: "Свежесть без ИИ не оценить." },
    ],
    praise: ["Ты написал текст сегодня — это и есть тренировка."], tryNext: ["Завтра начни сразу с конкретного момента."], ideaSeeds: [], source: "rules",
  };
}

// ───────────── Версии ─────────────

export type DiffPart = { op: "same" | "add" | "del"; text: string };
export const DIFF_MAX_WORDS = 3000;
/** Пословное сравнение двух текстов (наибольшая общая подпоследовательность); пробелы — со словом перед ними. */
export function wordDiff(older: string, newer: string): DiffPart[] | null {
  const a = older.match(/\S+\s*/g) ?? [];
  const b = newer.match(/\S+\s*/g) ?? [];
  if (a.length > DIFF_MAX_WORDS || b.length > DIFF_MAX_WORDS) return null;
  const key = (w: string) => w.trim();
  const n = a.length;
  const m = b.length;
  const table = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i][j] = key(a[i]) === key(b[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const parts: DiffPart[] = [];
  const push = (op: DiffPart["op"], text: string) => {
    const last = parts[parts.length - 1];
    if (last?.op === op) last.text += text;
    else parts.push({ op, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (key(a[i]) === key(b[j])) {
      push("same", b[j]);
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) push("del", a[i++]);
    else push("add", b[j++]);
  }
  while (i < n) push("del", a[i++]);
  while (j < m) push("add", b[j++]);
  return parts;
}

export const MAX_ESSAYS = 12;
export const MAX_VERSIONS = 15;

/** Новая версия, если текст изменился с прошлой; старые сверх лимита отбрасываются. */
export function withVersion(doc: EssayDoc, score?: number, now = new Date()): EssayDoc {
  const last = doc.versions[doc.versions.length - 1];
  if (last && flat(last.text) === flat(doc.text)) {
    return score != null && last.score !== score ? { ...doc, versions: [...doc.versions.slice(0, -1), { ...last, score }] } : doc;
  }
  const v = (last?.v ?? 0) + 1;
  return { ...doc, versions: [...doc.versions, { v, at: now.toISOString(), text: doc.text, ...(score != null ? { score } : {}) }].slice(-MAX_VERSIONS) };
}

/** Старые «версии» (один список текстов) → эссе с историей: группируем по теме. */
export function migrateEssays(old: { id: string; prompt: string; text: string; at: string }[]): EssayDoc[] {
  const byPrompt = new Map<string, typeof old>();
  for (const v of old) byPrompt.set(v.prompt, [...(byPrompt.get(v.prompt) ?? []), v]);
  return [...byPrompt.entries()].slice(-MAX_ESSAYS).map(([prompt, list]) => {
    const sorted = [...list].sort((a, b) => a.at.localeCompare(b.at));
    const last = sorted[sorted.length - 1];
    return {
      id: `e-${last.id}`, title: titleFor(prompt), prompt, wordLimit: limitFor(prompt), text: last.text, updatedAt: last.at,
      versions: sorted.slice(-MAX_VERSIONS).map((v, i) => ({ v: i + 1, at: v.at, text: v.text })),
    };
  });
}

/** Готовые темы: название, текст темы и лимит слов (из официальных требований). */
/**
 * Шаблоны тем. Темы Common App 2026–27 и вопросы UCAS — дословно с официальных страниц (commonapp.org, ucas.com);
 * лимиты — оттуда же (Common App: эссе до 650 слов, Additional information — 300, Challenges — 250; UCAS: 3 ответа,
 * минимум 350 символов каждый, всего 4000 с пробелами; GKS-U: до 17 000 символов по-английски; SH: от 1 страницы).
 */
export interface EssayTemplate {
  id: string;
  title: string;
  prompt: string;
  wordLimit: number | null;
  /** Лимит в символах с пробелами (UCAS, GKS) — считаем отдельно от слов. */
  charLimit?: number;
  /** Минимум символов (UCAS: 350 на каждый ответ). */
  charMin?: number;
  /** Требование формы одной строкой — показываем под счётчиком. */
  note?: string;
}

export const ESSAY_TEMPLATES: EssayTemplate[] = [
  { id: "common", title: "Личное эссе (Common App)", prompt: "Личное эссе (Common App): расскажите историю, без которой ваша заявка была бы неполной.", wordLimit: 650 },
  { id: "ca1", title: "Common App, тема 1: история о себе", prompt: "Common App 2026–27, тема 1: Some students have a background, identity, interest, or talent that is so meaningful they believe their application would be incomplete without it. If this sounds like you, then please share your story.", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca2", title: "Common App, тема 2: трудность или неудача", prompt: "Common App 2026–27, тема 2: The lessons we take from obstacles we encounter can be fundamental to later success. Recount a time when you faced a challenge, setback, or failure. How did it affect you, and what did you learn from the experience?", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca3", title: "Common App, тема 3: усомнился в убеждении", prompt: "Common App 2026–27, тема 3: Reflect on a time when you questioned or challenged a belief or idea. What prompted your thinking? What was the outcome?", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca4", title: "Common App, тема 4: благодарность", prompt: "Common App 2026–27, тема 4: Reflect on something that someone has done for you that has made you happy or thankful in a surprising way. How has this gratitude affected or motivated you?", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca5", title: "Common App, тема 5: личный рост", prompt: "Common App 2026–27, тема 5: Discuss an accomplishment, event, or realization that sparked a period of personal growth and a new understanding of yourself or others.", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca6", title: "Common App, тема 6: то, что увлекает", prompt: "Common App 2026–27, тема 6: Describe a topic, idea, or concept you find so engaging that it makes you lose all track of time. Why does it captivate you? What or who do you turn to when you want to learn more?", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca7", title: "Common App, тема 7: своя тема", prompt: "Common App 2026–27, тема 7: Share an essay on any topic of your choice. It can be one you've already written, one that responds to a different prompt, or one of your own design.", wordLimit: 650, note: "650 слов — предел, а не цель (Common App)." },
  { id: "ca_add", title: "Common App: Additional information", prompt: "Common App 2026–27, Additional information: any additional details or qualifications not reflected in the application.", wordLimit: 300, note: "С 2026–27 — до 300 слов (раньше было 650)." },
  { id: "ca_chal", title: "Common App: Challenges and circumstances", prompt: "Common App 2026–27, Challenges and circumstances (optional): anything about your circumstances — for example access to a quiet place to study or the internet, family difficulties, caregiving responsibilities, war or conflict — that colleges should know.", wordLimit: 250, note: "По желанию, до 250 слов; вузы могут использовать это, чтобы предложить поддержку." },
  { id: "ucas1", title: "UCAS, вопрос 1: почему этот предмет", prompt: "UCAS personal statement, вопрос 1: Why do you want to study this course or subject?", wordLimit: null, charMin: 350, charLimit: 4000, note: "Три ответа вместе — до 4000 символов с пробелами, каждый — от 350 (UCAS)." },
  { id: "ucas2", title: "UCAS, вопрос 2: как учёба подготовила", prompt: "UCAS personal statement, вопрос 2: How have your qualifications and studies helped you to prepare for this course or subject?", wordLimit: null, charMin: 350, charLimit: 4000, note: "Три ответа вместе — до 4000 символов с пробелами, каждый — от 350 (UCAS). Оценки вузы видят отдельно — пересказывать не нужно." },
  { id: "ucas3", title: "UCAS, вопрос 3: что ещё делал", prompt: "UCAS personal statement, вопрос 3: What else have you done to prepare outside of education, and why are these experiences useful?", wordLimit: null, charMin: 350, charLimit: 4000, note: "Три ответа вместе — до 4000 символов с пробелами, каждый — от 350 (UCAS). Хорошее место объяснить, почему Великобритания." },
  { id: "gks", title: "GKS: Personal Statement", prompt: "GKS: мотивационное письмо — почему Корея, эта специальность и ваш план после учёбы.", wordLimit: null, charLimit: 17000, note: "GKS-U: до 17 000 символов по-английски (6000 по-корейски), пишется прямо в системе." },
  { id: "gks_plan", title: "GKS: Study Plan", prompt: "GKS: учебный план — что и как вы будете изучать в Корее и как это связано с вашими целями.", wordLimit: null, charLimit: 17000, note: "GKS-U: до 17 000 символов по-английски; план изучения языка, учёбы и цели после неё." },
  { id: "sh", title: "Stipendium Hungaricum", prompt: "Stipendium Hungaricum: мотивационное письмо — почему эта программа, ваша подготовка и цели после учёбы.", wordLimit: null, note: "Минимум 1 страница (Times New Roman 12), на языке программы или по-венгерски." },
  { id: "tb", title: "Türkiye Bursları", prompt: "Türkiye Bursları: почему вы хотите учиться в Турции и как это связано с вашими целями.", wordLimit: null, note: "Комиссия смотрит цели, согласованность выбора программ и социальную активность." },
  { id: "ucas", title: "UCAS personal statement (старый формат)", prompt: "UCAS: почему вы хотите изучать этот предмет и что вы для этого уже сделали.", wordLimit: null, charLimit: 4000, note: "С 2026 entry UCAS просит три отдельных ответа — используй шаблоны «UCAS, вопрос 1–3»." },
  { id: "own", title: "Своя тема", prompt: "", wordLimit: null },
];

/** Шаблон по тексту темы (у эссе хранится prompt). */
export const templateFor = (prompt: string): EssayTemplate | null => ESSAY_TEMPLATES.find((t) => t.prompt === prompt && t.id !== "own") ?? null;
function titleFor(prompt: string) {
  return ESSAY_TEMPLATES.find((t) => t.prompt === prompt)?.title ?? (prompt.split(/[:—.]/)[0].trim().slice(0, 60) || "Эссе");
}
function limitFor(prompt: string) {
  return ESSAY_TEMPLATES.find((t) => t.prompt === prompt)?.wordLimit ?? null;
}
