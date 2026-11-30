import { describe, expect, it } from "vitest";
import { commonAppText, emptyItem, gradeFrom, itemHash, overallGrade, portfolioLines, profilePatch, ruleGrade, type ActivityItem } from "./activities";
import { mergeStates } from "./stateMerge";

const act = (p: Partial<ActivityItem>): ActivityItem => ({ ...emptyItem("activity"), ...p });

describe("оценка A–E", () => {
  it("итог: описание весит больше, E ограничивает итог до D", () => {
    expect(overallGrade("A", "A")).toBe("A");
    expect(overallGrade("A", "C")).toBe("B");
    expect(overallGrade("B", "C")).toBe("C");
    expect(overallGrade("A", "D")).toBe("C");
    expect(overallGrade("A", "E")).toBe("D");
    expect(overallGrade("E", "A")).toBe("D");
  });
  it("ответ ИИ выправляется: неизвестная буква → C, итог считает код", () => {
    const i = act({ title: "Капитан команды", description: "Собрал команду из 5 человек" });
    const g = gradeFrom({ title_grade: "a", title_tip: "ок", description_grade: "Z", description_tip: "**x**", overall: "A" }, i);
    expect(g).toMatchObject({ title: "A", description: "C", overall: "B", descriptionTip: "x", source: "ai", hash: itemHash(i) });
  });
  it("без ИИ: цифры и глаголы действия поднимают описание", () => {
    const weak = ruleGrade(act({ title: "Клуб", description: "Ходил в клуб." }));
    const strong = ruleGrade(act({ title: "Основатель клуба робототехники", organization: "Школа № 1", description: "Создал клуб из 12 учеников, за год собрали 3 робота и заняли 2 место в городе." }));
    expect(["A", "B"]).toContain(strong.description);
    expect(["D", "E"]).toContain(weak.description);
    expect(strong.source).toBe("rules");
  });
  it("оценка устаревает при изменении текста", () => {
    const i = act({ title: "Волонтёр", description: "Учил детей" });
    expect(itemHash(i)).not.toBe(itemHash({ ...i, description: "Учил 20 детей" }));
  });
});

describe("связь с анкетой и портфолио", () => {
  const items = [
    act({ title: "Основатель клуба робототехники", organization: "Школа" }),
    act({ title: "Волонтёр", organization: "НКО" }),
    { ...emptyItem("honor"), title: "Призёр олимпиады по физике", level: "national" as const },
  ];
  it("только повышает: число активностей, уровень наград, лидерство", () => {
    expect(profilePatch(items, { activitiesCount: 1, bestAchievementLevel: "city", ledSomething: false })).toEqual({ activitiesCount: 2, bestAchievementLevel: "national", ledSomething: true });
    expect(profilePatch(items, { activitiesCount: 5, bestAchievementLevel: "international", ledSomething: true })).toEqual({});
  });
  it("Common App и портфолио", () => {
    const t = commonAppText(items);
    expect(t).toContain("ACTIVITIES");
    expect(t).toContain("HONORS");
    expect(portfolioLines(items)).toEqual({ honors: ["Призёр олимпиады по физике (страна)"], activities: ["Основатель клуба робототехники, Школа", "Волонтёр, НКО"] });
  });
});

describe("слияние устройств", () => {
  it("удалённое на одном устройстве не возвращается с другого", () => {
    const a = act({ id: "a1", title: "x", updatedAt: "2026-01-01" });
    const b = act({ id: "a2", title: "y", updatedAt: "2026-01-02" });
    const m = mergeStates({ activities: [a, b] }, { activities: [b], removed: ["a1"] });
    expect(m.activities?.map((i) => i.id)).toEqual(["a2"]);
    expect(m.removed).toEqual(["a1"]);
  });
  it("при совпадении id берётся более свежая запись", () => {
    const old = act({ id: "a1", title: "старое", updatedAt: "2026-01-01" });
    const fresh = { ...old, title: "новое", updatedAt: "2026-02-01" };
    expect(mergeStates({ activities: [fresh] }, { activities: [old] }).activities?.[0].title).toBe("новое");
  });
});
