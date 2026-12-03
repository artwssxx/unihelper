import { describe, expect, it } from "vitest";
import { excerptOf, factProblems, factRow, sameKeyBatches, type FactDraft } from "./factDraft";

describe("черновик факта", () => {
  it("проверяет поле, долю, деньги с валютой и длину цитаты", () => {
    expect(factProblems({ field: "intl_share", value: 0.25 })).toEqual([]);
    expect(factProblems({ field: "intl_share", value: 25 })).toEqual(["доля вне 0..1"]);
    expect(factProblems({ field: "application_fee", value: 75 })).toEqual(["нет валюты ISO в unit"]);
    expect(factProblems({ field: "application_fee", value: 75, unit: "USD" })).toEqual([]);
    expect(factProblems({ field: "students_total", value: 12.5 })).toEqual(["нужно целое число"]);
    expect(factProblems({ field: "nope", value: 1 } as unknown as FactDraft)).toEqual(["поле nope не из словаря"]);
    expect(factProblems({ field: "visa_note", value: "x", excerpt: "a".repeat(251) })).toEqual(["цитата длиннее 250 символов"]);
    expect(factProblems({ field: "visa_note", value: "x", source_url: "ftp://x" })).toEqual(["ссылка источника не http(s)"]);
  });

  it("цитата: пробелы схлопнуты, длинная обрезана до 250", () => {
    expect(excerptOf("  a \n b ")).toBe("a b");
    expect(excerptOf("")).toBeNull();
    expect(excerptOf("x".repeat(400))!.length).toBe(250);
  });

  it("строка для записи: verification_status только если передан", () => {
    expect(factRow("country", "DE", "s", { field: "tertiary_attainment", value: 0.35 })).not.toHaveProperty("verification_status");
    expect(factRow("country", "DE", "s", { field: "tertiary_attainment", value: 0.35, verification_status: "unverified" }).verification_status).toBe("unverified");
  });

  it("пачки с одинаковым набором колонок (иначе upsert отправит NULL в NOT NULL)", () => {
    const a = factRow("country", "DE", "s", { field: "visa_note", value: "x" });
    const b = factRow("country", "FR", "s", { field: "visa_note", value: "y", verification_status: "unverified" });
    const c = factRow("country", "IT", "s", { field: "visa_note", value: "z" });
    expect(sameKeyBatches([a, b, c])).toEqual([[a, c], [b]]);
  });
});
