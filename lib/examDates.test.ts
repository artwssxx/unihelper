import { describe, expect, it } from "vitest";
import { nextSatDates, satDatesText } from "./examDates";

describe("даты SAT", () => {
  it("ближайшие даты до срока и подпись с регистрацией", () => {
    const d = nextSatDates("2026-12-29", "2027-06-30");
    expect(d.map((x) => x.date)).toEqual(["2027-03-06", "2027-05-01", "2027-06-05"]);
    expect(satDatesText(d.slice(0, 1))).toBe("6 марта 2027 (регистрация до 19 февраля)");
  });
  it("после закрытия регистрации дата не предлагается; ожидаемые помечены", () => {
    expect(nextSatDates("2027-02-25", null, 1)[0].date).toBe("2027-05-01");
    expect(satDatesText(nextSatDates("2027-06-10", null, 1))).toContain("ожидаемая дата");
  });
});
