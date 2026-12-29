import { describe, expect, it } from "vitest";
import type { UniFacts } from "./uniFacts";
import { catalogProgramStats, catalogSource, factChips, factSourceNote, tuitionYearly, uniTypeOf, type CatalogProgram } from "./uniView";

const facts = (over: Partial<UniFacts>): UniFacts => ({ instId: null, programs: null, altName: null, city: null, founded: null, acronym: null, us: null, ai: null, ...over });
const us = { acceptance: 0.04, sat25: 1500, sat75: 1580, undergrads: 7000, intlShare: 0.12, tuition: 59000, total: 83000, control: "private_nonprofit" as const, release: "2026-05-01" };

describe("факты вуза в карточке списка", () => {
  it("официальная статистика США важнее карточки ИИ и подписана своим источником", () => {
    const r = factChips(facts({ us, ai: { type: "private", qsRank: 5, tuitionUsd: 60000, students: 20000, summary: "..." } }));
    expect(r.source).toBe("us");
    expect(r.chips.map((c) => c.k)).toEqual(["Принимают", "SAT поступивших", "Обучение", "Студентов"]);
    expect(r.chips[0].v).toBe("≈ 4% заявок");
    expect(factSourceNote(r.source, true)).toMatch(/College Scorecard.*описание собрано ИИ/);
  });

  it("факты источников (плата, проходной балл) — отдельно от ИИ; длинные значения обрезаются", () => {
    const r = factChips(facts({ keyFacts: [
      { field: "tuition_intl", value: { min: 5000, max: 9000 }, unit: "USD", unverified: false },
      { field: "recognized_by", value: "x".repeat(60), unit: null, unverified: true },
      { field: "unknown_field", value: 1, unit: null, unverified: false },
    ], ai: { type: null, qsRank: 300, tuitionUsd: null, students: null, summary: null } }));
    expect(r.source).toBe("src");
    expect(r.chips).toHaveLength(2);
    expect(r.chips[0]).toMatchObject({ k: "Обучение для иностранцев" });
    expect(r.chips[1].v.length).toBeLessThanOrEqual(41);
    expect(r.chips[1].hint).toMatch(/не проверено/);
  });

  it("только карточка ИИ — с пометкой «собрано ИИ»; ничего нет — пусто", () => {
    const r = factChips(facts({ ai: { type: "public", qsRank: 120, tuitionUsd: 4000, students: 30500.4, summary: null } }));
    expect(r.source).toBe("ai");
    expect(r.chips.map((c) => c.k)).toEqual(["QS", "Обучение", "Студентов"]);
    expect(r.chips[0].v).toBe("#120");
    expect(r.chips[1].v).toMatch(/^≈ \$4\s000 в год$/);
    expect(r.chips[2].v).toMatch(/^≈ 30\s500$/);
    expect(factSourceNote("ai", false)).toMatch(/ИИ/);
    expect(factChips(null)).toEqual({ chips: [], source: null });
    expect(factSourceNote(null, false)).toBeNull();
  });

  it("тип вуза: официальный (США) важнее ИИ", () => {
    expect(uniTypeOf(facts({ us: { ...us, control: "public" }, ai: { type: "private", qsRank: null, tuitionUsd: null, students: null, summary: null } }))).toBe("государственный");
    expect(uniTypeOf(facts({ ai: { type: "private", qsRank: null, tuitionUsd: null, students: null, summary: null } }))).toBe("частный");
    expect(uniTypeOf(null)).toBeNull();
  });
});

const prog = (over: Partial<CatalogProgram>): CatalogProgram => ({
  id: "p1", name: "Licence Informatique", degree_level: "bachelor", field: null, city: null, duration_months: null, study_mode: null, official_url: null,
  tuition_min: null, tuition_max: null, currency: null, academic_year: null, source_id: "parcoursup", extra: {}, ...over,
});

describe("программы национальных баз", () => {
  it("Parcoursup: доля получивших предложение, места, заявки", () => {
    const s = catalogProgramStats(prog({ extra: { access_rate: 37.6, capacity: 120, applications: 4210 } }));
    expect(s.map((x) => x.k)).toEqual(["Предложение получили", "Мест", "Заявок"]);
    expect(s[0].v).toBe("38% кандидатов");
  });

  it("CRICOS: годовая плата в австралийских долларах и весь курс", () => {
    const s = catalogProgramStats(prog({ source_id: "cricos", tuition_min: 120000, currency: "AUD", extra: { annual_tuition: 40000 } }));
    expect(s[0].k).toBe("Обучение");
    expect(s[1].k).toBe("Весь курс");
    expect(s.some((x) => x.k.startsWith("Плата"))).toBe(false);
  });

  it("плата «за год» — только если источник так подписал", () => {
    expect(tuitionYearly({ tuition_note: null })).toBe(true);
    expect(tuitionYearly({ tuition_note: "за учебный год" })).toBe(true);
    expect(tuitionYearly({ tuition_note: "период не подписан источником" })).toBe(false);
    const s = catalogProgramStats(prog({ source_id: "uzbmb_otm", tuition_min: 12000000, currency: "UZS", tuition_note: "за весь курс" }));
    expect(s.find((x) => x.k.startsWith("Плата"))?.k).toBe("Плата");
  });

  it("подпись источника: своя или из реестра", () => {
    expect(catalogSource({ source_id: "cricos" }).known).toBe(true);
    expect(catalogSource({ source_id: "xx", data_sources: [{ name: "Registry", license: "CC0" }] })).toEqual({ label: "Registry (CC0)", known: false });
    expect(catalogSource({ source_id: "xx", data_sources: null })).toEqual({ label: "xx", known: false });
  });
});
