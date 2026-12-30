import { describe, expect, it } from "vitest";
import { mdToTgHtml, splitMessage, TG_TEXT_LIMIT } from "./longText";

const para = (n: number, word = "слово") => Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ") + ".";

describe("splitMessage: длинный ответ в Telegram", () => {
  it("короткий текст — одно сообщение без нумерации", () => {
    expect(splitMessage("Привет! Короткий ответ.")).toEqual(["Привет! Короткий ответ."]);
    expect(splitMessage("   ")).toEqual([]);
  });

  it("длинный — несколько частей по абзацам, каждая в лимите, с нумерацией", () => {
    const text = [para(300), para(300), para(300)].join("\n\n");
    const parts = splitMessage(text, { limit: 3000 });
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(TG_TEXT_LIMIT);
    expect(parts[0]).toMatch(/\n\n1\/\d$/);
    expect(parts[parts.length - 1]).toMatch(new RegExp(`${parts.length}/${parts.length}$`));
    // Ничего не потерялось: все слова на месте и по порядку.
    const back = parts.map((p) => p.replace(/\n\n\d\/\d$/, "")).join(" ").replace(/\s+/g, " ");
    expect(back).toBe(text.replace(/\s+/g, " "));
  });

  it("абзацы не режутся посередине, если влезают", () => {
    const a = para(200, "альфа");
    const b = para(200, "бета");
    const parts = splitMessage(`${a}\n\n${b}`, { limit: Math.max(a.length, b.length) + 10 });
    expect(parts).toHaveLength(2);
    expect(parts[0]!.startsWith(a)).toBe(true);
    expect(parts[1]!.startsWith(b)).toBe(true);
  });

  it("ссылки и слова не режутся", () => {
    const url = "https://www.sciencespo.fr/admissions/en/undergraduate/foreign-secondary-schools/";
    const text = Array.from({ length: 120 }, (_, i) => `Факт номер ${i} с источником ${url}`).join(". ");
    const parts = splitMessage(text, { limit: 2000, maxParts: 10 });
    for (const p of parts) {
      const body = p.replace(/\n\n\d\/\d$/, "");
      expect(body.length).toBeLessThanOrEqual(2000);
      for (const w of body.split(/\s+/)) if (w.startsWith("https://")) expect(w.replace(/[.,]$/, "")).toBe(url);
    }
  });

  it("не больше maxParts: лишнее обрезано по предложению с «…»", () => {
    const text = Array.from({ length: 10 }, () => para(250)).join("\n\n");
    const parts = splitMessage(text, { limit: 1500, maxParts: 3 });
    expect(parts).toHaveLength(3);
    expect(parts[2]).toMatch(/…\n\n3\/3$/);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(1500 + 8);
  });
});

describe("mdToTgHtml: формат ответа для Telegram", () => {
  it("ссылки и жирный — в HTML Telegram, остальное экранировано", () => {
    expect(mdToTgHtml("**Сроки:** до 1 марта ([Sciences Po](https://www.sciencespo.fr/a?b=1&c=2)) <важно>"))
      .toBe('<b>Сроки:</b> до 1 марта (<a href="https://www.sciencespo.fr/a?b=1&amp;c=2">Sciences Po</a>) &lt;важно&gt;');
  });
  it("заголовки и непарные звёздочки убираются, голые ссылки остаются как есть", () => {
    expect(mdToTgHtml("## План\nшаг **один\nhttps://x.uz")).toBe("План\nшаг один\nhttps://x.uz");
  });
});
