import { describe, expect, it } from "vitest";
import type { ActivityItem } from "./activities";
import type { PortfolioState } from "./clientStore";
import { buildSnapshot, normalizePortfolio } from "./portfolio";
import {
  applyDraft, attendedLines, blockSummary, cleanSlug, defaultPortfolio, hiddenReason, initialsOf, isHex, isMinor, linkOk, moveBy, moveTo,
  portfolioAccess, publishError, siteUrl, slugProblem, slugify, snapshotFor, snapshotKey, splitSkills, templateLocked, testsLine,
} from "./portfolioKit";
import type { Profile } from "./types";

const profile = {
  grade: 10, city: "Ташкент", major: "cs", majors: ["cs"], ielts: 6.5, sat: null, achievementsText: "Олимпиада по информатике, город",
} as unknown as Profile;

const act = (o: Partial<ActivityItem>): ActivityItem => ({
  id: o.id ?? "a1", kind: "activity", category: "academic", title: "", organization: "", description: "", grades: [], hoursPerWeek: null, weeksPerYear: null, level: null, updatedAt: "2026-01-01", ...o,
}) as ActivityItem;

describe("адрес страницы", () => {
  it("из имени — латиницей", () => {
    expect(slugify("Азиз Каримов")).toBe("aziz-karimov");
    expect(slugify("Ли", () => 0.123456)).toMatch(/^student-[a-z0-9]{1,4}$/);
    expect(slugify("Очень Длинное Имя Ученика Из Ташкента").length).toBeLessThanOrEqual(24);
  });
  it("ввод чистится", () => {
    expect(cleanSlug("Aziz_Karimov 2026!")).toBe("azizkarimov2026");
    expect(cleanSlug("a".repeat(40))).toHaveLength(31);
  });
  it("проверка как на сервере", () => {
    expect(slugProblem("ab")).toMatch(/Минимум/);
    expect(slugProblem("-abc")).toMatch(/начинается/);
    expect(slugProblem("admin")).toMatch(/занят/);
    expect(slugProblem("aziz-karimov")).toBeNull();
  });
});

describe("доступ и согласие", () => {
  it("Pro или покупка за монеты открывает шаблоны и значок", () => {
    expect(portfolioAccess("free", false)).toEqual({ templates: false, hideBadge: false });
    expect(portfolioAccess("free", true)).toEqual({ templates: true, hideBadge: true });
    expect(portfolioAccess("pro", false)).toEqual({ templates: true, hideBadge: true });
    expect(templateLocked("night", false)).toBe(true);
    expect(templateLocked("creative", false)).toBe(false);
    expect(templateLocked("night", true)).toBe(false);
  });
  it("до 11 класса — нужно согласие родителя", () => {
    expect(isMinor({ grade: 11 })).toBe(true);
    expect(isMinor({ grade: 12 })).toBe(false);
  });
});

describe("снимок", () => {
  const pf = normalizePortfolio(defaultPortfolio("Азиз Каримов"));
  it("собирается как на сайте: награды в достижениях, активности и подтверждённые ивенты", () => {
    const s = snapshotFor({
      pf: { ...pf, about: "Люблю программировать" },
      profile,
      contact: { fullName: "Азиз Каримов", phone: "+998 90 000 00 00", email: "" },
      userName: "aziz",
      activities: [act({ title: "Клуб робототехники", organization: "Школа 1" }), act({ id: "h1", kind: "honor", title: "Олимпиада", level: "national" })],
      attended: attendedLines(["e2", "x"], [{ id: "e2", title: "Хакатон" }]),
      canHideBadge: false,
    });
    expect(s.name).toBe("Азиз Каримов");
    expect(s.sections.map((x) => x.id)).toEqual(["about", "achievements", "activities"]);
    expect(s.sections.find((x) => x.id === "achievements")?.items?.[0]).toMatch(/^Олимпиада \(/);
    expect(s.sections.find((x) => x.id === "activities")?.items).toEqual(["Клуб робототехники, Школа 1", "Хакатон (участие подтверждено организатором)"]);
    // Телефон и баллы скрыты по умолчанию — в снимок не попадают.
    expect(JSON.stringify(s)).not.toContain("+998");
    expect(s.headline).toContain("Ташкент");
  });
  it("совпадает с прямым вызовом buildSnapshot", () => {
    const args = { pf, profile, contact: null, userName: null, activities: [], attended: [], canHideBadge: true };
    const a = snapshotFor(args);
    const b = buildSnapshot({ pf, name: "Ученик", majorLabel: a.headline.split(" · ")[0], city: "Ташкент", achievementsText: profile.achievementsText, activities: [], tests: "IELTS 6.5", contact: null, canHideBadge: true });
    expect(a).toEqual(b);
  });
  it("строка тестов", () => {
    expect(testsLine({ ielts: 7, sat: 1450 })).toBe("IELTS 7 · SAT 1450");
    expect(testsLine({ ielts: null, sat: null })).toBeNull();
  });
  it("почему раздела нет на странице", () => {
    const s = snapshotFor({ pf, profile: { ...profile, achievementsText: "" }, contact: null, activities: [], attended: [], canHideBadge: false });
    expect(hiddenReason("about", pf, s)).toMatch(/пусто/);
    expect(hiddenReason("tests", pf, s)).toMatch(/скрыты/);
    expect(hiddenReason("contact", pf, s)).toMatch(/приватности/);
    expect(hiddenReason("about", { ...pf, sections: { ...pf.sections, about: false } }, s)).toBe("выключен");
  });
  it("отпечаток меняется вместе со снимком и адресом", () => {
    const s = snapshotFor({ pf, profile, contact: null, activities: [], attended: [], canHideBadge: false });
    expect(snapshotKey(s, "a")).toBe(snapshotKey({ ...s }, "a"));
    expect(snapshotKey(s, "a")).not.toBe(snapshotKey(s, "b"));
    expect(snapshotKey(s)).not.toBe(snapshotKey({ ...s, headline: "x" }));
  });
});

describe("разделы", () => {
  const order = ["about", "projects", "tests", "contact"];
  it("выше/ниже", () => {
    expect(moveBy(order, "projects", -1)).toEqual(["projects", "about", "tests", "contact"]);
    expect(moveBy(order, "about", -1)).toBeNull();
    expect(moveBy(order, "contact", 1)).toBeNull();
  });
  it("перетаскивание", () => {
    expect(moveTo(order, "about", 2)).toEqual(["projects", "tests", "about", "contact"]);
    expect(moveTo(order, "contact", 0)).toEqual(["contact", "about", "projects", "tests"]);
    expect(moveTo(order, "nope", 1)).toBe(order);
  });
  it("подписи своих блоков", () => {
    expect(blockSummary({ id: "b", type: "text", title: "x", text: "" })).toEqual({ text: "текст · пусто", empty: true });
    expect(blockSummary({ id: "b", type: "text", title: "x", text: "раз два" }).text).toBe("текст · 2 слова");
    expect(blockSummary({ id: "b", type: "links", title: "x", links: [{ label: "a", url: "https://" }] }).empty).toBe(true);
    expect(blockSummary({ id: "b", type: "skills", title: "x", items: ["a", "b"] }).text).toBe("навыки · 2");
  });
  it("ссылки, цвет, навыки, инициалы", () => {
    expect(linkOk("https://github.com/x")).toBe(true);
    expect(linkOk("https://")).toBe(false);
    expect(linkOk("javascript:alert(1)")).toBe(false);
    expect(isHex("#2F62E8")).toBe(true);
    expect(isHex("2F62E8")).toBe(false);
    expect(splitSkills("Python, , английский B2 ,")).toEqual(["Python", "английский B2"]);
    expect(initialsOf("азиз каримов")).toBe("АК");
    expect(initialsOf("  ")).toBe("U");
  });
});

describe("публикация и черновик", () => {
  it("тексты ошибок", () => {
    expect(publishError(409)).toMatch(/занят/);
    expect(publishError(400, "До 18 лет публикация — только с согласия родителя")).toMatch(/родителя/);
    expect(publishError(0)).toMatch(/связи/);
  });
  it("адрес страницы с сервера", () => {
    expect(siteUrl("https://unihelper.net/", { slug: "aziz", visibility: "public", link_token: "t" })).toBe("https://unihelper.net/p/aziz");
    expect(siteUrl("https://unihelper.net", { slug: "aziz", visibility: "link", link_token: "t" })).toBe("https://unihelper.net/p/aziz?k=t");
  });
  it("черновик ИИ: «О себе» заменяется, проекты — если пришли", () => {
    const pf: PortfolioState = { ...defaultPortfolio("A B"), about: "старое", projects: [{ title: "Мой", text: "" }] };
    expect(applyDraft(pf, { about: "Новое", projects: [] })).toEqual({ about: "Новое", projects: pf.projects });
    expect(applyDraft(pf, { about: "Новое", projects: [{ title: "P".repeat(200), text: 5 }] })?.projects).toEqual([{ title: "P".repeat(120), text: "" }]);
    expect(applyDraft(pf, { error: "invalid" })).toBeNull();
    expect(applyDraft(pf, null)).toBeNull();
  });
});
