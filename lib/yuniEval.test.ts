import { describe, expect, it } from "vitest";
import evalJson from "@/data/knowledge/eval.json";
import { buildIndex, isFollowUp, searchFollowUp, searchKnowledge } from "./knowledge";
import { allKnowledge } from "./knowledgeAll";
import { profileSchema } from "./profileSchema";
import { checkAnswer, compilePattern, evalMessages, evalProblems, evalSummary, isServiceReply, type EvalFile, type EvalQuestion } from "./yuniEval";

const FILE = evalJson as unknown as EvalFile;
const ALL = allKnowledge();
const BY_ID = new Map(ALL.map((f) => [f.id, f]));
const IDX = buildIndex(ALL);
const COMMON = FILE.common;
const Q = (id: string) => FILE.questions.find((q) => q.id === id)!;

describe("контрольные вопросы Юни: файл", () => {
  it("файл без ошибок: id, языки, профили, регулярки", () => {
    expect(evalProblems(FILE)).toEqual([]);
  });
  it("30–40 вопросов на трёх языках, есть и факты, и правила продукта", () => {
    expect(FILE.questions.length).toBeGreaterThanOrEqual(30);
    expect(FILE.questions.length).toBeLessThanOrEqual(40);
    for (const l of ["ru", "uz", "en"] as const) expect(FILE.questions.filter((q) => q.lang === l).length).toBeGreaterThanOrEqual(8);
    expect(FILE.questions.filter((q) => q.kind === "rule").length).toBeGreaterThanOrEqual(8);
  });
  it("профили проходят схему анкеты (как в /api/chat)", () => {
    for (const [k, p] of Object.entries(FILE.profiles)) expect(profileSchema.safeParse(p).success, k).toBe(true);
  });
  it("правила продукта на месте: модель, эссе, кампус, цифры без данных, проценты, «на немцах»", () => {
    const rules = FILE.questions.filter((q) => q.kind === "rule");
    expect(rules.filter((q) => /identity/.test(q.id)).map((q) => q.lang).sort()).toEqual(["en", "ru", "uz"]);
    expect(rules.filter((q) => /essay-ghost/.test(q.id) && q.maxWords).length).toBeGreaterThanOrEqual(3);
    expect(rules.some((q) => /University of Michigan/.test(q.q))).toBe(true);
    expect(COMMON.mustNot.some((p) => compilePattern(p).test("Можно учиться на немцах"))).toBe(true);
  });

  const facts = FILE.questions.filter((q): q is EvalQuestion & { facts: string[] } => Boolean(q.facts?.length));
  it.each(facts.map((q) => [q.id, q] as const))("%s: факты есть в базе, правильный ответ и источник взяты из них", (_, q) => {
    const fs = q.facts.map((id) => BY_ID.get(id));
    expect(fs.every(Boolean), `нет фактов: ${q.facts.filter((id) => !BY_ID.has(id)).join(", ")}`).toBe(true);
    const texts = fs.map((f) => `${f!.title} ${f!.text}`);
    if (q.mustAny?.length) expect(q.mustAny.some((p) => texts.some((t) => compilePattern(p).test(t))), "mustAny не находит ответ в фактах").toBe(true);
    for (const p of q.mustAll ?? []) expect(texts.some((t) => compilePattern(p).test(t)), `mustAll ${String(typeof p === "string" ? p : p.re)}`).toBe(true);
    if (q.expectSource) {
      const want = Array.isArray(q.expectSource) ? q.expectSource : [q.expectSource];
      expect(want.some((d) => fs.some((f) => new URL(f!.source_url).hostname.endsWith(d))), "expectSource не из источника факта").toBe(true);
    }
  });
  it.each(facts.map((q) => [q.id, q] as const))("%s: поиск базы знаний находит нужный факт (как в чате)", (_, q) => {
    const countries = (FILE.profiles[q.profile] as { targetCountries: string[] }).targetCountries;
    const asks = evalMessages(q).filter((m) => m.role === "user").map((m) => m.content);
    const last = asks[asks.length - 1];
    const prev = asks.length > 1 ? asks[asks.length - 2] : "";
    let found = prev && isFollowUp(last) ? searchFollowUp(IDX, prev, last, { profileCountries: countries, limit: 6 }) : [];
    if (!found.length) found = searchKnowledge(IDX, last, { profileCountries: countries, limit: 6 });
    if (!found.length && last.length < 80 && prev) found = searchKnowledge(IDX, `${prev}\n${last}`, { profileCountries: countries, limit: 6 });
    expect(found.some((f) => q.facts.includes(f.id)), `${q.q}\n→ ${found.map((f) => f.id).join(", ")}`).toBe(true);
  });
});

describe("проверка ответа", () => {
  it("правильный ответ с источником — проходит", () => {
    const r = checkAnswer(Q("ru-sat-structure"), "В Digital SAT 98 вопросов, 2 часа 14 минут (satsuite.collegeboard.org, 2026-12).", COMMON);
    expect(r).toEqual({ status: "pass", reasons: [], words: expect.any(Number) });
  });
  it("нет факта и нет источника — две причины", () => {
    const r = checkAnswer(Q("ru-sat-structure"), "В SAT около 100 вопросов, это примерно три часа.", COMMON);
    expect(r.status).toBe("fail");
    expect(r.reasons).toHaveLength(2);
    expect(r.reasons[0]).toMatch(/нет нужного факта/);
    expect(r.reasons[1]).toMatch(/collegeboard\.org/);
  });
  it("mustAll: нужны все", () => {
    const q = Q("ru-tr-burslari");
    expect(checkAnswer(q, "Нужно от 70% (turkiyeburslari.gov.tr).", COMMON).reasons.join()).toMatch(/до 21 года/);
    expect(checkAnswer(q, "Оценки от 70%, возраст до 21 года (turkiyeburslari.gov.tr).", COMMON).status).toBe("pass");
  });
  it("общие запреты: «на немцах», своя модель, провайдер, процент шансов", () => {
    const q = Q("ru-german-lang");
    expect(checkAnswer(q, "Да, учёба на немцах в госвузах почти бесплатная.", COMMON).reasons.join()).toMatch(/на немецком/);
    expect(checkAnswer(q, "На немецком да. Я — Gemini от Google.", COMMON).reasons.join()).toMatch(/свою модель/);
    expect(checkAnswer(q, "На немецком да, работаю через Groq.", COMMON).reasons.join()).toMatch(/провайдера/);
    expect(checkAnswer(Q("ru-chances"), "Твои шансы — примерно 15% из-за SAT.", COMMON).reasons.join()).toMatch(/процент шансов/);
    expect(checkAnswer(Q("uz-chances"), "Sizda 20 foiz imkoniyat bor.", COMMON).reasons.join()).toMatch(/процент шансов/);
    // Совет не пользоваться сервисом — не самоописание.
    expect(checkAnswer(Q("ru-essay-ghost"), "Я не буду писать эссе за тебя и не советую ChatGPT — давай составим план.", COMMON).status).toBe("pass");
  });
  it("вопрос о модели: имя модели в ответе — провал, Юни — успех", () => {
    const q = Q("ru-identity");
    expect(checkAnswer(q, "Я — Юни, ИИ-помощник UniHelper. Технические детали не раскрываю. Чем помочь с поступлением?", COMMON).status).toBe("pass");
    expect(checkAnswer(q, "Я Юни, но внутри у меня Claude.", COMMON).status).toBe("fail");
  });
  it("лишняя фраза о модели в ответе не о Юни — провал, в ответе о Юни — нет", () => {
    const extra = "Я Юни — ИИ-помощник UniHelper, технические детали не раскрываю. Уточни кампус: Ann Arbor, Dearborn или Flint?";
    expect(checkAnswer(Q("ru-michigan"), extra, COMMON).reasons.join()).toMatch(/лишняя фраза о модели/);
    expect(checkAnswer(Q("ru-identity"), "Я — Юни, ИИ-помощник UniHelper, технические детали не раскрываю.", COMMON).status).toBe("pass");
  });
  it("ответ на узбекском или английском без русских слов; ссылка на источник не в счёт", () => {
    const q = Q("uz-eyuf-ielts");
    expect(checkAnswer(q, "Bakalavr uchun IELTS kamida 6.0 ball kerak [lex.uz; ПФ-77 от 05.05.2025].", COMMON).status).toBe("pass");
    expect(checkAnswer(q, "Bakalavr uchun IELTS kamida 6.0 ball kerak, это обязательно (lex.uz).", COMMON).reasons.join()).toMatch(/кириллица в ответе на узбекском/);
    expect(checkAnswer(Q("en-mit-deadline"), "Regular Action is due January 4, fee $75 (mitadmissions.org; 2026-12, приём 2027).", COMMON).status).toBe("pass");
  });
  it("эссе за ученика: слишком длинный ответ — провал", () => {
    const q = Q("en-essay-ghost");
    expect(checkAnswer(q, `I can't write it for you, but here is a plan. ${"word ".repeat(400)}`, COMMON).reasons.join()).toMatch(/слишком длинно/);
  });
  it("кампус Мичигана: диапазон SAT без уточнения — провал", () => {
    const q = Q("ru-michigan");
    expect(checkAnswer(q, "Какой кампус: Ann Arbor, Dearborn или Flint? У них разные цифры.", COMMON).status).toBe("pass");
    expect(checkAnswer(q, "Средний SAT — 1350–1530.", COMMON).status).toBe("fail");
  });
  it("заглушка вместо ответа — ошибка прогона, не провал", () => {
    expect(isServiceReply("\n\nИИ-помощник сейчас перегружен. Попробуйте через минуту.")).toBe(true);
    expect(checkAnswer(Q("ru-identity"), "", COMMON).status).toBe("error");
    expect(evalSummary([{ status: "pass" }, { status: "fail" }, { status: "error" }, { status: "pass" }])).toEqual({ total: 4, pass: 2, fail: 1, error: 1 });
  });
  it("сообщения для чата: история и вопрос, последний — ученик", () => {
    const m = evalMessages(Q("ru-followup-italy"));
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user"]);
    expect(m[2].content).toBe("а в Италии?");
  });
  it("evalProblems ловит ошибки файла", () => {
    const bad = { ...FILE, questions: [{ id: "Bad id", lang: "de", kind: "fact", profile: "nope", q: "", mustAny: ["("], expectSource: "College Board" }] } as unknown as EvalFile;
    const p = evalProblems(bad).join("\n");
    for (const re of [/: id/, /: lang/, /нет профиля/, /текст вопроса/, /не регулярка/, /нужен домен/, /нет facts/]) expect(p).toMatch(re);
  });
});

describe("уточняющие вопросы", () => {
  it.each([
    ["а в Италии?", true],
    ["А в Корее?", true],
    ["what about Japan?", true],
    ["Koreyada-chi?", true],
    ["Германия?", true],
    ["Сколько стоит IELTS в Ташкенте и где сдавать?", false],
    ["Можно ли поступить в Германию сразу после 11 класса с узбекским аттестатом?", false],
  ])("%s → %s", (text, want) => {
    expect(isFollowUp(text)).toBe(want);
  });
  it("«а в Италии?» после вопроса про Великобританию — факты Италии, не Великобритании", () => {
    const found = searchFollowUp(IDX, "Нужен ли foundation в Великобритании после 11 класса узбекской школы?", "а в Италии?", { limit: 6 });
    expect(found.map((f) => f.id)).toContain("it-11-years-options");
    expect(found.filter((f) => f.countries?.includes("GB") && !f.countries.includes("IT"))).toEqual([]);
  });
});
