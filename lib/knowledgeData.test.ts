import { describe, expect, it } from "vitest";
import { buildIndex, factProblems, searchKnowledge } from "./knowledge";
import { allKnowledge } from "./knowledgeAll";

const ALL = allKnowledge();
const IDX = buildIndex(ALL);
const top = (q: string, n = 3, o = {}) => searchKnowledge(IDX, q, { limit: n, ...o }).map((f) => f.id);

describe("база знаний Юни: данные", () => {
  it("сотни фактов, у каждого — https-источник, заголовок и текст", () => {
    expect(ALL.length).toBeGreaterThan(500);
    const bad = ALL.map((f) => ({ id: f.id, p: factProblems(f) })).filter((x) => x.p.length);
    expect(bad).toEqual([]);
  });
  it("id не повторяются", () => {
    const ids = ALL.map((f) => f.id);
    expect(ids.length - new Set(ids).size).toBe(0);
  });
  it("у фактов исследования есть дословная цитата", () => {
    const research = ALL.filter((f) => !f.id.startsWith("sch-") && !f.id.startsWith("cf-"));
    expect(research.length).toBeGreaterThan(400);
    expect(research.filter((f) => !f.excerpt?.trim()).map((f) => f.id)).toEqual([]);
  });
});

describe("база знаний Юни: типичные вопросы", () => {
  const cases: [string, RegExp][] = [
    ["Можно ли поступить в Германию сразу после 11 класса?", /kmk|studienkolleg|cf-de-(school|foundation)/],
    ["Сколько модулей и вопросов в Digital SAT?", /sat-structure|sat-rw|sat-math/],
    ["как округляется overall band в IELTS", /ielts-overall-rounding|ielts-band/],
    ["Какие темы эссе в Common App в этом году?", /commonapp-prompt|us-common-app-essay/],
    ["UCAS personal statement сколько символов", /ucas-personal-statement|gb-ucas-personal/],
    ["Нужен ли foundation year в Великобритании после узбекской школы?", /gb-|cf-gb/],
    ["Как поставить апостиль на аттестат?", /apostille/],
    ["Что такое Эл-юрт умиди и какие условия?", /eyuf|el-yurt|elyurt/],
    ["IELTS освобождает от экзамена по английскому при поступлении в вузы Узбекистана?", /uz-(decree395|admission|cert)/],
    ["need-blind для иностранцев — какие вузы США?", /need-blind|need-blind|mit|yale|princeton/],
    ["Stipendium Hungaricum дедлайн 2027", /hungaricum|hu-sh/],
    ["Koreyada GKS granti shartlari qanday?", /gks/],
    ["Сколько стоит Studienkolleg в Германии?", /de-(stk|tudias|sachsen|hh|kit|lmu)/],
    ["Нужен ли APS для поступления в Германию из Узбекистана?", /de-aps/],
    ["Какой уровень немецкого нужен для Studienkolleg?", /de-(kmk-stk-german|tub-stk-b2|hh-stk|bay-stk|lmu-stk|kit-stk-b1)/],
  ];
  it.each(cases)("%s", (q, re) => {
    const ids = top(q, 4);
    expect(ids.some((id) => re.test(id)), `${q}\n→ ${ids.join(", ")}`).toBe(true);
  });
  it("не по теме — пусто", () => {
    expect(top("реши уравнение 3x-7=11")).toEqual([]);
    expect(top("привет! как дела?")).toEqual([]);
  });
});
