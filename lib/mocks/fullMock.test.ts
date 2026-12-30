import { describe, expect, it } from "vitest";
import { FULL_KEEP, activeFull, breakLeft, cleanFullMocks, completeStep, currentStep, fullSummary, ieltsOverall, mergeFullMocks, newFullMock, overallLabel, stepHref } from "./fullMock";
import { mockScores } from "./profileLink";
import { limitLock, monthUsage } from "./limits";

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

describe("полный мок", () => {
  const t0 = new Date("2026-12-29T10:00:00Z");
  const later = (min: number) => new Date(t0.getTime() + min * 60_000);

  it("SAT: RW → перерыв 10 минут → Math; итог — сумма диапазонов", () => {
    let f = newFullMock({ id: "f1", kind: "sat", mode: "light", now: t0 });
    expect(f.steps.map((s) => s.section)).toEqual(["rw", "math"]);
    expect(currentStep(f)).toBe(0);
    expect(stepHref(f, 0)).toBe("/mocks/run?exam=sat&section=rw&mode=light&full=f1");
    f = completeStep(f, "rw", { status: "done", attemptId: "a1", low: 520, high: 580 }, later(64));
    expect(currentStep(f)).toBe(1);
    expect(breakLeft(f, later(64))).toBe(600);
    expect(breakLeft(f, later(70))).toBe(240);
    expect(breakLeft(f, later(80))).toBe(0);
    expect(fullSummary(f).sat).toBeNull();
    // Повторная запись той же секции ничего не меняет.
    expect(completeStep(f, "rw", { status: "done", low: 200, high: 260 }, later(65))).toBe(f);
    f = completeStep(f, "math", { status: "done", attemptId: "a2", low: 540, high: 600 }, later(150));
    expect(currentStep(f)).toBeNull();
    expect(f.finishedAt).toBeDefined();
    expect(fullSummary(f)).toMatchObject({ finished: true, interrupted: null, sat: { low: 1060, high: 1180 } });
  });

  it("IELTS со Speaking: Overall по 4 секциям; без Speaking — «по 3 секциям — примерно»", () => {
    let f = newFullMock({ id: "f2", kind: "ielts", mode: "light", speaking: true, now: t0 });
    expect(f.steps.map((s) => s.section)).toEqual(["listening", "reading", "writing", "speaking"]);
    expect(stepHref(f, 3)).toBe("/mocks/speaking?full=f2");
    f = completeStep(f, "listening", { status: "done", band: 6.5 }, later(35));
    f = completeStep(f, "reading", { status: "done", band: 6.5 }, later(95));
    f = completeStep(f, "writing", { status: "done", band: 5 }, later(160));
    expect(fullSummary(f).overall).toBeNull(); // ещё не закончен
    f = completeStep(f, "speaking", { status: "done", band: 7 }, later(175));
    const s = fullSummary(f);
    expect(s.overall).toEqual({ band: 6.5, sections: 4, full: true }); // 6.25 → 6.5
    expect(overallLabel(s.overall!)).toBe("Overall — примерная оценка");

    let g = newFullMock({ id: "f3", kind: "ielts", mode: "light", now: t0 });
    expect(g.steps).toHaveLength(3);
    g = completeStep(g, "listening", { status: "done", band: 6 }, later(35));
    g = completeStep(g, "reading", { status: "done", band: 6.5 }, later(95));
    g = completeStep(g, "writing", { status: "done", band: 7 }, later(160));
    expect(fullSummary(g).overall).toEqual({ band: 6.5, sections: 3, full: false });
    expect(overallLabel(fullSummary(g).overall!)).toBe("Overall по 3 секциям — примерно");
    // Writing без оценки ИИ (Free) — Overall по двум секциям, тоже с честной подписью.
    let h = newFullMock({ id: "f4", kind: "ielts", mode: "light", now: t0 });
    h = completeStep(h, "listening", { status: "done", band: 6 }, later(35));
    h = completeStep(h, "reading", { status: "done", band: 7 }, later(95));
    h = completeStep(h, "writing", { status: "done", band: null }, later(160));
    expect(fullSummary(h).overall).toEqual({ band: 6.5, sections: 2, full: false });
  });

  it("прерванная секция завершает полный мок без итога", () => {
    let f = newFullMock({ id: "f5", kind: "sat", mode: "hard", now: t0 });
    f = completeStep(f, "rw", { status: "interrupted", attemptId: "x" }, later(10));
    expect(currentStep(f)).toBeNull();
    expect(fullSummary(f)).toMatchObject({ finished: true, interrupted: "rw", sat: null });
    expect(breakLeft(f, later(11))).toBe(0);
  });

  it("незаконченный мок для карточки «Продолжить» — свежий и не завершённый", () => {
    const a = newFullMock({ id: "a", kind: "sat", mode: "light", now: t0 });
    const b = completeStep(newFullMock({ id: "b", kind: "sat", mode: "light", now: t0 }), "rw", { status: "interrupted" }, later(1));
    expect(activeFull([a, b], later(60))?.id).toBe("a");
    expect(activeFull([a], new Date(t0.getTime() + 8 * 86_400_000))).toBeNull();
  });
});

describe("лимит Free для полных моков", () => {
  const free = { satMocksPerMonth: 1, ieltsReadingPerMonth: 1, ieltsListeningPerMonth: 1 };
  const m = "2026-12";
  it("полный SAT (две секции) — один мок; полный IELTS тратит Listening и Reading", () => {
    const sat = [
      { attemptId: "1", exam: "sat", section: "rw", finishedAt: "2026-12-10T10:00:00Z", fullId: "F" },
      { attemptId: "2", exam: "sat", section: "math", finishedAt: "2026-12-10T11:30:00Z", fullId: "F" },
    ];
    expect(monthUsage(sat, m).sat).toBe(1);
    expect(limitLock("full-sat", monthUsage(sat, m), free)).toMatch(/SAT/);
    expect(limitLock("full-ielts", monthUsage(sat, m), free)).toBeNull();
    const ielts = [{ attemptId: "3", exam: "ielts", section: "listening", finishedAt: "2026-12-11T10:00:00Z" }];
    expect(limitLock("full-ielts", monthUsage(ielts, m), free)).toMatch(/Listening/);
    expect(limitLock("reading", monthUsage(ielts, m), free)).toBeNull();
    // Части мока и прошлый месяц не считаются.
    expect(monthUsage([{ attemptId: "4", exam: "sat", section: "math", finishedAt: "2026-12-12T10:00:00Z", part: "Один модуль" }, { attemptId: "5", exam: "sat", section: "math", finishedAt: "2026-11-30T10:00:00Z" }], m).sat).toBe(0);
  });
});

describe("полные моки в данных ученика: очистка и слияние устройств", () => {
  const t0 = new Date("2026-12-20T10:00:00Z");
  it("чужие и сломанные записи отбрасываются, лишние поля — тоже", () => {
    const ok = newFullMock({ id: "a", kind: "sat", mode: "light", now: t0 });
    const list = cleanFullMocks([
      { ...ok, extra: "x" },
      { id: "b", kind: "toefl", startedAt: t0.toISOString(), steps: [] },
      { id: "c", kind: "ielts", startedAt: "вчера", steps: [{ section: "listening", status: "todo" }] },
      { id: "d", kind: "ielts", startedAt: t0.toISOString(), steps: [{ section: "listening", status: "skipped" }] },
      null, "x",
    ]);
    expect(list.map((f) => f.id)).toEqual(["a"]);
    expect(list[0]).not.toHaveProperty("extra");
    expect(list[0].steps).toEqual([{ section: "rw", status: "todo" }, { section: "math", status: "todo" }]);
    expect(cleanFullMocks(undefined)).toEqual([]);
  });
  it("баллы шага и band null (Writing без ИИ) сохраняются", () => {
    let f = newFullMock({ id: "i", kind: "ielts", mode: "light", now: t0 });
    f = completeStep(f, "listening", { status: "done", attemptId: "l1", band: 6.5 }, t0);
    f = completeStep(f, "reading", { status: "done", attemptId: "r1", band: 7 }, t0);
    f = completeStep(f, "writing", { status: "done", attemptId: "w1", band: null }, t0);
    const [c] = cleanFullMocks(JSON.parse(JSON.stringify([f])));
    expect(c.steps.map((s) => s.band)).toEqual([6.5, 7, null]);
    expect(c.finishedAt).toBe(f.finishedAt);
    expect(fullSummary(c).overall).toEqual({ band: 7, sections: 2, full: false });
  });
  it("слияние: по id берётся более свежая запись целиком, порядок — по началу, не больше FULL_KEEP", () => {
    const base = newFullMock({ id: "s", kind: "sat", mode: "light", now: t0 });
    const phone = completeStep(base, "rw", { status: "done", attemptId: "rw1", low: 600, high: 640 }, new Date("2026-12-20T11:00:00Z"));
    const merged = mergeFullMocks([base], [phone]);
    expect(merged).toHaveLength(1);
    expect(merged[0].steps[0].status).toBe("done");
    expect(mergeFullMocks([phone], [base])[0].steps[0].status).toBe("done");
    const many = Array.from({ length: FULL_KEEP + 5 }, (_, i) => newFullMock({ id: `m${i}`, kind: "sat", mode: "light", now: new Date(t0.getTime() + i * 60_000) }));
    const out = mergeFullMocks(many.slice(0, 10), many.slice(10));
    expect(out).toHaveLength(FULL_KEEP);
    expect(out[0].id).toBe("m5");
    expect(out.at(-1)!.id).toBe(`m${FULL_KEEP + 4}`);
  });
});
