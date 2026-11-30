import { describe, expect, it } from "vitest";
import { reviewFrom, ruleReview, sectionScores, SECTIONS, type SectionScore } from "./appReview";
import { emptyItem } from "./activities";
import { scoreProfile } from "./scoring/strength";
import type { Profile } from "./types";

const P: Profile = { grade: 11, city: "Ташкент", gpa: 4.6, gpaScale: 5, ielts: 6.5, sat: null, achievementsText: "", bestAchievementLevel: "city", activitiesCount: 3, ledSomething: true, targetCountries: ["KR"], major: "cs", majors: ["cs"], budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed" } as Profile;
const S: SectionScore[] = SECTIONS.map((section) => ({ section, score: 5, note: "" }));

describe("разбор заявки", () => {
  it("оценки разделов — из кода: пустой список вузов = 0, эссе без проверки = нет данных", () => {
    const s = sectionScores(P, scoreProfile(P), [], [], []);
    expect(s.map((x) => x.section)).toEqual([...SECTIONS]);
    expect(s.find((x) => x.section === "universities")?.score).toBe(0);
    expect(s.find((x) => x.section === "essays")?.score).toBeNull();
    for (const x of s) if (x.score != null) expect(x.score).toBeGreaterThanOrEqual(0);
  });
  it("оценённые активности влияют на раздел", () => {
    const a = { ...emptyItem("activity"), title: "Капитан", grade: { title: "A", titleTip: "", description: "A", descriptionTip: "", overall: "A", source: "ai", hash: "", at: "" } } as const;
    const e = { ...emptyItem("activity"), title: "Член клуба", grade: { ...a.grade, overall: "E" } } as const;
    const hi = sectionScores(P, scoreProfile(P), [a], [], []).find((x) => x.section === "activities")!.score!;
    const lo = sectionScores(P, scoreProfile(P), [e], [], []).find((x) => x.section === "activities")!.score!;
    expect(hi).toBeGreaterThan(lo);
  });
  it("ответ ИИ: ссылки только из данных, разделы выправлены, оценки не трогаются", () => {
    const r = reviewFrom({
      headline: "Сильная линия IT",
      strengths: [{ section: "activities", text: "Клуб робототехники", evidence: ["item:a1", "[essay:e1]", "item:fake"] }],
      risks: [{ section: "nonsense", text: "Мало тестов", evidence: [] }],
      next_actions: [{ priority: 9, section: "tests", title: "Сдать IELTS", why: "Нужно 6.5+" }, { priority: 1, section: "essays", title: "Проверить эссе" }],
      section_views: [{ section: "essays", view: "Читатель может заметить…" }],
      overall_score: 99,
    }, ["item:a1", "essay:e1"], S);
    expect(r.strengths[0].evidence).toEqual(["item:a1", "essay:e1"]);
    expect(r.risks[0].section).toBe("activities");
    expect(r.actions.map((a) => [a.priority, a.title])).toEqual([[1, "Проверить эссе"], [3, "Сдать IELTS"]]);
    expect(r.sections).toBe(S);
    expect(r.views.essays).toContain("Читатель");
  });
  it("без ИИ — сводка по разделам", () => {
    const r = ruleReview([{ section: "academics", score: 9, note: "GPA" }, { section: "tests", score: 2, note: "нет IELTS" }, { section: "activities", score: null, note: "" }, { section: "essays", score: 4, note: "" }, { section: "universities", score: 0, note: "" }]);
    expect(r.source).toBe("rules");
    expect(r.strengths.map((s) => s.section)).toEqual(["academics"]);
    expect(r.actions[0].section).toBe("universities");
  });
});
