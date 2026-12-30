import { describe, expect, it } from "vitest";
import { ieltsOverall } from "./fullMock";
import { mockScores } from "./profileLink";

describe("Overall IELTS — правило округления ielts.org", () => {
  it("примеры со страницы IELTS scoring in detail", () => {
    expect(ieltsOverall([6.5, 6.5, 5, 7])).toBe(6.5); // 6.25 → 6.5
    expect(ieltsOverall([4, 3.5, 4, 4])).toBe(4); // 3.875 → 4.0
    expect(ieltsOverall([6.5, 6.5, 5.5, 6])).toBe(6); // 6.125 → 6.0
  });
  it(".75 — вверх до целого, ровные значения не меняются", () => {
    expect(ieltsOverall([7, 7, 6.5, 6.5])).toBe(7); // 6.75 → 7
    expect(ieltsOverall([6, 6, 6, 6])).toBe(6);
    expect(ieltsOverall([6, 7])).toBe(6.5);
  });
  it("три секции и пропуски", () => {
    expect(ieltsOverall([6, 6.5, 7])).toBe(6.5);
    expect(ieltsOverall([6, 6, 7])).toBe(6.5); // 6.33 → 6.5
    expect(ieltsOverall([6, 6, 6.5])).toBe(6); // 6.17 → 6.0
    expect(ieltsOverall([null, 7, undefined])).toBe(7);
    expect(ieltsOverall([])).toBeNull();
  });
});

describe("сила профиля «по моку»: IELTS из хард-моков Reading и Listening", () => {
  const at = (d: number) => new Date(Date.UTC(2026, 11, d)).toISOString();
  it("обе секции — среднее по правилу Overall; лёгкий режим и части не считаются", () => {
    const h = [
      { attemptId: "r", exam: "ielts" as const, section: "reading" as const, mode: "hard" as const, status: "completed" as const, finishedAt: at(10), band: 6.5 },
      { attemptId: "l", exam: "ielts" as const, section: "listening" as const, mode: "hard" as const, status: "completed" as const, finishedAt: at(11), band: 7 },
      { attemptId: "l2", exam: "ielts" as const, section: "listening" as const, mode: "light" as const, status: "completed" as const, finishedAt: at(12), band: 9 },
    ];
    expect(mockScores(h).mockIelts).toBe(7); // 6.75 → 7
    expect(mockScores(h.slice(0, 1)).mockIelts).toBe(6.5);
    expect(mockScores(h.slice(1)).mockIelts).toBe(7);
    expect(mockScores([]).mockIelts).toBeNull();
  });
});
