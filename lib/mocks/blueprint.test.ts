import { describe, expect, it } from "vitest";
import { rng } from "./bank/satMath";
import { DOMAIN_SHARE, RW_DOMAIN_ORDER, RW_SKILL_ORDER, domainTargets, orderModule, planCells } from "./blueprint";
import { baseOf, buildSatModule1, buildSatModule2, buildSatTopic, getQuestion, satPool } from "./engine";
import type { Difficulty, Question } from "./types";

const qs = (ids: string[]) => ids.map((id) => getQuestion(id)!);
const count = (list: Question[]) => list.reduce<Record<string, number>>((m, q) => ((m[q.domain] = (m[q.domain] ?? 0) + 1), m), {});

describe("доли доменов (sat-rw-domains, sat-math-domains)", () => {
  it("RW 27 вопросов: CS 8, II 7, SEC 7, EOI 5; Math 22: 8, 8, 3, 3", () => {
    expect(domainTargets(27, DOMAIN_SHARE.rw, RW_DOMAIN_ORDER)).toEqual({
      "Craft and Structure": 8, "Information and Ideas": 7, "Standard English Conventions": 7, "Expression of Ideas": 5,
    });
    expect(domainTargets(22, DOMAIN_SHARE.math, Object.keys(DOMAIN_SHARE.math))).toEqual({
      Algebra: 8, "Advanced Math": 8, "Problem-Solving and Data Analysis": 3, "Geometry and Trigonometry": 3,
    });
  });
  it("домена нет в банке — его доля делится между остальными; сумма всегда = числу вопросов", () => {
    const t = domainTargets(22, DOMAIN_SHARE.math, ["Algebra", "Advanced Math"]);
    expect(t).toEqual({ Algebra: 11, "Advanced Math": 11 });
    for (const n of [1, 5, 10, 27, 54]) {
      expect(Object.values(domainTargets(n, DOMAIN_SHARE.rw, RW_DOMAIN_ORDER)).reduce((a, b) => a + b, 0)).toBe(n);
    }
    expect(domainTargets(10, DOMAIN_SHARE.rw, [])).toEqual({});
  });
});

describe("план «домен × сложность»", () => {
  const big = () => ({ fresh: 20, seen: 0, repeat: 0 });
  it("при достатке банка — точно по сложности и по доменам, сложность внутри домена распределена", () => {
    const plan = planCells({ 1: 7, 2: 8, 3: 7 }, { A: 8, B: 8, C: 3, D: 3 }, big);
    const col = (d: Difficulty) => Object.values(plan).reduce((s, r) => s + r[d], 0);
    expect([col(1), col(2), col(3)]).toEqual([7, 8, 7]);
    expect(Object.fromEntries(Object.entries(plan).map(([k, r]) => [k, r[1] + r[2] + r[3]]))).toEqual({ A: 8, B: 8, C: 3, D: 3 });
    // Ни один домен не набран одной сложностью.
    for (const D of ["A", "B"]) expect(Math.max(plan[D][1], plan[D][2], plan[D][3])).toBeLessThanOrEqual(4);
  });
  it("нехватка в домене: сложность модуля важнее доли домена, ёмкость клеток не превышается", () => {
    // В домене A нет трудных вопросов: трудные добираются из других доменов.
    const cap = (D: string, d: Difficulty) => (D === "A" && d === 3 ? { fresh: 0, seen: 0, repeat: 0 } : { fresh: 3, seen: 2, repeat: 4 });
    const plan = planCells({ 1: 0, 2: 9, 3: 13 }, { A: 8, B: 8, C: 3, D: 3 }, cap);
    expect(plan.A[3]).toBe(0);
    expect(Object.values(plan).reduce((s, r) => s + r[3], 0)).toBe(13);
    expect(Object.values(plan).reduce((s, r) => s + r[2], 0)).toBe(9);
    for (const r of Object.values(plan)) for (const d of [2, 3] as const) expect(r[d]).toBeLessThanOrEqual(9);
  });
  it("новые шаблоны важнее виденных, виденные — важнее повтора", () => {
    const plan = planCells({ 1: 0, 2: 4, 3: 0 }, { A: 2, B: 2 }, (D) => (D === "A" ? { fresh: 1, seen: 1, repeat: 5 } : { fresh: 4, seen: 0, repeat: 0 }));
    // Доли доменов соблюдены, A берёт новый и виденный шаблон, а не повтор.
    expect(plan.A[2]).toBe(2);
    expect(plan.B[2]).toBe(2);
  });
});

describe("порядок вопросов как в Bluebook (sat-rw-order, sat-math-order)", () => {
  const q = (domain: string, skill: string, difficulty: Difficulty) => ({ domain, skill, difficulty });
  it("RW: блоки CS → II → SEC → EOI, внутри — по навыку и от лёгкого к трудному, SEC — только по сложности", () => {
    const input = [
      q("Expression of Ideas", "Rhetorical Synthesis", 1), q("Standard English Conventions", "Boundaries", 3),
      q("Information and Ideas", "Inferences", 1), q("Craft and Structure", "Cross-Text Connections", 1),
      q("Craft and Structure", "Words in Context", 3), q("Standard English Conventions", "Form, Structure, and Sense", 1),
      q("Expression of Ideas", "Transitions", 3), q("Craft and Structure", "Words in Context", 1),
      q("Information and Ideas", "Central Ideas and Details", 2), q("Standard English Conventions", "Boundaries", 2),
    ];
    const out = orderModule(input, "rw").map((x) => `${x.skill}/${x.difficulty}`);
    expect(out).toEqual([
      "Words in Context/1", "Words in Context/3", "Cross-Text Connections/1",
      "Central Ideas and Details/2", "Inferences/1",
      "Form, Structure, and Sense/1", "Boundaries/2", "Boundaries/3",
      "Transitions/3", "Rhetorical Synthesis/1",
    ]);
  });
  it("Math: от лёгкого к трудному", () => {
    const out = orderModule([q("Algebra", "a", 3), q("Algebra", "b", 1), q("Advanced Math", "c", 2), q("Algebra", "d", 1)], "math");
    expect(out.map((x) => x.difficulty)).toEqual([1, 1, 2, 3]);
  });
});

/** Проверка порядка настоящего модуля RW. */
function rwOrderOk(list: Question[]) {
  const dom = list.map((x) => RW_DOMAIN_ORDER.indexOf(x.domain));
  expect(dom.every((d, i) => i === 0 || d >= dom[i - 1])).toBe(true);
  for (const D of RW_DOMAIN_ORDER) {
    const block = list.filter((x) => x.domain === D);
    if (D === "Standard English Conventions") {
      expect(block.every((x, i) => i === 0 || x.difficulty >= block[i - 1].difficulty)).toBe(true);
      continue;
    }
    const rank = (x: Question) => RW_SKILL_ORDER[D].indexOf(x.skill);
    for (let i = 1; i < block.length; i++) {
      expect(rank(block[i])).toBeGreaterThanOrEqual(rank(block[i - 1]));
      if (rank(block[i]) === rank(block[i - 1])) expect(block[i].difficulty).toBeGreaterThanOrEqual(block[i - 1].difficulty);
    }
  }
}

describe("модули SAT по долям доменов и в порядке Bluebook", () => {
  it("модуль 1 и модуль 2 Math: 8 / 8 / 3 / 3 и от лёгкого к трудному", () => {
    for (let k = 1; k <= 12; k++) {
      const m1 = buildSatModule1("math", new Set(), rng(k * 31));
      for (const ids of [m1, buildSatModule2("math", "hard", new Set(m1), new Set(), rng(k)), buildSatModule2("math", "easy", new Set(m1), new Set(), rng(k))]) {
        const list = qs(ids);
        expect(count(list)).toEqual({ Algebra: 8, "Advanced Math": 8, "Problem-Solving and Data Analysis": 3, "Geometry and Trigonometry": 3 });
        expect(list.every((x, i) => i === 0 || x.difficulty >= list[i - 1].difficulty)).toBe(true);
      }
    }
  });
  it("модуль 1 и сложный модуль 2 RW: 8 / 7 / 7 / 5 и блоки в порядке Bluebook; лёгкий — в том же порядке", () => {
    for (let k = 1; k <= 12; k++) {
      const m1 = buildSatModule1("rw", new Set(), rng(k * 37));
      const hard = buildSatModule2("rw", "hard", new Set(m1), new Set(), rng(k));
      const easy = buildSatModule2("rw", "easy", new Set(m1), new Set(), rng(k));
      for (const ids of [m1, hard]) {
        expect(count(qs(ids))).toEqual({ "Craft and Structure": 8, "Information and Ideas": 7, "Standard English Conventions": 7, "Expression of Ideas": 5 });
      }
      for (const ids of [m1, hard, easy]) {
        expect(ids).toHaveLength(27);
        rwOrderOk(qs(ids));
      }
    }
  });
  it("модуль 2 не повторяет вопрос банка из модуля 1 с перемешанными вариантами", () => {
    for (let k = 1; k <= 10; k++) {
      const m1 = buildSatModule1("rw", new Set(), rng(k * 41));
      const fixed = new Set(m1.filter((id) => !/^(m-|rwp-)/.test(id)).map(baseOf));
      for (const path of ["easy", "hard"] as const) {
        const m2 = buildSatModule2("rw", path, new Set(m1), new Set(), rng(k * 43));
        expect(m2.filter((id) => fixed.has(baseOf(id)))).toEqual([]);
      }
    }
  });
  it("виденный шаблон берётся, только когда новые той же темы и сложности закончились", () => {
    for (let k = 1; k <= 8; k++) {
      const all = [...new Set(satPool("math", rng(k)).map((q) => baseOf(q.id)))];
      const seen = new Set(all.filter((_, i) => i % 3 === 0));
      const pool = satPool("math", rng(k));
      const picked = qs(buildSatModule1("math", seen, rng(k * 3)));
      const used = new Set(picked.map((q) => baseOf(q.id)));
      for (const q of picked.filter((x) => seen.has(baseOf(x.id)))) {
        const fresh = pool.filter((x) => x.domain === q.domain && x.difficulty === q.difficulty && !seen.has(baseOf(x.id)));
        for (const f of fresh) expect(used.has(baseOf(f.id)), `${baseOf(f.id)} не взят, а виденный ${baseOf(q.id)} — взят`).toBe(true);
      }
    }
  });
  it("практика по теме RW: один домен, по навыку и от лёгкого к трудному", () => {
    const list = qs(buildSatTopic("rw", "Information and Ideas", 10, new Set(), rng(9)));
    expect(new Set(list.map((x) => x.domain))).toEqual(new Set(["Information and Ideas"]));
    rwOrderOk(list);
  });
});
