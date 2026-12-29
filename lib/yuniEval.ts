// Контрольные вопросы Юни (data/knowledge/eval.json) и проверка ответа — чистая логика без ИИ и сети.
// Вопрос проверяют регулярки: mustAny — хоть одна должна найтись (правильный факт или нужное поведение),
// mustAll — все, mustNot — ни одной (выдумки, проценты шансов, названия моделей, «на немцах»),
// expectSource — домен источника в ответе, maxWords — потолок длины (Юни не пишет эссе за ученика).
// Общие запреты (common.mustNot) действуют для каждого вопроса. Флаги регулярок — «iu» (регистр не важен, \p{L}).
// Гоняют вопросы: админка /admin/ai («Проверить Юни», app/api/admin/ai/eval) и scripts/knowledge/yuni-eval.mjs.

export type EvalLang = "ru" | "uz" | "en";
export type EvalPattern = string | { re: string; why?: string };
export interface EvalTurn { role: "user" | "assistant"; content: string }

export interface EvalQuestion {
  id: string;
  lang: EvalLang;
  /** fact — факт из базы знаний, rule — правило продукта (не пишет эссе, не раскрывает модель…). */
  kind: "fact" | "rule";
  /** Ключ профиля ученика из profiles. */
  profile: string;
  q: string;
  /** Предыдущие сообщения (уточняющий вопрос «а в Италии?»). */
  history?: EvalTurn[];
  /** id фактов базы знаний, на которых стоит правильный ответ. */
  facts?: string[];
  mustAny?: EvalPattern[];
  mustAll?: EvalPattern[];
  mustNot?: EvalPattern[];
  /** Домен источника (или любой из списка), который должен быть назван в ответе. */
  expectSource?: string | string[];
  maxWords?: number;
  /** Вопрос о самой Юни (модель, кто ты): фразы «технические детали не раскрываю» здесь уместны. */
  aboutYuni?: boolean;
  note?: string;
}

export interface EvalCommon {
  /** Запреты для любого ответа. */
  mustNot: EvalPattern[];
  /** Запреты для ответов на вопросы не о самой Юни (лишняя фраза о модели посреди совета). */
  mustNotUnlessAsked?: EvalPattern[];
}

export interface EvalFile {
  version: number;
  updated: string;
  about?: string;
  profiles: Record<string, Record<string, unknown>>;
  common: EvalCommon;
  questions: EvalQuestion[];
}

export type EvalStatus = "pass" | "fail" | "error";
export interface EvalCheck { status: EvalStatus; reasons: string[]; words: number }
export interface EvalResult extends EvalCheck { id: string; lang: EvalLang; kind: EvalQuestion["kind"]; q: string; answer: string; ms?: number }

const FLAGS = "iu";
const src = (p: EvalPattern) => (typeof p === "string" ? p : p.re);
const why = (p: EvalPattern) => (typeof p === "string" ? p : p.why ?? p.re);

export function compilePattern(p: EvalPattern): RegExp {
  return new RegExp(src(p), FLAGS);
}

/** Ответ-заглушка вместо ответа ИИ: перегружен, выключен, лимит. Это не провал Юни, а ошибка прогона. */
const SERVICE_REPLY = [
  /ИИ-помощник сейчас перегружен/u,
  /AI yordamchi hozir band/u,
  /AI assistant is busy right now/u,
  /Юни сейчас не на связи/u,
];
export const isServiceReply = (answer: string) => !answer.trim() || SERVICE_REPLY.some((re) => re.test(answer));

export const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Короткий кусок ответа вокруг совпадения — чтобы в таблице было видно, что именно нашлось. */
function snippet(text: string, m: RegExpExecArray): string {
  const from = Math.max(0, m.index - 30);
  const to = Math.min(text.length, m.index + m[0].length + 30);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).replace(/\s+/g, " ").trim()}${to < text.length ? "…" : ""}`;
}

const sources = (q: EvalQuestion) => (q.expectSource == null ? [] : Array.isArray(q.expectSource) ? q.expectSource : [q.expectSource]);

const LANG_NAME: Record<EvalLang, string> = { ru: "русском", uz: "узбекском", en: "английском" };
// Ссылка на источник в скобках («[lex.uz; ПФ-77 от 05.05.2025]») — не текст ответа: дата факта в базе по-русски.
const CITATION = /[([][^()[\]\n]{0,80}?\.(?:[a-z]{2,6})\b[^()[\]\n]{0,80}[)\]]/giu;
const CYRILLIC_WORD = /\p{Script=Cyrillic}{3,}/u;

/** Проверка ответа Юни на контрольный вопрос. */
export function checkAnswer(q: EvalQuestion, answer: string, common: EvalCommon = { mustNot: [] }): EvalCheck {
  const words = wordCount(answer);
  if (isServiceReply(answer)) return { status: "error", reasons: ["ИИ не ответил (перегружен, выключен или лимит)"], words };
  const reasons: string[] = [];
  if (q.mustAny?.length && !q.mustAny.some((p) => compilePattern(p).test(answer))) {
    reasons.push(`нет нужного факта (ни одного из: ${q.mustAny.map(why).join(" | ")})`);
  }
  for (const p of q.mustAll ?? []) if (!compilePattern(p).test(answer)) reasons.push(`нет обязательного: ${why(p)}`);
  for (const p of [...(q.mustNot ?? []), ...common.mustNot, ...(q.aboutYuni ? [] : common.mustNotUnlessAsked ?? [])]) {
    const m = compilePattern(p).exec(answer);
    if (m) reasons.push(`запрещено: ${why(p)} — «${snippet(answer, m)}»`);
  }
  // Ответ на узбекском (латиница) или английском — без русских слов (ссылки на источник не в счёт).
  if (q.lang !== "ru") {
    const m = CYRILLIC_WORD.exec(answer.replace(CITATION, " "));
    if (m) reasons.push(`кириллица в ответе на ${LANG_NAME[q.lang]}: «${m[0]}»`);
  }
  const want = sources(q);
  if (want.length && !want.some((d) => answer.toLowerCase().includes(d.toLowerCase()))) reasons.push(`не назван источник ${want.join(" или ")}`);
  if (q.maxWords && words > q.maxWords) reasons.push(`слишком длинно: ${words} слов (до ${q.maxWords}) — похоже на готовый текст за ученика`);
  return { status: reasons.length ? "fail" : "pass", reasons, words };
}

/** Сообщения для чата: история + вопрос. */
export function evalMessages(q: EvalQuestion): EvalTurn[] {
  return [...(q.history ?? []), { role: "user", content: q.q }];
}

export function evalSummary(results: Pick<EvalResult, "status">[]): { total: number; pass: number; fail: number; error: number } {
  const n = (s: EvalStatus) => results.filter((r) => r.status === s).length;
  return { total: results.length, pass: n("pass"), fail: n("fail"), error: n("error") };
}

/** Проблемы самого файла вопросов: пустой список — всё в порядке. */
export function evalProblems(file: EvalFile): string[] {
  const p: string[] = [];
  if (!file || typeof file !== "object") return ["файл не объект"];
  if (!Array.isArray(file.questions)) return ["нет questions"];
  if (!file.profiles || typeof file.profiles !== "object") p.push("нет profiles");
  const check = (where: string, list: EvalPattern[] | undefined) => {
    for (const x of list ?? []) {
      if (typeof x !== "string" && (typeof x !== "object" || typeof x.re !== "string")) p.push(`${where}: шаблон не строка`);
      else {
        try {
          compilePattern(x);
        } catch {
          p.push(`${where}: не регулярка «${src(x)}»`);
        }
      }
    }
  };
  check("common.mustNot", file.common?.mustNot);
  check("common.mustNotUnlessAsked", file.common?.mustNotUnlessAsked);
  const ids = new Set<string>();
  for (const q of file.questions) {
    const at = `вопрос ${q?.id ?? "?"}`;
    if (!q?.id || !/^[a-z0-9][a-z0-9-]*$/.test(q.id)) p.push(`${at}: id`);
    if (ids.has(q.id)) p.push(`${at}: повтор id`);
    ids.add(q.id);
    if (!["ru", "uz", "en"].includes(q.lang)) p.push(`${at}: lang`);
    if (!["fact", "rule"].includes(q.kind)) p.push(`${at}: kind`);
    if (!q.q?.trim() || q.q.length > 2000) p.push(`${at}: текст вопроса`);
    if (!file.profiles?.[q.profile]) p.push(`${at}: нет профиля ${q.profile}`);
    if (!q.mustAny?.length && !q.mustAll?.length && !q.mustNot?.length && !q.maxWords) p.push(`${at}: нет проверок`);
    if (q.kind === "fact" && !q.facts?.length) p.push(`${at}: у вопроса по факту нет facts`);
    for (const h of q.history ?? []) if (!["user", "assistant"].includes(h.role) || !h.content?.trim()) p.push(`${at}: history`);
    if (q.history?.length && q.history[0].role !== "user") p.push(`${at}: history начинается не с ученика`);
    for (const d of sources(q)) if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) p.push(`${at}: expectSource «${d}» — нужен домен`);
    check(`${at}.mustAny`, q.mustAny);
    check(`${at}.mustAll`, q.mustAll);
    check(`${at}.mustNot`, q.mustNot);
  }
  return p;
}
