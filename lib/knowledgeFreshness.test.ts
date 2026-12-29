import { describe, expect, it } from "vitest";
import type { KnowledgeFact } from "./knowledge";
import { allKnowledge } from "./knowledgeAll";
import { currentIntake, freshnessReport, intakeYear, outdatedNote, outdatedReason, PAST_CYCLE_NOTE, STALE_DAYS, type VerifyReport } from "./knowledgeFreshness";

const DEC = new Date("2026-12-29T12:00:00Z");
const F = (id: string, o: Partial<KnowledgeFact> = {}): KnowledgeFact => ({
  id,
  topic: "admissions",
  title: id,
  text: "текст факта",
  tags: [],
  source_url: "https://example.gov/x",
  as_of: "2026-12",
  ...o,
});

describe("год набора", () => {
  it("с сентября подают уже на следующий год", () => {
    expect(currentIntake(DEC)).toBe(2027);
    expect(currentIntake(new Date("2027-03-01"))).toBe(2027);
    expect(currentIntake(new Date("2027-08-31T12:00:00Z"))).toBe(2027);
    expect(currentIntake(new Date("2027-09-01T12:00:00Z"))).toBe(2028);
  });
  it.each([
    ["2027 entry", 2027],
    ["2026-27 (2027 entry)", 2027],
    ["2026-12, приём 2027", 2027],
    ["2027 GKS-U", 2027],
    ["2027 (MEXT, Embassy Recommendation)", 2027],
    ["2027 MEXT (Undergraduate)", 2027],
    ["цикл 2026/27", 2026],
    ["Положение ПКМ-578 в редакции 2026 (цикл 2027)", 2027],
    ["AY2027/2028", 2027],
    ["a.y. 2027-28", 2027],
    ["Call for Applications 2027/28", 2027],
    ["2025-26 application year", 2026],
    ["2026-27 admissions cycle", 2027],
    ["Fall 2023 admission cycle (последний доступный)", 2023],
    ["осень 2027", 2027],
    ["2026-12", null],
    ["2026/27 и 2027/28", null],
    ["редакция ПКМ-840 от 30.12.2025", null],
  ])("%s → %s", (asOf, want) => {
    expect(intakeYear(asOf)).toBe(want);
  });
});

describe("устаревшие факты", () => {
  it("прошлый цикл: явные слова и метка года набора", () => {
    expect(outdatedReason(F("a", { as_of: "2026 GKS-U (предыдущий цикл)" }), DEC)).toBe("past_cycle");
    expect(outdatedReason(F("b", { as_of: "2025-26 application year" }), DEC)).toBe("past_cycle");
    expect(outdatedReason(F("c", { as_of: "2027 entry" }), DEC)).toBeNull();
    expect(outdatedReason(F("c", { as_of: "2027 entry" }), new Date("2027-10-01"))).toBe("past_cycle");
    // Дата сбора без метки цикла — не устарело.
    expect(outdatedReason(F("d", { as_of: "2026-12" }), new Date("2029-01-01"))).toBeNull();
  });
  it("стипендия: все сроки прошли, есть будущий срок, только прошлый цикл", () => {
    const passed = F("s1", { as_of: "цикл 2027/28", deadlines: [{ closes: "2026-11-02", status: "confirmed" }] });
    expect(outdatedReason(passed, DEC)).toBe("deadlines_passed");
    expect(outdatedReason(passed, new Date("2026-11-02T10:00:00Z"))).toBeNull();
    const open = F("s2", { as_of: "цикл 2026/27", deadlines: [{ closes: "2026-10-01" }, { closes: "2027-02-01" }] });
    expect(outdatedReason(open, DEC)).toBeNull();
    const historical = F("s3", { as_of: "цикл 2027", deadlines: [{ closes: "2027-09-30", status: "historical" }] });
    expect(outdatedReason(historical, DEC)).toBe("past_cycle");
    // Срок без даты («зависит от программы») — не считаем прошедшим.
    const undated = F("s4", { as_of: "цикл 2027/28", deadlines: [{ closes: "2026-01-15" }, { closes: null, status: "unknown" }] });
    expect(outdatedReason(undated, DEC)).toBeNull();
  });
  it("пометка для промпта", () => {
    expect(outdatedNote(F("a", { as_of: "2026 GKS-U (предыдущий цикл)" }), DEC)).toBe(PAST_CYCLE_NOTE);
    expect(outdatedNote(F("c", { as_of: "2027 entry" }), DEC)).toBe("");
  });
});

describe("отчёт свежести", () => {
  const facts = [
    F("ok-fact"),
    F("missing-fact"),
    F("blocked-fact"),
    F("new-fact"),
    F("old-cycle", { as_of: "2026 GKS-U (предыдущий цикл)" }),
    F("old-source", { as_of: "FAQ (2023)" }),
    F("sch-x", { checked: "2026-12-03T08:00:00Z", deadlines: [{ closes: "2026-11-02" }] }),
    F("cf-de-visa-0", { checked: null }),
  ];
  const verify: VerifyReport = {
    checked_at: "2026-12-29T10:00:00Z",
    summary: { total: 5, ok: 3, missing: 1, unreachable: 1 },
    results: [
      { id: "ok-fact", status: "ok", url: "https://example.gov/x" },
      { id: "old-cycle", status: "ok", url: "https://example.gov/x" },
      { id: "old-source", status: "partial", url: "https://example.gov/x" },
      { id: "missing-fact", status: "missing", url: "https://example.gov/x" },
      { id: "blocked-fact", status: "unreachable", url: "https://example.gov/x", note: "HTTP 403" },
    ],
  };
  it("считает устаревшие, не сверенные, не найденные цитаты и старые источники", () => {
    const r = freshnessReport(facts, verify, DEC);
    expect(r.total).toBe(8);
    expect(r.research).toBe(6);
    expect(r.catalog).toBe(2);
    expect(r.verify.ageDays).toBe(0);
    expect(r.outdated.map((x) => x.id).sort()).toEqual(["old-cycle", "sch-x"]);
    expect(r.missing.map((x) => x.id)).toEqual(["missing-fact"]);
    expect(r.unreachable).toEqual([expect.objectContaining({ id: "blocked-fact", reason: "страница не открылась: HTTP 403" })]);
    expect(r.stale.map((x) => x.id).sort()).toEqual(["cf-de-visa-0", "new-fact"]);
    expect(r.oldSource.map((x) => x.id)).toEqual(["old-source"]);
  });
  it("сверка старше сезона — все факты исследования «давно не сверялись»", () => {
    const later = new Date(Date.parse(verify.checked_at) + (STALE_DAYS + 5) * 86_400_000);
    const r = freshnessReport(facts, verify, later);
    expect(r.stale.map((x) => x.id)).toEqual(expect.arrayContaining(["ok-fact", "old-cycle", "old-source", "new-fact", "sch-x"]));
  });
  it("без отчёта сверки — факты исследования «не сверялись»", () => {
    const r = freshnessReport(facts, null, DEC);
    expect(r.verify.checkedAt).toBeNull();
    expect(r.stale.filter((x) => x.reason === "сверки ещё не было")).toHaveLength(6);
  });
});

describe("свежесть настоящей базы (декабрь 2026)", () => {
  const r = freshnessReport(allKnowledge(), null, DEC);
  const out = new Set(r.outdated.map((x) => x.id));
  it("прошлый цикл GKS-U помечен, текущие сроки 2027 — нет", () => {
    expect(out.has("gks-u-2026-uzbekistan-quota")).toBe(true);
    expect(out.has("sch-stipendium-hungaricum")).toBe(true); // цикл 2026/27 закрыт
    expect(out.has("hu-sh-deadline-2027")).toBe(false); // срок 1 февраля 2027
    expect(out.has("gb-ucas-2027-deadlines")).toBe(false);
    expect(out.has("us-mit-deadlines-2027")).toBe(false);
  });
  it("устаревших — заметная, но меньшая часть базы", () => {
    expect(r.outdated.length).toBeGreaterThan(5);
    expect(r.outdated.length).toBeLessThan(r.total / 5);
  });
});
