import { describe, expect, it } from "vitest";
import { uniKey } from "./uniName";

describe("ключ названия вуза", () => {
  it("находит дубли с общими словами", () => {
    expect(uniKey("Akfa")).toBe(uniKey("Akfa University"));
    expect(uniKey("Amity")).toBe(uniKey("Amity University Tashkent"));
    expect(uniKey("Inha University in Tashkent")).toBe(uniKey("Inha"));
    expect(uniKey("Westminster International University in Tashkent")).toBe(uniKey("Westminster"));
  });
  it("разные вузы остаются разными", () => {
    expect(uniKey("Tashkent State University of Economics")).not.toBe(uniKey("Tashkent State Technical University"));
    expect(uniKey("Seoul National University")).not.toBe(uniKey("Pusan National University"));
  });
  it("название только из общих слов не превращается в пустую строку", () => {
    expect(uniKey("Tashkent University")).toBe("tashkent university");
  });
});
