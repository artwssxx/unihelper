import { describe, expect, it, vi } from "vitest";
import { procListeningTest } from "@/lib/mocks/bank/listeningProc";
import { checkPart } from "@/lib/mocks/listening";

// Решатель — ИИ; в тесте вместо него — подставной ответ (первый вопрос решён неверно).
const solved = { answers: [] as string[] };
vi.mock("./llm", () => ({ llm: () => ({ json: async () => solved }) }));
const { codeFilter, orderByScript, solverFilter, toQuestions } = await import("./listeningGen");
type Draft = Parameters<typeof codeFilter>[0];

/** Черновик ИИ из процедурной части 4 (10 пропусков) — чтобы проверить фильтры без сети. */
function draft(): Draft {
  const t = procListeningTest(31337);
  const p = t.parts[3];
  const qs = t.questions.filter((q) => q.passageId === p.id);
  return {
    part: { n: 4, context: p.context, speakers: p.speakers, sections: p.sections },
    items: qs.map((q) => ({ kind: "gap" as const, block: 0, skill: q.skill, stem: q.stem, answer: q.answer, evidence: q.explanation, group: (a: number, b: number) => `Questions ${a}–${b}. Complete the notes below. Write ONE WORD ONLY for each answer.\nNOTES` })),
    dropped: [], generated: qs.length,
  };
}

describe("генерация Listening: проверки кодом и решатель", () => {
  it("код убирает ответ, которого нет в записи, и ответ длиннее лимита", () => {
    const d = draft();
    d.items[1] = { ...d.items[1], answer: "unicorn" };
    d.items[2] = { ...d.items[2], answer: "two long words" };
    const f = codeFilter(d);
    expect(f.items).toHaveLength(8);
    expect(f.dropped.join(" ")).toContain("unicorn");
  });

  it("решатель: остаются только совпавшие ответы", async () => {
    const d = draft();
    solved.answers = d.items.map((x, i) => (i === 0 ? "wrong" : x.answer.toUpperCase()));
    const f = await solverFilter(d);
    expect(f.items).toHaveLength(9);
    expect(f.dropped[0]).toContain("решатель не согласен");
  });

  it("порядок вопросов блока — как звучат ответы; номера и инструкция — по оставшимся", () => {
    const d = draft();
    const shuffled = { ...d, items: [d.items[3], d.items[0], d.items[2], d.items[1], ...d.items.slice(4)] };
    const ordered = orderByScript(shuffled);
    expect(ordered.items.map((x) => x.answer)).toEqual(d.items.map((x) => x.answer));
    const qs = toQuestions("lt-abc123-p4", 4, ordered.items, 31);
    expect(qs[0].id).toBe("lt-abc123-q31");
    expect(qs[0].group).toMatch(/^Questions 31–40/);
    expect(qs[0].rules?.maxWords).toBe(1);
    const part = { ...d.part, id: "lt-abc123-p4" };
    expect(checkPart(part, qs, { minWords: 200 })).toEqual([]);
  });
});
