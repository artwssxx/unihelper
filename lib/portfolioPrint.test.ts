import { describe, expect, it } from "vitest";
import type { PortfolioSnapshot } from "./portfolio";
import { portfolioHtml } from "./portfolioPrint";

const snap = (over: Partial<PortfolioSnapshot> = {}): PortfolioSnapshot => ({
  name: "Азиз Каримов",
  headline: "IT и Computer Science · Ташкент",
  template: "minimal",
  accent: "#2F62E8",
  font: "sans",
  hideBadge: false,
  sections: [
    { id: "about", title: "О себе", kind: "text", text: "Люблю алгоритмы.\n\nДелаю бота для школы." },
    { id: "projects", title: "Проекты", kind: "projects", projects: [{ title: "Бот расписания", text: "500 учеников" }] },
    { id: "skills", title: "Навыки", kind: "skills", items: ["Python", "C++"] },
    { id: "links", title: "Ссылки", kind: "links", links: [{ label: "GitHub", url: "https://github.com/aziz" }, { label: "Плохая", url: "javascript:alert(1)" }] },
    { id: "empty", title: "Пусто", kind: "list", items: [] },
  ],
  ...over,
});

describe("portfolioHtml", () => {
  it("печатает имя, заголовок и разделы по порядку", () => {
    const h = portfolioHtml(snap());
    expect(h).toContain("<h1>Азиз Каримов</h1>");
    expect(h.indexOf("О себе")).toBeLessThan(h.indexOf("Проекты"));
    expect(h).toContain("<p>Люблю алгоритмы.</p><p>Делаю бота для школы.</p>");
    expect(h).toContain("<h3>Бот расписания</h3>");
    expect(h).toContain("<span>Python</span>");
  });

  it("пустые разделы пропускает", () => {
    expect(portfolioHtml(snap())).not.toContain("Пусто");
  });

  it("экранирует текст ученика", () => {
    const h = portfolioHtml(snap({ name: "<script>x</script>", sections: [{ id: "about", title: "О себе", kind: "text", text: "a & b <img src=x onerror=1>" }] }));
    expect(h).not.toContain("<script>x");
    expect(h).toContain("&lt;script&gt;");
    expect(h).toContain("a &amp; b &lt;img src=x onerror=1&gt;");
  });

  it("ссылки — только http(s)", () => {
    const h = portfolioHtml(snap());
    expect(h).toContain('href="https://github.com/aziz"');
    expect(h).not.toContain("javascript:");
  });

  it("неверный акцент заменяет на синий", () => {
    expect(portfolioHtml(snap({ accent: "red;}body{display:none" }))).toContain("#2F62E8");
    expect(portfolioHtml(snap({ accent: "red;}body{display:none" }))).not.toContain("display:none");
  });

  it("подпись и адрес внизу; скрытая подпись не печатается", () => {
    const h = portfolioHtml(snap(), { url: "https://unihelper.net/p/aziz", badge: "Сделано в UniHelper" });
    expect(h).toContain("unihelper.net/p/aziz");
    expect(h).toContain("Сделано в UniHelper");
    expect(portfolioHtml(snap({ hideBadge: true }), { badge: "Сделано в UniHelper" })).not.toContain("Сделано в UniHelper");
    expect(portfolioHtml(snap({ hideBadge: true }))).not.toContain("<footer>");
  });

  it("шрифт с засечками по выбору ученика", () => {
    expect(portfolioHtml(snap({ font: "serif" }))).toContain("Georgia");
  });
});
