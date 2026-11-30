import { describe, expect, it } from "vitest";
import { stripThoughts, thoughtFilter } from "./thoughts";

describe("рассуждения модели в ответе", () => {
  it("целый ответ: блоки вырезаются, незакрытый — значит ответа ещё нет", () => {
    expect(stripThoughts("<thought>план…</thought>\n\nОтвет.")).toBe("Ответ.");
    expect(stripThoughts('<thought>a</thought>{"x":1}')).toBe('{"x":1}');
    expect(stripThoughts("<thought>только рассуждение")).toBe("");
    expect(stripThoughts("Обычный ответ")).toBe("Обычный ответ");
  });
  it("поток: теги, разорванные по кускам, не попадают к ученику", () => {
    const f = thoughtFilter();
    const parts = ["<tho", "ught>думаю ", "о вузах</thou", "ght>\n", "При", "вет! <b>", "ok"];
    const out = parts.map((p) => f.feed(p)).join("") + f.flush();
    expect(out).toBe("Привет! <b>ok");
    const g = thoughtFilter();
    expect(["Сразу ", "ответ"].map((p) => g.feed(p)).join("") + g.flush()).toBe("Сразу ответ");
    const h = thoughtFilter();
    expect(h.feed("<thought>без конца") + h.flush()).toBe("");
  });
});
