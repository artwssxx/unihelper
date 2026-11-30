import { describe, expect, it } from "vitest";
import { detectLang } from "./detectLang";

describe("язык сообщения ученика", () => {
  it("узбекский латиницей и кириллицей, русский, английский", () => {
    expect(detectLang("Men qaysi universitetlarga topshirsam bo‘ladi?")).toBe("uz");
    expect(detectLang("GKS granti uchun nima kerak")).toBe("uz");
    expect(detectLang("Салом, менга қайси университет тўғри келади?")).toBe("uz");
    expect(detectLang("Что мне подтянуть в первую очередь?")).toBe("ru");
    expect(detectLang("Which universities in Korea should I apply to?")).toBe("en");
    expect(detectLang("IELTS 6.5")).toBeNull();
    expect(detectLang("ok")).toBeNull();
  });
});
