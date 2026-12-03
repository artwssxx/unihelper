import { describe, expect, it } from "vitest";
import { fmtWhen, parseTime, parseWhen, startsAtOf } from "./eventWhen";

const NOW = new Date("2026-12-03T10:00:00+05:00");

describe("дата ивента из текста (по Ташкенту)", () => {
  it("один день: с годом, без года, словами, ISO, относительная", () => {
    expect(parseWhen("12.12.2026", NOW)).toEqual({ date: "2026-12-12" });
    expect(parseWhen("12/12", NOW)).toEqual({ date: "2026-12-12" });
    expect(parseWhen("12 декабря", NOW)).toEqual({ date: "2026-12-12" });
    expect(parseWhen("12 dekabr", NOW)).toEqual({ date: "2026-12-12" });
    expect(parseWhen("12 dec 2027", NOW)).toEqual({ date: "2027-12-12" });
    expect(parseWhen("2026-12-20", NOW)).toEqual({ date: "2026-12-20" });
    expect(parseWhen("завтра", NOW)).toEqual({ date: "2026-12-04" });
    // День уже прошёл в этом году — следующий год.
    expect(parseWhen("5 января", NOW)).toEqual({ date: "2027-01-05" });
    expect(parseWhen("1.12", NOW)).toEqual({ date: "2027-12-01" });
  });
  it("несколько дней подряд и через границу месяца или года", () => {
    expect(parseWhen("12-13.12", NOW)).toEqual({ date: "2026-12-12", endDate: "2026-12-13" });
    expect(parseWhen("15-16-17 декабря", NOW)).toEqual({ date: "2026-12-15", endDate: "2026-12-17" });
    expect(parseWhen("12 и 13 декабря", NOW)).toEqual({ date: "2026-12-12", endDate: "2026-12-13" });
    expect(parseWhen("12–20.12.2026", NOW)).toEqual({ date: "2026-12-12", endDate: "2026-12-20" });
    expect(parseWhen("30.12-2.01", NOW)).toEqual({ date: "2026-12-30", endDate: "2027-01-02" });
    expect(parseWhen("30 декабря - 2 января", NOW)).toEqual({ date: "2026-12-30", endDate: "2027-01-02" });
  });
  it("со временем и диапазоном времени", () => {
    expect(parseWhen("12.12 18:00", NOW)).toEqual({ date: "2026-12-12", time: "18:00" });
    expect(parseWhen("12 декабря в 18:00", NOW)).toEqual({ date: "2026-12-12", time: "18:00" });
    expect(parseWhen("12-13.12 10:00-17:00", NOW)).toEqual({ date: "2026-12-12", endDate: "2026-12-13", time: "10:00", endTime: "17:00" });
  });
  it("ошибки: не подряд, прошлое, нет такого дня, мусор, слишком далеко, плохое время", () => {
    expect(parseWhen("15, 17.12", NOW)).toHaveProperty("error");
    expect(parseWhen("01.11.2026", NOW)).toHaveProperty("error");
    expect(parseWhen("31.02.2027", NOW)).toHaveProperty("error");
    expect(parseWhen("нет", NOW)).toHaveProperty("error");
    expect(parseWhen("12.12.2030", NOW)).toHaveProperty("error");
    expect(parseWhen("12.12 25:00", NOW)).toHaveProperty("error");
  });
});

describe("время", () => {
  it("разные записи", () => {
    for (const s of ["18:00", "18.00", "18", "в 18:00", "18 00", "18ч"]) expect(parseTime(s)).toEqual({ time: "18:00" });
    expect(parseTime("с 10 до 18")).toEqual({ time: "10:00", endTime: "18:00" });
    expect(parseTime("10:00–17:30")).toEqual({ time: "10:00", endTime: "17:30" });
    expect(parseTime("18:00-10:00")).toHaveProperty("error");
    expect(parseTime("утром")).toHaveProperty("error");
  });
});

describe("подпись и начало", () => {
  it("на трёх языках, год — только если не текущий", () => {
    expect(fmtWhen({ date: "2026-12-12", time: "18:00" }, "ru", NOW)).toBe("12 декабря, 18:00");
    expect(fmtWhen({ date: "2026-12-12", endDate: "2026-12-13" }, "ru", NOW)).toBe("12–13 декабря");
    expect(fmtWhen({ date: "2026-11-30", endDate: "2026-12-02", time: "10:00", endTime: "17:00" }, "ru", NOW)).toBe("30 ноября – 2 декабря, 10:00–17:00");
    expect(fmtWhen({ date: "2027-01-05" }, "ru", NOW)).toBe("5 января 2027");
    expect(fmtWhen({ date: "2026-12-12", endDate: "2026-12-13" }, "en", NOW)).toBe("12–13 December");
    expect(fmtWhen({ date: "" }, "uz", NOW)).toBe("Sana aniqlanmoqda");
    expect(fmtWhen({ date: "2026-12-12", endDate: "2026-12-13" }, "uz", NOW)).toBe("12–13-dekabr");
    expect(fmtWhen({ date: "2027-01-05", time: "18:00" }, "uz", NOW)).toBe("5-yanvar, 2027, 18:00");
  });
  it("начало: время по Ташкенту, без времени — полночь, без даты — пусто", () => {
    expect(startsAtOf({ date: "2026-12-12", time: "18:00" })).toBe("2026-12-12T13:00:00.000Z");
    expect(startsAtOf({ date: "2026-12-12" })).toBe("2026-12-11T19:00:00.000Z");
    expect(startsAtOf({ date: "" })).toBe("");
  });
});
