import { describe, expect, it } from "vitest";
import { studentSnapshot } from "./advisorContext";
import { PROGRAMS } from "@/data/programs";
import type { Profile } from "./types";

const profile: Profile = { grade: 11, city: "Ташкент", gpa: 4.6, gpaScale: 5, ielts: 6.5, sat: null, achievementsText: "", bestAchievementLevel: "city", activitiesCount: 2, ledSomething: false, targetCountries: ["KR", "HU"], major: "cs", majors: ["cs"], budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed" } as Profile;

describe("контекст ассистента", () => {
  it("пустые данные — честно «пусто», без выдумок", () => {
    const s = studentSnapshot({}, PROGRAMS, profile);
    expect(s).toContain("МОЙ СПИСОК ВУЗОВ: пока пуст.");
    expect(s).toContain("МОКИ: ещё не проходил.");
  });
  it("список с метками правил, моки, Speaking, эссе без текста, активности", () => {
    const p = PROGRAMS[0];
    const s = studentSnapshot({
      myPrograms: [p.id, "нет-такой"],
      mocks: [
        { attemptId: "1", exam: "sat", section: "math", mode: "hard", status: "completed", finishedAt: "2026-11-28T10:00:00Z", scoreLow: 600, scoreHigh: 650, weakDomains: ["Algebra"] },
        { attemptId: "2", exam: "ielts", section: "reading", mode: "light", status: "completed", finishedAt: "2026-11-29T10:00:00Z", part: "Пассаж 2", level: 6, raw: { correct: 10, total: 13 } },
      ],
      speaking: [{ id: "s", finishedAt: "2026-11-30T10:00:00Z", overall: 6, low: 5.5, high: 6.5, criteria: [{ key: "fc", band: 6 }, { key: "p", band: null }], source: "ai", typed: false, topic: "A teacher", words: 300 }],
      essayDocs: [{ id: "e", title: "Personal statement", prompt: "", wordLimit: 650, text: "СЕКРЕТНЫЙ ТЕКСТ ЭССЕ", updatedAt: "2026-11-30", versions: [], check: { score: 64 } as never }],
      activities: [{ id: "a", kind: "activity", grade: { overall: "B" } } as never, { id: "h", kind: "honor" } as never],
    }, PROGRAMS, profile);
    expect(s).toContain(p.university);
    expect(s).toMatch(/поступление «[^»]+», финансирование «[^»]+»/);
    expect(s).toContain("SAT Math ≈ 600–650 (хард-режим); слабые темы: Algebra");
    expect(s).toContain("IELTS Reading Пассаж 2: уровень ≈ 6 из 9");
    expect(s).toContain("IELTS Speaking ≈ 6 (FC 6, P —)");
    expect(s).toContain("64 из 100");
    expect(s).not.toContain("СЕКРЕТНЫЙ");
    expect(s).toContain("1 активностей, 1 наград; оценки описаний: B×1");
  });
});
