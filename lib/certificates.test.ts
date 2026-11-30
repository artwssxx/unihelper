import { describe, expect, it } from "vitest";
import { COURSES, LESSONS } from "./content/lessons";
import { certificateEnabled, certName, CODE_RE, courseProgress, lessonPassed, makeCode } from "./certificates";

describe("сертификаты курсов", () => {
  it("пока не включены ни в одном курсе", () => {
    expect(COURSES.filter(certificateEnabled)).toEqual([]);
  });
  it("курс завершён, когда засчитаны все уроки", () => {
    const ids = LESSONS.filter((l) => l.courseId === "essays").map((l) => l.id);
    expect(courseProgress("essays", LESSONS, {})).toMatchObject({ done: 0, complete: false });
    const all = Object.fromEntries(ids.map((id) => [id, { watched: true, quizScore: 0.8 }]));
    expect(courseProgress("essays", LESSONS, all)).toMatchObject({ done: ids.length, total: ids.length, complete: true });
    expect(lessonPassed(LESSONS.find((l) => l.id === ids[0])!, { [ids[0]]: { watched: true, quizScore: 0.5 } })).toBe(false);
    expect(lessonPassed({ id: "x", quiz: [], questions: [] }, { x: { watched: true } })).toBe(true);
    expect(courseProgress("nope", LESSONS, all).complete).toBe(false);
  });
  it("код и имя на бланке", () => {
    let i = 0;
    const code = makeCode(() => (i++ % 32) / 32);
    expect(code).toMatch(CODE_RE);
    expect(certName("  Aziza   Karimova ")).toBe("Aziza Karimova");
    expect(certName("Oʻlmas Toʻxtayev")).toBe("Oʻlmas Toʻxtayev");
    expect(certName("Анна-Мария")).toBe("Анна-Мария");
    expect(certName("<script>")).toBeNull();
    expect(certName("A")).toBeNull();
  });
});
