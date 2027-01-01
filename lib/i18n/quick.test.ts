import { describe, expect, it } from "vitest";
import { collectQueries, QUICK_LIMITS, translateMany } from "./quick";

const dict = { "Повестка": "Agenda", "Регистрация до": "Registration deadline", "Осталось # дн.": "# days left", "Комитеты": "Committees" };

describe("быстрый перевод", () => {
  it("переводит пачку строк, включая числа и составные строки; ненайденное не возвращает", () => {
    const out = translateMany(dict, ["Повестка", "Осталось 3 дн.", "Повестка · Комитеты", "Нет в словаре", "EVR MUN"]);
    expect(out).toEqual({ "Повестка": "Agenda", "Осталось 3 дн.": "3 days left", "Повестка · Комитеты": "Agenda · Committees" });
  });

  it("не принимает мусор и держит лимиты", () => {
    expect(translateMany(dict, "Повестка")).toEqual({});
    expect(translateMany(dict, [1, null, "Повестка"])).toEqual({ "Повестка": "Agenda" });
    const many = Array.from({ length: QUICK_LIMITS.items + 50 }, () => "Повестка");
    expect(Object.keys(translateMany(dict, many))).toEqual(["Повестка"]);
    expect(translateMany(dict, ["П".repeat(QUICK_LIMITS.chars + 1)])).toEqual({});
  });

  it("собирает только русские строки без повторов и ничего не переводит при сборе", () => {
    const asked: (string | null)[] = [];
    let stopped = false;
    const q = collectQueries((look) => {
      for (const s of ["Повестка", "Agenda", "Повестка", "Комитеты", "12:00"]) asked.push(look(s));
      return { stop: () => { stopped = true; } };
    });
    expect(q).toEqual(["Повестка", "Комитеты"]);
    expect(asked.every((x) => x === null)).toBe(true);
    expect(stopped).toBe(true);
  });
});
