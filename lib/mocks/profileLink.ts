import type { MockHistoryItem } from "@/lib/clientStore";
import type { Profile } from "@/lib/types";
import { ieltsOverall } from "./fullMock";

/**
 * Последние завершённые ХАРД-моки → поля mockSat / mockIelts профиля. IELTS — последние Reading и Listening
 * (обе есть — среднее по правилу округления Overall, lib/mocks/fullMock).
 */
export function mockScores(history: MockHistoryItem[]): { mockSat: number | null; mockIelts: number | null } {
  const hard = history.filter((h) => h.mode === "hard" && h.status === "completed").sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const math = hard.find((h) => h.section === "math" && h.scoreLow);
  const rw = hard.find((h) => h.section === "rw" && h.scoreLow);
  const reading = hard.find((h) => h.section === "reading" && h.band != null);
  const listening = hard.find((h) => h.section === "listening" && h.band != null);
  const mid = (h: MockHistoryItem) => Math.round(((h.scoreLow ?? 0) + (h.scoreHigh ?? 0)) / 2 / 10) * 10;
  return {
    mockSat: math && rw ? mid(math) + mid(rw) : null,
    mockIelts: ieltsOverall([reading?.band, listening?.band]),
  };
}

export function withMocks(p: Profile, history: MockHistoryItem[] = []): Profile {
  return { ...p, ...mockScores(history) };
}
