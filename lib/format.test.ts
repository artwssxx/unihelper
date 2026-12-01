import { describe, expect, it } from "vitest";
import { fmtNum, fmtOf, toneFor } from "./format";

describe("форматирование чисел", () => {
  it("запятая и округление", () => {
    expect(fmtNum(6.5)).toBe("6,5");
    expect(fmtNum(4.8999999999999995)).toBe("4,9");
    expect(fmtNum(7)).toBe("7");
    expect(fmtNum(null)).toBe("—");
    expect(fmtOf(3, 10)).toBe("3 из 10");
  });
  it("один порог тона для всех экранов", () => {
    expect(toneFor(0.8)).toBe("green");
    expect(toneFor(0.5)).toBe("primary");
    expect(toneFor(0.2)).toBe("orange");
    expect(toneFor(null)).toBe("primary");
  });
});
