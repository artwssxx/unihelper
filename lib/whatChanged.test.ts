import { describe, expect, it } from "vitest";
import { whatChanged } from "./whatChanged";

const since = "2026-11-20T10:00:00Z";

describe("что изменилось с прошлого входа", () => {
  it("первый визит — ничего не показываем", () => {
    expect(whatChanged({ since: null, currentScore: 60 })).toEqual([]);
  });
  it("сила профиля, моки, отметки и подбор — только после прошлого визита", () => {
    const r = whatChanged({
      since,
      strengthHistory: [{ score: 52, at: "2026-11-10T00:00:00Z" }, { score: 55, at: "2026-11-19T00:00:00Z" }, { score: 60, at: "2026-11-25T00:00:00Z" }],
      currentScore: 60,
      mocks: [{ finishedAt: "2026-11-18T00:00:00Z", status: "completed" }, { finishedAt: "2026-11-22T00:00:00Z", status: "completed" }, { finishedAt: "2026-11-23T00:00:00Z", status: "interrupted" }],
      diarySubjects: [
        { subject: "Физика", parts: [{ name: "Ответ", avg: 5, marks: [{ date: "2026-11-21", value: 5 }, { date: "2026-11-01", value: 4 }] }] },
        { subject: "Химия", parts: [{ name: "Ответ", avg: 4, marks: [{ date: "2026-11-24", value: 4 }] }] },
      ],
      match: { up: [{ id: "elte", university: "ELTE", from: "ambitious", to: "realistic" }], down: [] },
    });
    expect(r).toEqual([
      { kind: "strength", from: 55, to: 60 },
      { kind: "mocks", count: 1 },
      { kind: "marks", count: 2, subjects: ["Физика", "Химия"] },
      { kind: "match", up: [{ id: "elte", university: "ELTE", from: "ambitious", to: "realistic" }], down: [] },
    ]);
  });
  it("попытки Speaking считаются вместе с моками", () => {
    const r = whatChanged({ since, mocks: [{ finishedAt: "2026-11-22T00:00:00Z", status: "completed" }], speaking: [{ finishedAt: "2026-11-19T00:00:00Z" }, { finishedAt: "2026-11-23T00:00:00Z" }] });
    expect(r).toEqual([{ kind: "mocks", count: 2 }]);
  });
  it("без изменений — пусто", () => {
    expect(whatChanged({ since, strengthHistory: [{ score: 55, at: "2026-11-19T00:00:00Z" }], currentScore: 55.2, mocks: [], match: { up: [], down: [] } })).toEqual([]);
  });
});
