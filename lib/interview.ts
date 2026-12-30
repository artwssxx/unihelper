// Симулятор интервью: чистая логика без React и сервера (с тестами). Подстановки из анкеты и «Моего списка»,
// подбор вопросов (сначала невиданные), запасной уточняющий вопрос, метрики ответа, проверка цитат и итог по
// 5 критериям. Баллы 1–5 считает код: ИИ только отмечает признаки и обязан подтвердить каждый дословной цитатой
// из ответов (без цитаты признак не засчитывается). Без ИИ — те же признаки по правилам. Это тренировка, не шанс.

import { BANK, fillText, interviewQuestion, varsIn, type BankQuestion, type InterviewKind, type InterviewLang, type InterviewTopic, type InterviewVar } from "./interviewBank";
import type { Major, Profile, Program } from "./types";

export type { InterviewKind, InterviewLang, InterviewTopic } from "./interviewBank";

/** Время на ответ, секунды: «достаточно» и жёсткий предел записи. */
export const ANSWER_SEC = { target: 60, max: 120 };
/** Уточняющих вопросов за интервью — не больше. */
export const MAX_FOLLOWUPS = 3;
/** Вопросов в интервью (без уточняющих). */
export const QUESTIONS = 7;

export type InterviewVars = Partial<Record<InterviewVar, string>>;
export interface InterviewItem { id: string; topic: InterviewTopic; text: string; followUp?: boolean }
export interface InterviewAnswer {
  qid: string;
  question: string;
  transcript: string;
  durationSec: number;
  /** Ответ напечатан (нет микрофона): темп и паузы не считаются. */
  typed: boolean;
  confidence?: number | null;
  longPauses?: number | null;
}

// ───────────── Подстановки из анкеты и «Моего списка» ─────────────

const MAJOR_NAME: Record<InterviewLang, Record<Major, string>> = {
  en: { cs: "computer science", engineering: "engineering", business: "business", economics: "economics", medicine: "medicine", ir: "international relations", design: "design", natural_sciences: "natural sciences" },
  ru: { cs: "Информатика и IT", engineering: "Инженерия", business: "Бизнес", economics: "Экономика", medicine: "Медицина", ir: "Международные отношения", design: "Дизайн", natural_sciences: "Естественные науки" },
  uz: { cs: "kompyuter fanlari va IT", engineering: "muhandislik", business: "biznes", economics: "iqtisodiyot", medicine: "tibbiyot", ir: "xalqaro munosabatlar", design: "dizayn", natural_sciences: "tabiiy fanlar" },
};
const COUNTRY_EN: Record<string, string> = {
  KR: "Korea", US: "the United States", GB: "the United Kingdom", DE: "Germany", HU: "Hungary", TR: "Türkiye", JP: "Japan", IT: "Italy",
  AE: "the United Arab Emirates", CN: "China", CA: "Canada", FR: "France", NL: "the Netherlands", PL: "Poland", CZ: "the Czech Republic",
  MY: "Malaysia", SG: "Singapore", AU: "Australia", ES: "Spain", SE: "Sweden", FI: "Finland", AT: "Austria", RU: "Russia", KZ: "Kazakhstan",
  HK: "Hong Kong", CH: "Switzerland", NO: "Norway", BE: "Belgium", IE: "Ireland", NZ: "New Zealand", KG: "Kyrgyzstan", LV: "Latvia",
  LT: "Lithuania", EE: "Estonia", SK: "Slovakia", RO: "Romania", BG: "Bulgaria", PT: "Portugal", DK: "Denmark", QA: "Qatar", SA: "Saudi Arabia",
};
const CYR = /[\u0400-\u04FF]/;
const clean = (s: string, max = 70) => s.replace(/[\u0000-\u001f<>{}[\]`*_#|\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();

function countryEn(code: string): string | null {
  if (!code || code === "UZ") return null;
  if (COUNTRY_EN[code]) return COUNTRY_EN[code];
  try {
    const n = new Intl.DisplayNames(["en"], { type: "region" }).of(code);
    return n && n !== code && !CYR.test(n) ? n : null;
  } catch {
    return null;
  }
}
/** Название без пояснения в скобках: «ELTE (Eötvös Loránd University)» → «ELTE». */
const short = (s: string) => clean(s.replace(/\s*\([^)]*\)\s*/g, " "));
const isUzbek = (p: Program) => p.isLocal || p.country === "UZ";
/** Стипендия с отбором и интервью (государственные гранты, Scholarship/Stipendium/Bursları), а не финпомощь вуза. */
const isGrant = (p: Program) => p.funding?.basis === "government" || /scholarship|stipendium|burslar|bursu/i.test(p.name);
const isGks = (p: Program) => /\bGKS\b|Global Korea/i.test(`${p.name} ${p.university}`) || (p.country === "KR" && isGrant(p));

/** Название стипендии для английского вопроса: до запятой, без кириллицы (пояснение в скобках по-русски убираем). */
function scholarshipName(p: Program): string | null {
  let s = clean(p.name.split(",")[0]);
  if (CYR.test(s)) s = short(s);
  return s && !CYR.test(s) && s.length >= 3 ? s : null;
}

/** Какой тип интервью предложить по «Моему списку»: GKS → государственная стипендия → вуз Узбекистана (если только они) → вуз. */
export function suggestKind(mine: Program[]): InterviewKind {
  if (mine.some(isGks)) return "gks";
  if (mine.some(isGrant)) return "scholarship";
  if (mine.length && mine.every(isUzbek)) return "local";
  return "uni";
}

/**
 * Подстановки для вопросов: направление (из анкеты), страна и вуз (из «Моего списка», сначала программы, где
 * интервью важнее), стипендия. Для английского интервью — только латиница (русское название вуза в английском
 * вопросе не подставляем — тогда задаём общий вопрос).
 */
export function interviewTarget(o: { profile?: Partial<Profile> | null; mine: Program[]; kind: InterviewKind; lang: InterviewLang }): InterviewVars {
  const { profile, kind, lang } = o;
  const ok = (s: string | null | undefined) => (s && (lang === "ru" || !CYR.test(s)) ? clean(s) || undefined : undefined);
  const mine = [...o.mine].sort((a, b) => (b.weights?.interview ?? 0) - (a.weights?.interview ?? 0));
  const out: InterviewVars = {};
  const other = profile?.majorOther?.trim();
  out.major = (other && ok(other)) || (profile?.major ? MAJOR_NAME[lang][profile.major] : undefined);
  if (kind === "gks") out.country = "Korea";
  else if (kind !== "local") {
    const abroad = mine.filter((p) => !isUzbek(p));
    const pool = kind === "scholarship" ? [...abroad.filter(isGrant), ...abroad] : abroad;
    const codes = [...pool.map((p) => String(p.country)), ...(profile?.targetCountries ?? []).map(String)];
    out.country = codes.map(countryEn).find(Boolean) ?? undefined;
  }
  if (kind === "uni") out.uni = mine.filter((p) => !isUzbek(p) && !p.university.startsWith("Вузы")).map((p) => ok(short(p.university))).find(Boolean);
  if (kind === "local") out.uni = mine.filter(isUzbek).map((p) => ok(p.university)).find(Boolean);
  if (kind === "scholarship") out.scholarship = mine.filter(isGrant).map(scholarshipName).find((s): s is string => Boolean(s)) ?? undefined;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as InterviewVars;
}

/** Подстановки с клиента — только короткий текст без разметки и служебных символов. */
export function cleanVars(raw: unknown): InterviewVars {
  const out: InterviewVars = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of ["major", "country", "uni", "scholarship"] as InterviewVar[]) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "string" && clean(v)) out[k] = clean(v);
  }
  return out;
}

// ───────────── Вопросы интервью ─────────────

/** Темы по порядку для каждого типа; где тем несколько — берётся та, где больше невиданных вопросов. */
export const PLAN: Record<InterviewKind, InterviewTopic[][]> = {
  uni: [["intro"], ["motivation"], ["academic", "field_news"], ["achievements"], ["challenges"], ["why_place"], ["future"]],
  gks: [["intro"], ["why_place"], ["motivation"], ["academic"], ["challenges"], ["field_news", "achievements"], ["future"]],
  scholarship: [["intro"], ["motivation"], ["achievements"], ["challenges"], ["why_place"], ["field_news", "academic"], ["future"]],
  local: [["intro"], ["motivation"], ["academic", "field_news"], ["achievements"], ["why_place"], ["challenges"], ["future"]],
};

/** Текст вопроса на языке интервью с подстановками (уточняющий из банка — fu). null — нельзя задать. */
export function questionText(id: string, lang: InterviewLang, vars: InterviewVars, kind?: InterviewKind): string | null {
  const hit = interviewQuestion(id);
  if (!hit || (kind && !hit.q.kinds.includes(kind))) return null;
  return fillText((hit.followUp ? hit.q.fu : hit.q.q)[lang], vars);
}

const eligible = (q: BankQuestion, kind: InterviewKind, lang: InterviewLang, vars: InterviewVars) =>
  q.kinds.includes(kind) && Boolean(q.q[lang]) && varsIn(q.q[lang]!).every((v) => vars[v]);

/**
 * Вопросы интервью: по теме из плана — сначала невиданные с подстановками из профиля, потом невиданные общие,
 * потом давно виданные (seen — по порядку, старые первыми). Без повторов внутри интервью.
 */
export function buildInterview(kind: InterviewKind, lang: InterviewLang, vars: InterviewVars, rand: () => number, seen: string[] = []): InterviewItem[] {
  const seenAt = new Map(seen.map((id, i) => [id, i]));
  const used = new Set<string>();
  const out: InterviewItem[] = [];
  const cands = (topic: InterviewTopic) => BANK.filter((q) => q.topic === topic && !used.has(q.id) && eligible(q, kind, lang, vars));
  for (const slot of PLAN[kind]) {
    const fresh = (t: InterviewTopic) => cands(t).filter((q) => !seenAt.has(q.id)).length;
    const options = slot.filter((t) => cands(t).length);
    if (!options.length) continue;
    const best = Math.max(...options.map(fresh));
    const top = options.filter((t) => fresh(t) === best);
    const topic = top[Math.floor(rand() * top.length)];
    const list = cands(topic);
    const rank = (q: BankQuestion) => (seenAt.has(q.id) ? 2 + seenAt.get(q.id)! / 1e6 : varsIn(q.q[lang]!).length ? 0 : 1);
    const min = Math.min(...list.map(rank));
    const pool = list.filter((q) => rank(q) === min);
    const q = pool[Math.floor(rand() * pool.length)];
    used.add(q.id);
    out.push({ id: q.id, topic, text: fillText(q.q[lang], vars)! });
  }
  return out;
}

// ───────────── Текст ответа: нормализация и признаки ─────────────

/** Нижний регистр, апострофы узбекского — к одному, знаки — в пробел (кириллица и латиница). */
export const normText = (s: string) =>
  s.normalize("NFC").toLowerCase().replace(/[’‘ʻʼ`´]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
const WORD = /[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu;
export const wordsOf = (s: string) => normText(s).match(WORD) ?? [];

/** Цитата засчитывается, только если она дословно есть в ответах (без учёта регистра и знаков), от 2 слов. */
export function quoteFound(quote: string, transcripts: string[]): boolean {
  const q = normText(quote);
  return q.split(" ").length >= 2 && transcripts.some((t) => normText(t).includes(q));
}

/** Сопоставление по словам и основам: «понял*» — любое слово с этим началом. */
function matcher(list: string[]): RegExp {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = list.map((m) => (m.endsWith("*") ? `${esc(m.slice(0, -1))}[\\p{L}']*` : esc(m)));
  return new RegExp(`(?:^| )(?:${parts.join("|")})(?= |$)`, "gu");
}
const M = (en: string[], ru: string[], uz: string[]) => ({ en: matcher(en), ru: matcher(ru), uz: matcher(uz), all: matcher([...en, ...ru, ...uz]) });

const FILLERS = M(["um*", "uh*", "erm*", "er", "ah", "hmm*", "you know", "i mean", "kind of", "sort of"], ["э", "ээ*", "эм*", "мм*", "ну", "как бы", "типа", "короче", "это самое"], ["anu", "haligi", "ee*", "mm*", "nima desam"]);
const EXAMPLE = M(
  ["for example", "for instance", "once", "last year", "last summer", "when i", "one day", "such as", "in 20*"],
  ["например", "однажды", "в прошлом году", "прошлым летом", "когда я", "как-то раз", "к примеру", "в 20*"],
  ["masalan", "bir kuni", "o'tgan yili", "o'tgan yozda", "qachonki", "20*"],
);
const LINKERS = M(
  ["first*", "second*", "because", "for example", "that's why", "so", "then", "also", "however", "finally", "as a result", "in addition"],
  ["во-первых", "во первых", "во-вторых", "потому что", "например", "поэтому", "затем", "также", "однако", "в итоге", "кроме того"],
  ["birinchidan", "ikkinchidan", "chunki", "masalan", "shuning uchun", "keyin", "shuningdek", "ammo", "natijada", "bundan tashqari"],
);
const CONCLUDE = M(["so", "that's why", "in the end", "overall", "this is why", "in short", "to sum up"], ["поэтому", "в итоге", "таким образом", "в общем", "вот почему", "итак"], ["shuning uchun", "natijada", "xullas", "demak", "qisqasi"]);
const REFLECT = M(["learn*", "realiz*", "realis*", "taught me", "understood", "understand", "changed my", "showed me"], ["понял*", "поняла", "научил*", "осознал*", "узнал*", "изменил*", "показал* мне"], ["tushundim", "o'rgandim", "o'rgatdi", "angladim", "bildim", "o'zgartirdi"]);
const BECAUSE = M(["because", "since", "the reason", "that's why", "this is why"], ["потому что", "так как", "поэтому", "причина"], ["chunki", "sababi", "shuning uchun", "negaki"]);
const GOALS = M(["i want", "i plan", "i will", "i'll", "my goal", "i hope", "i'd like", "i would like", "in the future"], ["хочу", "планирую", "моя цель", "буду", "надеюсь", "в будущем", "собираюсь"], ["istayman", "rejalashtir*", "maqsadim", "niyat*", "kelajakda", "umid qilaman"]);
const GIVE = M(["help*", "contribut*", "community", "my country", "uzbekistan", "people", "society", "give back"], ["помо*", "польз*", "вклад", "сообществ*", "узбекистан*", "людям", "обществ*", "стран*"], ["yordam*", "foyda*", "hissa", "jamiyat*", "o'zbekiston*", "odamlar*", "xalq*", "vatan*"]);
const PROGRAM = M(["course*", "program*", "professor*", "lab*", "curriculum", "faculty", "campus", "major", "research", "module*", "club*"], ["курс*", "программ*", "преподавател*", "профессор*", "лаборатор*", "факультет*", "кампус*", "кафедр*", "исследован*", "предмет*", "клуб*"], ["kurs*", "dastur*", "o'qituvchi*", "professor*", "laboratoriya*", "fakultet*", "kampus*", "kafedra*", "tadqiqot*", "fan*", "klub*"]);
const FIT = M(["fit*", "suit*", "perfect for me", "match*", "right for me", "exactly what"], ["подход*", "соответств*", "именно то", "для меня идеал*"], ["mos", "to'g'ri keladi", "aynan menga", "men uchun ideal"]);
const FIRST = M(["i", "my", "me", "i'm", "i've", "myself"], ["я", "мой", "моя", "моё", "мои", "мне", "меня", "мной"], ["men", "mening", "menga", "meni", "o'zim"]);
const COMPLEX_EN = matcher(["because", "although", "which", "who", "whose", "whereas", "unless", "while", "if", "when", "so that", "even though", "in order to"]);

const count = (text: string, re: RegExp) => (normText(text).match(re) ?? []).length;
const has = (text: string, re: RegExp) => count(text, re) > 0;

/** Слова вопроса, по которым видно, что ответ о нём (основы по 5 букв, без служебных слов). */
const STOP = new Set([
  "what", "which", "your", "about", "tell", "would", "that", "this", "with", "have", "there", "their", "from", "they", "were", "when", "where",
  "could", "should", "think", "some", "time", "most", "more", "other", "into", "make", "describe", "please", "thing", "something", "someone",
  "recent", "recently", "little", "start", "simply", "really", "first", "become", "choose", "chosen", "want", "know", "does", "people",
  "расскажите", "какой", "какая", "какие", "каким", "какую", "почему", "когда", "вашей", "ваша", "ваши", "вашем", "вашего", "ваших", "вашу",
  "этого", "этой", "было", "были", "сейчас", "именно", "который", "которые", "можно", "чтобы", "опишите", "случае", "случай", "вообще", "давайте",
  "haqida", "qanday", "nima", "uchun", "qaysi", "sizning", "sizni", "sizga", "bering", "gapirib", "qachon", "nega", "aynan", "bilan", "keyin",
]);
const stems = (text: string) => [...new Set(wordsOf(text).filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.slice(0, 5)))];
/** Ответ касается вопроса: в нём есть хоть одна основа из вопроса (или подстановка — вуз, страна, направление). */
export function onTopic(question: string, answer: string): boolean {
  const qs = stems(question);
  if (!qs.length) return wordsOf(answer).length >= 15;
  const aw = wordsOf(answer);
  return qs.some((s) => aw.some((w) => w.startsWith(s)));
}

/** Разнообразие лексики: доля разных слов в окне из 50 (MATTR, как в Speaking). */
export function variety(words: string[]): number {
  if (words.length < 2) return 0;
  const size = Math.min(50, words.length);
  let sum = 0, n = 0;
  for (let i = 0; i + size <= words.length; i += 5) {
    sum += new Set(words.slice(i, i + size)).size / size;
    n++;
  }
  return Math.round((sum / n) * 100) / 100;
}

export interface InterviewMetrics {
  answers: number;
  /** Ответы, где сказано хоть что-то (от 5 слов). */
  answered: number;
  words: number;
  avgWords: number;
  /** Меньше 25 слов. */
  shortAnswers: number;
  /** Больше 320 слов (около 2,5 минуты) — затянуто. */
  longAnswers: number;
  /** Ответы по объёму: от 25 до 320 слов. */
  inRange: number;
  fillersPer100: number;
  wpm: number | null;
  withExample: number;
  onTopic: number;
  linkersPer100: number;
  complexPer100: number;
  variety: number;
  spoken: number;
  typed: number;
  longPauses: number;
}

export const SHORT_WORDS = 25;
export const LONG_WORDS = 320;
const per100 = (n: number, words: number) => (words ? Math.round((n / words) * 1000) / 10 : 0);

export function interviewMetrics(answers: InterviewAnswer[], lang: InterviewLang): InterviewMetrics {
  const all = answers.map((a) => a.transcript).join(" \n ");
  const words = wordsOf(all);
  const counts = answers.map((a) => wordsOf(a.transcript).length);
  const spoken = answers.filter((a) => !a.typed && a.transcript.trim());
  const spokenWords = spoken.reduce((n, a) => n + wordsOf(a.transcript).length, 0);
  const spokenSec = spoken.reduce((n, a) => n + a.durationSec, 0);
  const answered = counts.filter((n) => n >= 5).length;
  return {
    answers: answers.length,
    answered,
    words: words.length,
    avgWords: answered ? Math.round(counts.filter((n) => n >= 5).reduce((a, b) => a + b, 0) / answered) : 0,
    shortAnswers: counts.filter((n) => n < SHORT_WORDS).length,
    longAnswers: counts.filter((n) => n > LONG_WORDS).length,
    inRange: counts.filter((n) => n >= SHORT_WORDS && n <= LONG_WORDS).length,
    fillersPer100: per100(count(all, FILLERS[lang]), words.length),
    wpm: spokenSec >= 20 ? Math.round((spokenWords / spokenSec) * 60) : null,
    withExample: answers.filter((a) => has(a.transcript, EXAMPLE[lang]) || /\d/.test(a.transcript)).length,
    onTopic: answers.filter((a) => wordsOf(a.transcript).length >= 5 && onTopic(a.question, a.transcript)).length,
    linkersPer100: per100(count(all, LINKERS[lang]), words.length),
    complexPer100: lang === "en" ? per100(count(all, COMPLEX_EN), words.length) : 0,
    variety: variety(words),
    spoken: spoken.length,
    typed: answers.filter((a) => a.typed).length,
    longPauses: spoken.reduce((n, a) => n + (a.longPauses ?? 0), 0),
  };
}

// ───────────── Уточняющий вопрос без ИИ ─────────────

/** Ответу нужен уточняющий вопрос: он короткий или без примера. Пустой ответ (1–2 слова) — нет: интервьюер идёт дальше. */
export function needsFollowUp(answer: string, lang: InterviewLang): boolean {
  const n = wordsOf(answer).length;
  if (n < 3) return false;
  return n < 45 || !(has(answer, EXAMPLE[lang]) || /\d/.test(answer));
}

/** Запасной уточняющий вопрос из банка — если ответ короткий или без примера и лимит уточнений не исчерпан. */
export function fallbackFollowUp(qid: string, lang: InterviewLang, answer: string, asked: number): string | null {
  const hit = interviewQuestion(qid);
  if (!hit || hit.followUp || asked >= MAX_FOLLOWUPS || !needsFollowUp(answer, lang)) return null;
  return hit.q.fu[lang] ?? null;
}

/** Уточняющий вопрос от ИИ: коротко, с вопросительным знаком, на языке интервью; иначе null (тогда — из банка). */
export function cleanFollowUp(text: unknown, lang: InterviewLang): string | null {
  if (typeof text !== "string") return null;
  const s = text.replace(/[*_#`]/g, "").replace(/^["«“'\s]+|["»”'\s]+$/g, "").replace(/\s+/g, " ").trim();
  if (s.length < 8 || s.length > 220 || !s.includes("?")) return null;
  if (lang === "ru" ? !CYR.test(s) : CYR.test(s)) return null;
  return s;
}

// ───────────── Критерии и признаки ─────────────

export type CriterionKey = "clarity" | "evidence" | "motivation" | "knowledge" | "language";
export interface CheckDef { key: string; label: string; /** Что проверить (для ИИ). Нет — признак считает код. */ ai?: string }
export interface CriterionDef { key: CriterionKey; name: string; checks: CheckDef[] }

export const CRITERIA: CriterionDef[] = [
  { key: "clarity", name: "Ясность и структура", checks: [
    { key: "direct", label: "Отвечает прямо на вопрос с первых фраз", ai: "Answers usually start with a direct answer to the question asked (not a long warm-up)." },
    { key: "order", label: "Мысли по порядку: ответ, пример, вывод", ai: "Ideas are organised in a clear order (point, then support, then conclusion), with linking words." },
    { key: "close", label: "Заканчивает ясным выводом", ai: "Answers end with a clear concluding point that ties back to the question." },
    { key: "focus", label: "Ответы по объёму: не односложные и не затянутые" },
  ] },
  { key: "evidence", name: "Конкретика и примеры", checks: [
    { key: "example", label: "Пример из своего опыта", ai: "Gives at least one specific example from their own experience (a real situation, project or event)." },
    { key: "detail", label: "Детали: цифры, названия, результаты", ai: "Supports claims with concrete details: numbers, names, places, dates or measurable results." },
    { key: "reflect", label: "Что понял и чему научился", ai: "Reflects on what they learned or how they changed because of an experience." },
    { key: "own", label: "Говорит о себе, а не общими фразами", ai: "Speaks about their own actions and views rather than generic statements anyone could say." },
  ] },
  { key: "motivation", name: "Мотивация и соответствие", checks: [
    { key: "reason", label: "Личная причина выбора", ai: "Gives a personal, specific reason for choosing their field or this path." },
    { key: "goals", label: "Конкретные цели", ai: "Names concrete goals (what they want to do or become), not just 'to be successful'." },
    { key: "link", label: "Связь прошлого опыта и целей", ai: "Connects past experience or activities to their future goals." },
    { key: "give", label: "Чем будет полезен другим", ai: "Explains how they will contribute to others: the university community, people around them or their country." },
  ] },
  { key: "knowledge", name: "Знание программы и страны", checks: [
    { key: "program", label: "Факты о программе или вузе", ai: "Mentions specific facts about the programme or university (courses, professors, labs, opportunities)." },
    { key: "place", label: "Знает страну или город и жизнь там", ai: "Shows knowledge of the country or city: culture, language, society or student life there." },
    { key: "fit", label: "Объясняет, почему подходит именно это место", ai: "Explains why this specific place fits them personally (links what the place offers to their own goals)." },
    { key: "field", label: "Следит за своей сферой", ai: "Shows awareness of current developments, problems or people in their field." },
  ] },
  { key: "language", name: "Английский: беглость и точность", checks: [
    { key: "range", label: "Разнообразная и точная лексика", ai: "Uses varied and precise vocabulary, including some topic-specific words." },
    { key: "accuracy", label: "Грамматика без грубых ошибок", ai: "Grammar is mostly accurate; errors do not get in the way of meaning (ignore likely speech-recognition errors)." },
    { key: "register", label: "Вежливый стиль интервью", ai: "Uses a polite, appropriately formal register for an interview." },
    { key: "fluent", label: "Речь без частых пауз и слов-паразитов" },
  ] },
];

export interface CheckResult { key: string; label: string; met: boolean; quote: string | null }
export interface CriterionResult { key: CriterionKey; name: string; score: number | null; checks: CheckResult[] }
/** Разбор ответа: заметка и шаги «как построить ответ»; noteAi/outlineAi — текст от ИИ (не переводится словарём). */
export interface AnswerFeedback { qid: string; note: string; outline: string[]; noteAi: boolean; outlineAi: boolean }
export interface InterviewResult {
  /** Средний балл критериев 1–5 (до десятых). */
  overall: number;
  level: string;
  criteria: CriterionResult[];
  answers: AnswerFeedback[];
  strengths: string[];
  improve: string[];
  metrics: InterviewMetrics;
  source: "ai" | "rules";
  /** Откуда «Что получилось» и «Что улучшить»: от ИИ или из незасчитанных признаков (код). */
  tipsFrom: "ai" | "code";
  notes: string[];
}
/** Ответ ИИ: признаки с цитатами (нет — признаки по правилам), разбор ответов по индексу, сильные стороны и что улучшить. */
export interface AiInterview {
  checks?: { key: string; met: boolean; quote?: string | null }[] | null;
  answers?: { index: number; note: string; outline?: string[] | null }[];
  strengths?: string[];
  improve?: string[];
}

/** Как построить ответ по теме — подсказки-шаги, не готовый текст. */
export const OUTLINE: Record<InterviewTopic, string[]> = {
  intro: ["Начни с главного: кто ты и чем увлечён — одной фразой.", "Добавь 1–2 факта, которые показывают это делом: проект, кружок, результат.", "Свяжи с тем, зачем ты здесь: направление или программа.", "Уложись в минуту: это разминка, а не биография."],
  motivation: ["Прямой ответ: что именно тебя притягивает в этой области.", "Момент, с которого всё началось, — конкретный случай.", "Что ты уже сделал сам: курс, проект, олимпиада.", "Куда это ведёт: чего хочешь добиться."],
  academic: ["Назови конкретную тему или задачу, а не весь предмет.", "Расскажи, как пошёл дальше программы: книга, курс, эксперимент.", "Что из этого понял или чему научился.", "Как это связано с тем, что будешь изучать дальше."],
  achievements: ["Назови достижение и почему выбрал именно его.", "Ситуация и твоя роль — что делал именно ты.", "Результат цифрами или фактами.", "Что это говорит о тебе и как пригодится в университете."],
  challenges: ["Коротко опиши ситуацию, без лишних деталей.", "Что ты сделал — конкретные шаги.", "Чем закончилось: честно, даже если не идеально.", "Что вынес и что теперь делаешь иначе."],
  why_place: ["Назови 2–3 конкретные вещи о программе, вузе или стране: курсы, преподаватели, лаборатории, возможности.", "Объясни, почему это важно именно тебе, — свяжи со своим опытом.", "Покажи, что узнавал сам: откуда эти факты.", "Чем ты будешь полезен там."],
  future: ["Цель на ближайшие годы — конкретно: где, кем, что делаешь.", "Как учёба приведёт к этой цели — по шагам.", "Кому будет польза: людям, сообществу, Узбекистану.", "Первый шаг, который уже сделан или будет сделан."],
  field_news: ["Назови конкретную новость или тренд: что, где, когда.", "Коротко объясни суть простыми словами.", "Своё мнение: что тут важно и почему.", "Как это связано с тем, что ты хочешь изучать."],
};

export const topicOf = (qid: string): InterviewTopic | null => interviewQuestion(qid)?.q.topic ?? null;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n).trim() : s.trim());
const line = (v: unknown, max = 300) => clip(String(v ?? "").replace(/[*_#`]/g, "").replace(/\s+/g, " "), max);
/** Подсказка-шаг, а не готовая фраза: без первого лица, без кавычек-цитат, коротко. */
const FIRST_PERSON = /^(?:i|i'm|i am|i've|my|me|я|мой|моя|моё|мне|меня|men|mening|menga|meni)(?=[\s,.:;!?]|$)/iu;
export function cleanOutline(raw: unknown): string[] {
  const out: string[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const s = line(x, 180).replace(/^[-•\d.)\s]+/, "");
    if (s.length < 8 || FIRST_PERSON.test(s) || /^["«“„']/.test(s) || out.includes(s)) continue;
    out.push(s);
  }
  return out.slice(0, 4);
}

/** Первое предложение ответа, где есть признак, — дословная цитата (до 14 слов). */
function quoteWith(texts: string[], re: RegExp | null): string | null {
  for (const t of texts) {
    for (const s of t.split(/(?<=[.!?…])\s+|\n+/)) {
      if (re && !has(s, re)) continue;
      const w = s.trim().split(/\s+/);
      // С начала предложения, если признак близко к началу; иначе — за пару слов до него.
      const at = re ? w.findIndex((_, i) => has(w.slice(i, i + 4).join(" "), re)) : 0;
      const start = at <= 8 ? 0 : at - 2;
      const q = w.slice(start, start + 14).join(" ").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (q.split(" ").length >= 2) return q;
    }
  }
  return null;
}

type Ctx = { answers: InterviewAnswer[]; lang: InterviewLang; vars: InterviewVars; m: InterviewMetrics };
const byTopic = (c: Ctx, topics: InterviewTopic[]) => c.answers.filter((a) => topics.includes(topicOf(a.qid) as InterviewTopic)).map((a) => a.transcript);
const share = (n: number, of: number) => (of ? n / of : 0);

/** Признаки, которые всегда считает код. */
function codeCheck(key: string, c: Ctx): boolean {
  const { m } = c;
  if (key === "focus") return share(m.inRange, m.answers) >= 0.7;
  if (key === "fluent") return m.answered > 0 && m.fillersPer100 < 4 && (m.wpm == null || m.wpm >= 90) && m.longPauses <= Math.ceil(m.spoken / 2);
  return false;
}

/** Признак по правилам (без ИИ): найден маркер — засчитан, цитата — фраза с ним. */
function ruleCheck(key: string, c: Ctx): { met: boolean; quote: string | null } {
  const L = c.lang;
  const texts = c.answers.map((a) => a.transcript).filter((t) => wordsOf(t).length >= 5);
  const varRe = (keys: InterviewVar[]) => {
    const vs = keys.map((k) => c.vars[k]).filter((v): v is string => Boolean(v)).map((v) => normText(v.replace(/^the /i, ""))).filter(Boolean);
    return vs.length ? matcher(vs) : null;
  };
  const by = (re: RegExp | null, from: string[] = texts, need = 1) => {
    if (!re) return { met: false, quote: null };
    const hits = from.filter((t) => has(t, re));
    return { met: hits.length >= need, quote: hits.length >= need ? quoteWith(hits, re) : null };
  };
  const half = Math.max(1, Math.ceil(texts.length / 2));
  const third = Math.max(1, Math.ceil(texts.length / 3));
  switch (key) {
    case "direct": {
      const ok = c.answers.filter((a) => wordsOf(a.transcript).length >= 5 && onTopic(a.question, a.transcript.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ")));
      return { met: ok.length >= half, quote: ok.length >= half ? quoteWith([ok[0].transcript], null) : null };
    }
    case "order": return by(LINKERS[L], texts, half);
    case "close": return by(CONCLUDE[L], texts, third);
    case "example": return by(EXAMPLE[L], texts, third);
    case "detail": {
      const hits = texts.filter((t) => /\d/.test(t));
      return { met: hits.length >= 2, quote: hits.length >= 2 ? quoteWith(hits, /\d/u) : null };
    }
    case "reflect": return by(REFLECT[L]);
    case "own": {
      const hits = texts.filter((t) => count(t, FIRST[L]) >= 3);
      return { met: hits.length >= half, quote: hits.length >= half ? quoteWith(hits, FIRST[L]) : null };
    }
    case "reason": return by(BECAUSE[L], byTopic(c, ["motivation", "intro"]));
    case "goals": return by(GOALS[L]);
    case "link": {
      const hits = texts.filter((t) => has(t, GOALS[L]) && (has(t, EXAMPLE[L]) || has(t, REFLECT[L])));
      return { met: hits.length >= 1, quote: hits.length ? quoteWith(hits, GOALS[L]) : null };
    }
    case "give": return by(GIVE[L], byTopic(c, ["future", "motivation", "achievements"]));
    case "program": {
      const uni = varRe(["uni", "scholarship"]);
      const a = by(PROGRAM[L], byTopic(c, ["why_place", "academic", "motivation"]));
      return a.met ? a : by(uni);
    }
    case "place": return by(varRe(["country", "uni"]));
    case "fit": return by(FIT[L]);
    case "field": {
      const t = byTopic(c, ["field_news"]).filter((x) => wordsOf(x).length >= 40);
      return { met: t.length >= 1, quote: t.length ? quoteWith(t, null) : null };
    }
    case "range": return { met: c.m.variety >= 0.72 && c.m.words >= 150, quote: null };
    case "accuracy": return { met: c.m.complexPer100 >= 2.5, quote: null };
    case "register": return { met: c.m.answered >= Math.ceil(c.m.answers / 2), quote: null };
  }
  return { met: false, quote: null };
}

/** Что делать, если признака нет (для «Что улучшить» без ИИ или если ИИ не дал советов). */
export const TIP: Record<string, string> = {
  direct: "Начинай с прямого ответа на вопрос — одной фразой, потом объясняй.",
  order: "Строй ответ по схеме «мысль — пример — вывод» со связками: «во-первых», «например», «поэтому».",
  close: "Заканчивай ответ выводом: что это значит для тебя и твоих планов.",
  focus: "Держи ответ в пределах 1–2 минут: 3–6 предложений, без односложных ответов и долгих монологов.",
  example: "В каждый важный ответ добавляй случай из своего опыта.",
  detail: "Добавляй цифры и названия: сколько людей, какой результат, где и когда.",
  reflect: "Говори, что ты понял или чему научился, — это показывает зрелость.",
  own: "Меньше общих фраз, больше о себе: что сделал и решил именно ты.",
  reason: "Объясни личную причину выбора: что случилось и почему это зацепило.",
  goals: "Назови конкретную цель: кем и где хочешь работать, что сделать.",
  link: "Свяжи прошлый опыт с целями: что уже сделал — и к чему это ведёт.",
  give: "Скажи, чем будешь полезен: университету, людям вокруг, Узбекистану.",
  program: "Изучи программу: назови 2–3 курса, лаборатории или возможности, которые тебе нужны.",
  place: "Узнай больше о стране и городе: язык, культура, студенческая жизнь.",
  fit: "Объясни, почему место подходит именно тебе: свяжи его возможности со своими целями.",
  field: "Следи за новостями своей сферы: одна свежая новость и своё мнение о ней.",
  range: "Расширяй словарь по своей специальности и избегай повторов одних и тех же слов.",
  accuracy: "Используй сложные предложения со связками because, although, which — и следи за временами глаголов.",
  register: "Отвечай на каждый вопрос вежливо и полно, даже если он трудный.",
  fluent: "Меньше «um» и долгих пауз: перед ответом сделай вдох и начни с главной мысли.",
};

/** Балл критерия: 1 + засчитанные признаки (их 4) → 1–5. */
export const scoreOf = (checks: { met: boolean }[]) => Math.min(5, 1 + checks.filter((x) => x.met).length);
export const LEVELS: [number, string][] = [[4.3, "Сильное интервью"], [3.5, "Уверенно"], [2.5, "Есть основа"], [0, "Нужна подготовка"]];
export const levelOf = (overall: number) => LEVELS.find(([floor]) => overall >= floor)?.[1] ?? "Нужна подготовка";

/** Потолки, которые ИИ не обходит: почти нет ответов — низкий балл. */
export function caps(m: InterviewMetrics): number {
  if (m.words < 100) return 2;
  if (m.answered < Math.ceil(m.answers / 2)) return 3;
  return 5;
}

/** Разбор ответа по правилам: длина, пример, ответ на вопрос. */
function ruleNote(a: InterviewAnswer, lang: InterviewLang): string {
  const n = wordsOf(a.transcript).length;
  if (n < 5) return "Ответа почти нет. На интервью лучше сказать хотя бы 3–4 предложения, даже если вопрос трудный.";
  if (n < SHORT_WORDS) return `Слишком коротко: ${n} слов. Добавь пример из своего опыта и вывод.`;
  if (n > LONG_WORDS) return `Длинно: ${n} слов. Начни с главного и сократи детали — интервьюер может потерять мысль.`;
  if (!onTopic(a.question, a.transcript)) return "Не видно прямого ответа на вопрос — начни с него, а потом объясняй.";
  if (!(has(a.transcript, EXAMPLE[lang]) || /\d/.test(a.transcript))) return "По теме, но без конкретного примера: назови случай, проект или результат.";
  return "Ответ по теме и с примером. Проверь, есть ли в конце вывод, — и ответ станет законченным.";
}

/**
 * Итог интервью. ai — признаки и разбор от ИИ (если есть): засчитываются только признаки с цитатой, которая
 * дословно есть в ответах. Без ИИ — те же признаки по правилам. Баллы 1–5, итог и уровень считает код.
 */
export function interviewResult(answers: InterviewAnswer[], lang: InterviewLang, vars: InterviewVars, ai: AiInterview | null): InterviewResult {
  const m = interviewMetrics(answers, lang);
  const c: Ctx = { answers, lang, vars, m };
  const texts = answers.map((a) => a.transcript);
  const cap = caps(m);
  const notes: string[] = [];
  let rejected = 0;
  const aiChecks = Array.isArray(ai?.checks) ? ai.checks : null;
  const given = new Map<string, { met: boolean; quote?: string | null }>();
  for (const x of aiChecks ?? []) if (x && typeof x.key === "string" && !given.has(x.key)) given.set(x.key, x);

  const criteria: CriterionResult[] = CRITERIA.map((def) => {
    if (def.key === "language" && lang !== "en") return { key: def.key, name: def.name, score: null, checks: [] };
    const checks = def.checks.map((ch): CheckResult => {
      if (!ch.ai) return { key: ch.key, label: ch.label, met: codeCheck(ch.key, c), quote: null };
      if (!aiChecks) {
        const r = ruleCheck(ch.key, c);
        return { key: ch.key, label: ch.label, met: r.met, quote: r.quote && quoteFound(r.quote, texts) ? r.quote : null };
      }
      const g = given.get(`${def.key}.${ch.key}`);
      const q = g?.quote ? line(g.quote, 200).replace(/^[«"“„']+|[»"”']+$/g, "") : "";
      const ok = Boolean(g?.met) && Boolean(q) && quoteFound(q, texts);
      if (g?.met && !ok) rejected++;
      return { key: ch.key, label: ch.label, met: ok, quote: ok ? q : null };
    });
    return { key: def.key, name: def.name, score: Math.min(cap, scoreOf(checks)), checks };
  });

  const scored = criteria.map((x) => x.score).filter((x): x is number => x != null);
  const overall = scored.length ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10 : 1;

  const fromAi = new Map<number, { note: string; outline: string[] }>();
  for (const x of ai?.answers ?? []) {
    const i = Math.round(Number(x?.index));
    if (Number.isInteger(i) && i >= 0 && i < answers.length && !fromAi.has(i)) fromAi.set(i, { note: line(x.note), outline: cleanOutline(x.outline) });
  }
  const feedback: AnswerFeedback[] = answers.map((a, i) => {
    const f = fromAi.get(i);
    const tpl = OUTLINE[topicOf(a.qid) ?? "intro"];
    const outlineAi = Boolean(f && f.outline.length >= 2);
    return { qid: a.qid, note: f?.note || ruleNote(a, lang), outline: outlineAi ? f!.outline : tpl, noteAi: Boolean(f?.note), outlineAi };
  });

  if (!aiChecks) notes.push("Оценка по правилам: код искал признаки по словам и примерам — грубее, чем разбор ИИ.");
  if (rejected) notes.push(`Не засчитано признаков без точной цитаты из твоих ответов: ${rejected}.`);
  if (cap < 5) notes.push(m.words < 100 ? "Ответов очень мало — баллы ограничены двумя из пяти." : "Больше половины вопросов без ответа — баллы ограничены тремя из пяти.");
  if (m.typed && lang === "en") notes.push("Часть ответов напечатана: темп и паузы по ним не оценивались.");
  if (lang !== "en") notes.push("Интервью не на английском: критерий «Английский» не оценивается.");
  notes.push("Это тренировка: баллы показывают, как звучат ответы, и не говорят о шансах поступления.");

  const lines = (v: unknown, n: number) => (Array.isArray(v) ? v.map((x) => line(x)).filter(Boolean) : []).slice(0, n);
  // Без ИИ (или ИИ промолчал): сильное — засчитанные признаки, что улучшить — первые незасчитанные слабых критериев.
  const byScore = [...criteria].filter((x) => x.score != null).sort((a, b) => a.score! - b.score!);
  const ownStrengths = byScore.slice().reverse().flatMap((x) => x.checks.filter((k) => k.met).slice(0, 1).map((k) => k.label)).slice(0, 3);
  const ownImprove = byScore.flatMap((x) => x.checks.filter((k) => !k.met).slice(0, 1).map((k) => TIP[k.key])).filter(Boolean).slice(0, 4);
  const strengths = lines(ai?.strengths, 3);
  const improve = lines(ai?.improve, 4);
  const aiTips = strengths.length + improve.length > 0;
  return {
    overall, level: levelOf(overall), criteria, answers: feedback,
    strengths: aiTips ? strengths : ownStrengths, improve: aiTips ? improve : ownImprove, tipsFrom: aiTips ? "ai" : "code",
    metrics: m, source: aiChecks ? "ai" : "rules", notes,
  };
}
