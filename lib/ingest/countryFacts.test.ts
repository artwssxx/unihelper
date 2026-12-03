import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isFactField } from "@/lib/catalogFacts";
import { COUNTRY_FACT_FIELDS, checkCountryFact, countryFactKey, countryFactRow, type CountryFact } from "./countryFacts";

const base = {
  country: "SE",
  field: "application_fee",
  source_id: "university_admissions_se",
  value: 900,
  unit: "SEK",
  as_of: "2026",
  source_url: "https://www.universityadmissions.se/en/fees-scholarships-residence-permit/pay-your-application-fee/",
  excerpt: "You must pay an application fee of 900 SEK (Swedish kronor) by the deadline indicated in order for your application to be processed.",
  note: "Один сбор за семестр подачи.",
  retrieved_at: "2026-12-03",
};
const reason = (raw: unknown) => {
  const r = checkCountryFact(raw);
  return r.ok ? null : r.reason;
};

describe("факты стран: проверка записи", () => {
  it("валидная запись проходит и превращается в строку catalog_facts", () => {
    const r = checkCountryFact(base);
    expect(r.ok).toBe(true);
    const row = countryFactRow((r as { fact: CountryFact }).fact);
    expect(row).toMatchObject({ entity_type: "country", entity_id: "SE", source_id: "university_admissions_se", field: "application_fee", value: 900, unit: "SEK", verified_at: "2026-12-03T00:00:00Z" });
    expect(row).not.toHaveProperty("review_status");
  });

  it("без ссылки или цитаты, с длинной цитатой — отклоняется", () => {
    expect(reason({ ...base, source_url: null })).toMatch(/source_url/);
    expect(reason({ ...base, excerpt: "" })).toMatch(/excerpt/);
    expect(reason({ ...base, excerpt: undefined })).toMatch(/excerpt/);
    expect(reason({ ...base, excerpt: "x".repeat(251) })).toMatch(/excerpt/);
    expect(reason({ ...base, excerpt: "x".repeat(250) })).toBeNull();
  });

  it("куски цитаты через « … »: каждый не короче 10 символов, без переносов", () => {
    expect(reason({ ...base, excerpt: "You must pay an application fee … of 900 SEK (Swedish kronor)" })).toBeNull();
    expect(reason({ ...base, excerpt: "You must pay an application fee … 900 SEK" })).toMatch(/кусок/);
    expect(reason({ ...base, excerpt: "You must pay an\napplication fee of 900 SEK" })).toMatch(/переносов/);
  });

  it("поле — только страновое из словаря; вид значения и валюта — по словарю", () => {
    expect(reason({ ...base, field: "students_total" })).toMatch(/field/);
    expect(reason({ ...base, field: "made_up_field" })).toMatch(/field/);
    expect(reason({ ...base, unit: null })).toMatch(/валют/);
    expect(reason({ ...base, unit: "kr" })).toMatch(/unit/);
    expect(reason({ ...base, value: "900 крон" })).toMatch(/сумма/);
    expect(reason({ ...base, field: "tuition_note", value: "Free for EU citizens", unit: null })).toMatch(/по-русски/);
    expect(reason({ ...base, field: "tuition_note", value: "Бесплатно для граждан ЕС", unit: "SEK" })).toMatch(/валют/);
    expect(reason({ ...base, field: "tuition_note", value: "Бесплатно для граждан ЕС", unit: null })).toBeNull();
  });

  it("диапазон: хотя бы одна граница, min ≤ max", () => {
    const range = { ...base, field: "living_cost_month", unit: "EUR" };
    expect(reason({ ...range, value: { min: 500, max: 800 } })).toBeNull();
    expect(reason({ ...range, value: { min: 800, max: 500 } })).toMatch(/min больше max/);
    expect(reason({ ...range, value: {} })).toMatch(/диапазон/);
    expect(reason({ ...range, value: { min: 500, avg: 600 } })).not.toBeNull();
    const row = countryFactRow((checkCountryFact({ ...range, value: { max: 800 } }) as { fact: CountryFact }).fact);
    expect(row.value).toEqual({ min: null, max: 800 });
  });

  it("год в as_of, русское пояснение, ссылка с сайта источника", () => {
    expect(reason({ ...base, as_of: "сейчас" })).toMatch(/as_of/);
    expect(reason({ ...base, as_of: "осень 2027" })).toBeNull();
    expect(reason({ ...base, note: "One fee per semester." })).toMatch(/note/);
    expect(reason({ ...base, source_url: "https://www.example.com/fees" })).toMatch(/сайта источника/);
    expect(reason({ ...base, source_id: "official_pages", source_url: "https://www.example.gov/fees" })).toBeNull();
    expect(reason({ ...base, country: "uz" })).toMatch(/country/);
  });

  it("ключ повтора — страна + источник + поле", () => {
    expect(countryFactKey(base as CountryFact)).toBe("SE|university_admissions_se|application_fee");
  });
});

describe("данные data/catalog/country_facts", () => {
  const dir = join(process.cwd(), "data/catalog/country_facts");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  const all = files.flatMap((f) => (JSON.parse(readFileSync(join(dir, f), "utf8")) as unknown[]).map((raw, i) => ({ where: `${f}#${i}`, raw })));

  it("все поля списка есть в словаре catalogFacts", () => {
    for (const f of COUNTRY_FACT_FIELDS) expect(isFactField(f)).toBe(true);
  });

  it("каждая запись проходит проверку, ключи не повторяются", () => {
    expect(all.length).toBeGreaterThan(0);
    const bad = all.map(({ where, raw }) => ({ where, r: checkCountryFact(raw) })).filter((x) => !x.r.ok).map((x) => `${x.where}: ${(x.r as { reason: string }).reason}`);
    expect(bad).toEqual([]);
    const keys = all.map(({ raw }) => countryFactKey(raw as CountryFact));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
