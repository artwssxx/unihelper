import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanPath, TG_LEARN_BIG, TG_LEARN_SMALL, TG_S, TG_TABS, tgBackFallback, tgBackInApp, tgMoreGroups, tgShowBack, tgTabFor, tgTheme, tgVersionAtLeast } from "./tgShell";

describe("tgTabFor", () => {
  it("вкладки по своим разделам", () => {
    expect(tgTabFor("/dashboard")).toBe("home");
    expect(tgTabFor("/programs")).toBe("programs");
    expect(tgTabFor("/programs?open=x")).toBe("programs");
    expect(tgTabFor("/events")).toBe("events");
    expect(tgTabFor("/events?ev=abc&join=1")).toBe("events");
    expect(tgTabFor("/more")).toBe("more");
  });
  it("учёба — у «Учиться», с вложенными страницами", () => {
    for (const p of ["/mocks", "/mocks/speaking", "/mocks/report", "/assistant", "/lessons", "/lessons/abc", "/lessons/review", "/flashcards", "/essays", "/timer"]) {
      expect(tgTabFor(p)).toBe("learn");
    }
  });
  it("остальное — «Ещё», без ложных совпадений по началу слова", () => {
    expect(tgTabFor("/profile")).toBe("more");
    expect(tgTabFor("/roadmap")).toBe("more");
    expect(tgTabFor("/diary")).toBe("more");
    expect(tgTabFor("/support")).toBe("more");
    expect(tgTabFor("/eventsx")).toBe("more");
    expect(tgTabFor("/mocksy")).toBe("more");
    expect(tgTabFor("/programs/")).toBe("programs");
  });
});

describe("кнопка «Назад»", () => {
  it("на корнях вкладок не нужна", () => {
    for (const p of ["/dashboard", "/programs", "/events", "/more", "/tg", "/dashboard/", "/events?ev=1"]) expect(tgShowBack(p)).toBe(false);
  });
  it("на разделах и вложенных страницах — нужна", () => {
    for (const p of ["/mocks", "/profile", "/lessons/review", "/community/chats", "/quiz"]) expect(tgShowBack(p)).toBe(true);
  });
  it("открытый лист закрывается «Назад» и на корне", () => {
    expect(tgShowBack("/dashboard", true)).toBe(true);
  });
  it("шаг назад — только на свою страницу, не на вход /tg и не наружу", () => {
    const o = "https://unihelper.net";
    expect(tgBackInApp("https://unihelper.net/dashboard", o)).toBe(true);
    expect(tgBackInApp("https://unihelper.net/tgx", o)).toBe(true);
    expect(tgBackInApp("https://unihelper.net/tg?to=mocks", o)).toBe(false);
    expect(tgBackInApp("about:blank", o)).toBe(false);
    expect(tgBackInApp("https://t.me/bot", o)).toBe(false);
    expect(tgBackInApp(null, o)).toBe(false);
  });
  it("без истории — на раздел выше или корень вкладки", () => {
    expect(tgBackFallback("/lessons/review")).toBe("/lessons");
    expect(tgBackFallback("/community/chats/42")).toBe("/community");
    expect(tgBackFallback("/mocks")).toBe("/dashboard");
    expect(tgBackFallback("/profile")).toBe("/more");
    expect(tgBackFallback("/quiz?next=/x")).toBe("/more");
  });
});

describe("разделы", () => {
  it("лист «Учиться» — как в приложении: моки и Юни крупно, ниже плитки", () => {
    expect(TG_LEARN_BIG.map((s) => s.key)).toEqual(["mocks", "yuni"]);
    expect(TG_LEARN_SMALL.map((s) => s.key)).toEqual(["lessons", "flash", "speaking", "interview", "essays", "review", "notes", "timer"]);
  });
  it("«Сообщить о проблеме» — в «Ещё» у всех", () => {
    for (const parent of [false, true]) expect(tgMoreGroups(parent).flatMap((g) => g.items).some((s) => s.key === "support")).toBe(true);
  });
  it("«Кабинет родителя» — только родителю", () => {
    expect(tgMoreGroups(false).flatMap((g) => g.items).some((s) => s.key === "parent")).toBe(false);
    expect(tgMoreGroups(true).flatMap((g) => g.items).some((s) => s.key === "parent")).toBe(true);
  });
  it("каждая ссылка ведёт на существующую страницу кабинета", () => {
    const hrefs = [...Object.values(TG_S).map((s) => s.href), ...TG_TABS.flatMap((t) => (t.href ? [t.href] : []))];
    for (const h of hrefs) {
      const dir = path.join(process.cwd(), "app", "(app)", ...cleanPath(h).split("/").filter(Boolean));
      expect(existsSync(path.join(dir, "page.tsx")), h).toBe(true);
    }
  });
});

describe("тема и версии", () => {
  it("«Как в Telegram» берёт тему Telegram, выбор ученика важнее", () => {
    expect(tgTheme("auto", "dark")).toBe("dark");
    expect(tgTheme(null, "light")).toBe("light");
    expect(tgTheme(undefined, undefined)).toBe("light");
    expect(tgTheme("light", "dark")).toBe("light");
    expect(tgTheme("dark", "light")).toBe("dark");
  });
  it("версии Bot API сравниваются по числам", () => {
    expect(tgVersionAtLeast("7.10", "7.7")).toBe(true);
    expect(tgVersionAtLeast("7.6", "7.7")).toBe(false);
    expect(tgVersionAtLeast("8.0", "7.10")).toBe(true);
    expect(tgVersionAtLeast("6.0", "6.1")).toBe(false);
    expect(tgVersionAtLeast("6.1", "6.1")).toBe(true);
    expect(tgVersionAtLeast(undefined, "6.1")).toBe(false);
  });
});
