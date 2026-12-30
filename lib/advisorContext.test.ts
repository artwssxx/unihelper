import { describe, expect, it } from "vitest";
import { studentSnapshot, timelineLine } from "./advisorContext";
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
    expect(s).toContain("IELTS Speaking ≈ 6 (FC 6, LR —, GRA —, P —)");
    expect(s).toContain("64 из 100");
    expect(s).not.toContain("СЕКРЕТНЫЙ");
    expect(s).toContain("1 активностей, 1 наград; оценки описаний: B×1");
  });
  it("профориентация: код и выбранные направления, без ответов теста; незаконченный тест не попадает", () => {
    const s = studentSnapshot({ career: { answers: { r1: 5 }, updatedAt: "2026-12-05", finishedAt: "2026-12-05", code: "IAS", chosen: ["design"] } }, PROGRAMS, profile);
    expect(s).toContain("ПРОФОРИЕНТАЦИЯ (тест интересов RIASEC — ориентир, не вердикт): код IAS — исследователь, творец, помогающий; по итогам теста ученик выбрал направления: Дизайн и архитектура.");
    expect(s).not.toContain("r1");
    expect(studentSnapshot({ career: { answers: { r1: 5 }, updatedAt: "2026-12-05" } }, PROGRAMS, profile)).not.toContain("ПРОФОРИЕНТАЦИЯ");
  });
  it("интервью: последняя попытка, тип и баллы критериев — без ответов", () => {
    const iv = { id: "i", finishedAt: "2026-12-01T10:00:00Z", kind: "gks", lang: "en", overall: 3.4, criteria: [{ key: "clarity", score: 4 }, { key: "language", score: null }], source: "ai", typed: false, questions: 9, words: 700, transcript: "СЕКРЕТ" };
    const s = studentSnapshot({ interview: [iv] as never }, PROGRAMS, profile);
    expect(s).toContain("ИНТЕРВЬЮ (тренировка /interview, баллы 1–5, не шанс)");
    expect(s).toContain("GKS (Корея), итог 3.4 из 5 (Ясность и структура 4); попыток 1.");
    expect(s).not.toContain("СЕКРЕТ");
    expect(studentSnapshot({}, PROGRAMS, profile)).not.toContain("ИНТЕРВЬЮ");
  });
  it("Speaking: последняя попытка, прошлая и лучшая — только баллы", () => {
    const sp = (id: string, finishedAt: string, overall: number) => ({ id, finishedAt, overall, low: overall - 0.5, high: overall + 0.5, criteria: [{ key: "fc" as const, band: overall }], source: "ai" as const, typed: false, topic: "A goal", words: 900 });
    const s = studentSnapshot({ speaking: [sp("a", "2026-10-01T10:00:00Z", 5.5), sp("b", "2026-11-01T10:00:00Z", 6.5), sp("c", "2026-11-20T10:00:00Z", 6)] }, PROGRAMS, profile);
    expect(s).toContain("IELTS Speaking ≈ 6 (FC 6, LR —, GRA —, P —); попыток 3, прошлая ≈ 6.5, лучшая ≈ 6.5");
    expect(s).not.toContain("МОКИ: ещё не проходил.");
  });
});

describe("timelineLine", () => {
  const dec = new Date("2026-12-29T10:00:00+05:00");
  it("10 класс в декабре — до сезона подачи ещё 9 месяцев", () => {
    const l = timelineLine(10, dec);
    expect(l).toContain("10 класс; школа заканчивается летом 2028");
    expect(l).toContain("сентябрь 2027 – май 2028");
    expect(l).toContain("до начала его сезона подачи 9 мес.");
  });
  it("11 класс в декабре — сезон подачи идёт сейчас", () => {
    expect(timelineLine(11, dec)).toContain("сейчас идёт его сезон подачи");
  });
  it("11 класс в июне — сезон прошёл", () => {
    expect(timelineLine(11, new Date("2027-06-10T10:00:00+05:00"))).toContain("сезон подачи этого года прошёл");
  });
  it("студент 1 курса", () => {
    expect(timelineLine(12, dec)).toContain("1 курс вуза; уже окончил школу");
  });
});
