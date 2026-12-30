import { describe, expect, it } from "vitest";
import { interviewResult } from "./interview";
import { cleanInterview, compareInterview, INTERVIEW_KEEP, interviewAttemptFrom, interviewSeries, interviewStats } from "./interviewHistory";

const at = (d: number) => new Date(Date.UTC(2026, 11, d, 10)).toISOString();
const row = (id: string, d: number, overall: number | string, extra: Record<string, unknown> = {}) => ({ id, finishedAt: at(d), kind: "uni", lang: "en", overall, criteria: [{ key: "clarity", score: overall }], source: "ai", ...extra });

describe("история интервью", () => {
  it("запись из результата: только баллы, тип и язык — без вопросов и ответов", () => {
    const r = interviewResult([{ qid: "iv-in-1", question: "Tell me about yourself.", transcript: "I am a student from Tashkent and I love physics and robotics.", durationSec: 20, typed: false }], "en", {}, null);
    const a = interviewAttemptFrom(r, "gks", "en", "iv1", new Date(at(3)));
    expect(a).toMatchObject({ id: "iv1", kind: "gks", lang: "en", overall: r.overall, source: "rules", typed: false, questions: 1 });
    expect(a.criteria.map((c) => c.key)).toEqual(["clarity", "evidence", "motivation", "knowledge", "language"]);
    expect(JSON.stringify(a)).not.toMatch(/Tashkent|physics/);
  });
  it("очистка: лишние поля отбрасываются, баллы 1–5, дубли по id, порядок по времени, предел", () => {
    const list = cleanInterview([
      row("b", 5, 3.44, { transcript: "secret" }), row("a", 2, 2), row("b", 6, 4), { id: "bad", finishedAt: at(1), overall: 7 }, null, "x",
      row("c", 4, "3,5", { kind: "weird", lang: "de", criteria: [{ key: "language", score: 9 }] }),
    ]);
    expect(list.map((x) => x.id)).toEqual(["a", "c", "b"]);
    expect(list[2].overall).toBe(4);
    expect(list[1]).toMatchObject({ overall: 3.5, kind: "uni", lang: "en" });
    expect(list[1].criteria.find((c) => c.key === "language")!.score).toBeNull();
    expect(JSON.stringify(list)).not.toMatch(/secret/);
    expect(cleanInterview(Array.from({ length: 70 }, (_, i) => row(`x${i}`, 1 + (i % 28), 3)))).toHaveLength(INTERVIEW_KEEP);
    expect(cleanInterview("nope")).toEqual([]);
  });
  it("слияние устройств: объединение двух копий даёт одну историю без дублей", () => {
    const phone = [row("a", 1, 2), row("b", 3, 3)];
    const web = [row("b", 3, 3), row("c", 5, 4)];
    expect(cleanInterview([...web, ...phone]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("статистика: последний, прошлый, лучший, изменение; ряд графика; сравнение с историей", () => {
    const list = [row("a", 1, 2.5), row("b", 2, 4), row("c", 3, 3.2)];
    const st = interviewStats(list);
    expect(st.count).toBe(3);
    expect(st.last!.id).toBe("c");
    expect(st.best!.id).toBe("b");
    expect(st.delta).toBe(-0.8);
    expect(st.criteria[0]).toMatchObject({ key: "clarity", last: 3.2, best: 4, delta: -0.8 });
    expect(interviewSeries(list, 2).map((p) => p.v)).toEqual([4, 3.2]);
    expect(compareInterview(list, 4.5)).toEqual({ prev: 3.2, best: 4, record: true });
    expect(compareInterview([], 3)).toEqual({ prev: null, best: null, record: false });
  });
});
