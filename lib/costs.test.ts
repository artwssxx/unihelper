import { describe, expect, it } from "vitest";
import europe from "../data/catalog/country_facts/europe.json";
import asia from "../data/catalog/country_facts/asia.json";
import { getProgram } from "../data/programs";
import { COUNTRY_COSTS, countryTuition, programCost, usdPerYear } from "./costs";
import type { Program } from "./types";
import { programFromProfile, type UniProfile } from "./uniProfile";
import { withOfficialFacts, type UniFacts } from "./uniFacts";
import { CHECK_DEADLINES } from "./deadlines";

type Fact = { country: string; field: string; value: unknown; unit: string | null; source_url: string };
const FACTS = [...europe, ...asia] as Fact[];
const fact = (country: string, field: string) => FACTS.find((f) => f.country === country && f.field === field);

/** Карточка ИИ, как в uni_profiles: по умолчанию ИИ ничего не знает о деньгах. */
const aiProfile =(over: Partial<UniProfile> = {}): UniProfile => ({
  known: true, confidence: "high", summary: "", city: "Vienna", website: "https://www.univie.ac.at", type: "public", founded: 1365, students: 90000,
  qsRank: 130, theRank: null, acceptanceRate: null, languages: ["German", "English"], tuitionUsd: null, livingUsd: null, applicationFeeUsd: null,
  intakes: ["October"], deadlines: [{ round: "Winter 2025", date: "сверить" }, { round: "Spring 2025", date: "сверить" }],
  requirements: { minIelts: 6, minToefl: null, satPolicy: null, minGpa100: null, documents: [] }, typical: { ielts: null, sat: null, gpa100: null },
  scholarships: [], funding: { type: "none", basis: "none", needBlindIntl: null, note: "" }, strongMajors: [], majorsOffered: ["cs"],
  howToApply: { platform: null, steps: [] }, links: [], caveats: "", ...over,
});
const NOW = new Date("2026-12-03T10:00:00");

describe("официальные цифры стран совпадают с источниками каталога", () => {
  it("проживание в месяц — как в data/catalog/country_facts", () => {
    for (const [c, v] of Object.entries(COUNTRY_COSTS)) {
      if (!v.living) continue;
      const f = fact(c, "living_cost_month")!;
      expect(f, c).toBeTruthy();
      expect(f.value).toEqual({ min: v.living.min, max: v.living.max });
      expect(f.unit).toBe(v.living.currency);
      expect(f.source_url).toBe(v.living.url);
    }
  });
  it("плата в государственных вузах: Австрия — за семестр, Япония — за первый год", () => {
    expect(String(fact("AT", "tuition_note")!.value)).toContain("726,72 EUR за семестр");
    expect(fact("AT", "tuition_note")!.source_url).toBe(COUNTRY_COSTS.AT.publicTuition!.url);
    expect((fact("JP", "tuition_public_bachelor")!.value as { min: number }).min).toBe(COUNTRY_COSTS.JP.publicTuition!.min);
  });
  it("период нормализуется в год: семестр × 2, месяц × 12", () => {
    expect(usdPerYear(726.72, "EUR", "semester")).toBe(Math.round((726.72 * 2 * 1.16) / 10) * 10);
    expect(usdPerYear(992, "EUR", "month")).toBe(Math.round((992 * 12 * 1.16) / 10) * 10);
    expect(usdPerYear(1000, "USD", "year")).toBe(1000);
  });
});

describe("стоимость из карточки ИИ: без выдуманных сумм", () => {
  it("ИИ не знает стоимость → «нет данных», а не 15 000 + 10 000", () => {
    const p = programFromProfile({ name: "Some Private University", country: "AT", web: null }, aiProfile({ type: "private" }), "cs", NOW);
    const c = programCost(p);
    expect(c.tuition.usd).toBeNull();
    expect(c.living.usd).toBeNull();
    expect(c.total).toBeNull();
    expect(p.tuitionUsd + p.livingUsd).not.toBe(25000);
  });

  it("государственный университет Австрии — официальная плата страны важнее ИИ, с источником", () => {
    const official = usdPerYear(726.72, "EUR", "semester");
    for (const tuition of [null, 1600]) {
      const p = programFromProfile({ name: "University of Vienna", country: "AT", web: null }, aiProfile({ tuitionUsd: tuition }), "cs", NOW);
      expect(p.tuitionUsd).toBe(official);
      expect(programCost(p).tuition).toMatchObject({ usd: official, origin: "official" });
      expect(programCost(p).tuition.source).toContain("Study in Austria");
      expect(programCost(p).tuition.source).toContain("726,72 EUR за семестр × 2");
    }
    // Прикладные и частные вузы ставят свою плату — оставляем цифру ИИ.
    expect(countryTuition("AT", "public", "FH Campus Wien")).toBeNull();
    expect(countryTuition("AT", "private", "MCI-Management Center Innsbruck")).toBeNull();
    expect(countryTuition("DE", "public", "Technische Universität München")).toBeNull();
  });

  it("проживание в Германии — официальная сумма DAAD вместо оценки ИИ; каталог эксперта не трогаем", () => {
    const p = programFromProfile({ name: "Humboldt-Universität zu Berlin", country: "DE", web: null }, aiProfile({ tuitionUsd: 0, livingUsd: 12000 }), "cs", NOW);
    const c = programCost(p);
    expect(c.living).toMatchObject({ usd: usdPerYear(992, "EUR", "month"), origin: "official" });
    expect(c.living.source).toContain("Study in Germany (DAAD)");
    expect(c.tuition).toMatchObject({ usd: 0, origin: "ai" });
    const tum = getProgram("tum")!;
    expect(programCost(tum)).toMatchObject({ total: tum.tuitionUsd + tum.livingUsd, living: { origin: "catalog", usd: tum.livingUsd } });
  });

  it("свою цифру ученика не заменяем; диапазон страны — с низом и верхом", () => {
    const p = programFromProfile({ name: "Charles University", country: "CZ", web: null }, aiProfile({ tuitionUsd: 5000 }), "cs", NOW);
    const c = programCost(p);
    expect(c.living).toMatchObject({ low: usdPerYear(500, "EUR", "month"), usd: usdPerYear(800, "EUR", "month"), origin: "official" });
    expect(c.lowTotal).toBe(5000 + usdPerYear(500, "EUR", "month"));
    const mine = { ...p, livingUsd: 4000, costMeta: { ...p.costMeta!, living: "user" as const } };
    expect(programCost(mine).living).toMatchObject({ usd: 4000, origin: "user" });
  });

  it("старая запись с подставленными 15 000 + 10 000 — «нет данных»", () => {
    const legacy = { ...getProgram("asu")!, id: "custom-x", isCustom: true, aiDraft: true, country: "AT", tuitionUsd: 15000, livingUsd: 10000 } as Program;
    expect(programCost(legacy).total).toBeNull();
    // Цифры, которые ввёл ученик (не черновик ИИ), — его.
    expect(programCost({ ...legacy, aiDraft: false }).total).toBe(25000);
  });

  it("прошедшие наборы из карточки ИИ не попадают в сроки программы", () => {
    const p = programFromProfile({ name: "University of Vienna", country: "AT", web: null }, aiProfile(), "cs", NOW);
    expect(p.deadlineNote).toBe(CHECK_DEADLINES);
    const q = programFromProfile({ name: "University of Vienna", country: "AT", web: null }, aiProfile({ deadlines: [{ round: "Fall", date: "15 July" }, { round: "Winter 2025", date: "1 September" }] }), "cs", NOW);
    expect(q.deadlineNote).toBe("Fall: 15 July");
  });
});

describe("официальная плата из фактов каталога", () => {
  const base: UniFacts = { instId: "x", programs: null, altName: null, city: null, founded: null, acronym: null, us: null, ai: null };
  const ai = programFromProfile({ name: "Yonsei University", country: "KR", web: null }, aiProfile({ type: "private", tuitionUsd: 8000, city: "Seoul" }), "cs", NOW);

  it("средняя плата вуза (Academy Info) заменяет оценку ИИ и подписана", () => {
    const r = withOfficialFacts(ai, { ...base, keyFacts: [{ field: "tuition_avg", value: 9000000, unit: "KRW", unverified: false }] });
    expect(r.tuitionUsd).toBe(usdPerYear(9000000, "KRW", "year"));
    expect(programCost(r).tuition.origin).toBe("official");
    expect(programCost(r).tuition.source).toMatch(/9\s000\s000 KRW в год/);
  });
  it("непроверенный факт, неизвестная валюта и ввод ученика — без замены", () => {
    expect(withOfficialFacts(ai, { ...base, keyFacts: [{ field: "tuition_avg", value: 9000000, unit: "KRW", unverified: true }] }).tuitionUsd).toBe(8000);
    expect(withOfficialFacts(ai, { ...base, keyFacts: [{ field: "tuition_avg", value: 9000, unit: "GBP", unverified: false }] }).tuitionUsd).toBe(8000);
    const mine = { ...ai, costMeta: { ...ai.costMeta!, tuition: "user" as const } };
    expect(withOfficialFacts(mine, { ...base, keyFacts: [{ field: "tuition_avg", value: 9000000, unit: "KRW", unverified: false }] }).tuitionUsd).toBe(8000);
  });
  it("College Scorecard заполняет неизвестную плату", () => {
    const unknown = programFromProfile({ name: "Purdue University", country: "US", web: null }, aiProfile({ type: "public" }), "cs", NOW);
    const r = withOfficialFacts(unknown, { ...base, us: { acceptance: 0.5, sat25: null, sat75: null, undergrads: null, intlShare: null, tuition: 28794, total: null, control: "public", release: null } });
    expect(programCost(r).tuition).toMatchObject({ usd: 28794, origin: "official" });
    expect(programCost(r).tuition.source).toContain("College Scorecard");
  });
});
