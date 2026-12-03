import { describe, expect, it } from "vitest";
import { getProgram } from "../data/programs";
import { programCost, usdPerYear } from "./costs";
import { combinePrograms, effectiveMine, idsOf, reconcile } from "./programMerge";
import type { Program } from "./types";

const NOW = new Date("2026-12-03T10:00:00");
const base = getProgram("asu")!;
const draft = (over: Partial<Program>): Program => ({
  ...base, name: "Бакалавриат", country: "AT", city: "", isLocal: false, verifiedAt: null, url: null, qsRank: null, acceptanceRate: null,
  typical: { gpa100: null, ielts: null, sat: null }, requirements: { minIelts: null, minGpa100: null, satRequired: false }, languages: null, ...over,
});

// Свой вуз из старой версии (черновик ИИ без costMeta) и тот же вуз в общей базе — как на скриншоте владельца.
const own = draft({ id: "custom-universita-t-vienna-ab12", university: "Universität Vienna", isCustom: true, aiDraft: true, tuitionUsd: 1600, livingUsd: 12000, deadlineNote: "Fall: 15 July; Spring: 15 January" });
const official = usdPerYear(726.72, "EUR", "semester");
const pool = draft({
  id: "pool-at-university-of-vienna", university: "University of Vienna", pooled: true, aiDraft: true, tuitionUsd: official, livingUsd: 0, qsRank: 130,
  costMeta: { tuition: "official", living: "unknown", tuitionSource: "Study in Austria (OeAD), 2026: 726,72 EUR за семестр × 2" },
  deadlineNote: "уточни сроки на сайте вуза", languages: [{ lang: "en", minLevel: null }, { lang: "de", minLevel: null }],
});
const tuWien = draft({ id: "pool-at-vienna-university-of-technology", university: "Vienna University of Technology", pooled: true, aiDraft: true, tuitionUsd: official, costMeta: { tuition: "official", living: "unknown" } });

describe("один вуз — одна карточка", () => {
  it("свой «Universität Vienna» и «University of Vienna» из общей базы склеиваются, TU Wien остаётся отдельно", () => {
    const r = combinePrograms([], [own], [pool, tuWien], NOW);
    expect(r.custom.map((p) => p.id)).toEqual([own.id]);
    expect(r.pooled.map((p) => p.id)).toEqual([tuWien.id]);
    expect(r.aliasOf.get(pool.id)).toBe(own.id);
  });

  it("свой вуз берёт у дубля официальную плату, недостающие поля и языки, но сохраняет своё", () => {
    const [m] = combinePrograms([], [own], [pool], NOW).custom;
    expect(m.id).toBe(own.id);
    expect(m.university).toBe("Universität Vienna");
    expect(programCost(m).tuition).toMatchObject({ usd: official, origin: "official" });
    expect(programCost(m).living).toMatchObject({ usd: 12000, origin: "ai" });
    expect(m.qsRank).toBe(130);
    expect(m.languages?.map((l) => l.lang)).toEqual(["en", "de"]);
    expect(m.deadlineNote).toBe("Fall: 15 July; Spring: 15 January");
    // Цифру, которую ученик ввёл сам, официальная не заменяет.
    const typed = reconcile({ ...own, aiDraft: false, tuitionUsd: 2000 }, pool, NOW);
    expect(programCost(typed).tuition).toMatchObject({ usd: 2000, origin: "user" });
  });

  it("действующие сроки дубля заменяют прошедшие", () => {
    const stale = { ...own, deadlineNote: "Winter 2025: сверить" };
    expect(reconcile(stale, { ...pool, deadlineNote: "Fall: 15 July" }, NOW).deadlineNote).toBe("Fall: 15 July");
  });

  it("вуз из «Моего списка», скрытый как дубль, остаётся в списке под карточкой своего вуза", () => {
    const { aliasOf } = combinePrograms([], [own, { ...pool }], [pool], NOW);
    expect(effectiveMine([pool.id], aliasOf).has(own.id)).toBe(true);
    expect(idsOf(own.id, aliasOf).sort()).toEqual([own.id, pool.id].sort());
  });

  it("каталог эксперта скрывает общую базу, а свой вуз ученика остаётся", () => {
    const tum = getProgram("tum")!;
    const poolTum = draft({ id: "pool-de-technische-universitat-munchen", university: "Technische Universität München", country: "DE", pooled: true });
    const ownTum = draft({ id: "custom-tum-1", university: "TU München", country: "DE", isCustom: true });
    const r = combinePrograms([tum], [ownTum], [poolTum], NOW);
    expect(r.pooled).toEqual([]);
    expect(r.aliasOf.get(poolTum.id)).toBe(tum.id);
    expect(r.custom.map((p) => p.id)).toEqual([ownTum.id]);
  });

  it("дважды добавленный свой вуз — одна карточка; одинаковые названия в разных странах не склеиваются", () => {
    const a = draft({ id: "custom-a", university: "Universität Wien", isCustom: true });
    const b = draft({ id: "custom-b", university: "University of Vienna", isCustom: true });
    const r = combinePrograms([], [a, b], [], NOW);
    expect(r.custom.map((p) => p.id)).toEqual(["custom-a"]);
    expect(r.aliasOf.get("custom-b")).toBe("custom-a");
    const kr = draft({ id: "pool-kr-inha", university: "Inha University", country: "KR", pooled: true });
    expect(combinePrograms([getProgram("inha")!], [], [kr], NOW).pooled.map((p) => p.id)).toEqual(["pool-kr-inha"]);
  });

  it("свежая карточка общей базы важнее сохранённой копии с тем же id", () => {
    const saved = { ...pool, tuitionUsd: 25000, costMeta: undefined };
    const r = combinePrograms([], [saved], [pool], NOW);
    expect(r.pooled).toHaveLength(1);
    expect(r.pooled[0].tuitionUsd).toBe(official);
  });
});
