import { describe, expect, it } from "vitest";
import { scrubReport, scrubScreen } from "./appReport";

describe("app error reports", () => {
  it("removes personal data and secrets", () => {
    const s = scrubReport("TypeError for aziz@example.com +998 90 123-45-67 id 3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c token eyJhbGciOi.eyJzdWIiOi.sigXYZ and abcdefghijklmnopqrstuvwxyz0123456789 at https://unihelper.net/api/x?token=1&a=2", 500);
    expect(s).not.toMatch(/aziz|123-45|3f2a1b4c|eyJ|abcdefghijklmnop|token=1/);
    expect(s).toContain("<email>");
    expect(s).toContain("https://unihelper.net/api/x");
  });
  it("keeps stack frames readable and cuts length", () => {
    expect(scrubReport("at Home (index.tsx:42:7)", 500)).toBe("at Home (index.tsx:42:7)");
    expect(scrubReport("ab ".repeat(300), 100)).toHaveLength(100);
  });
  it("reduces screens to route shapes", () => {
    expect(scrubScreen("/event/abc123?join=1")).toBe("/event/:id");
    expect(scrubScreen("/program/kr-snu-cs")).toBe("/program/kr-snu-cs");
    expect(scrubScreen("/mocks/run")).toBe("/mocks/run");
    expect(scrubScreen("")).toBe("/");
  });
});
