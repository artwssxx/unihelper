import { describe, expect, it } from "vitest";
import { CHILD_EMPTY, childCodeReady, childFormError, childProfile, inviteCodeFrom, isParentAccount, normChildCode, roadmapPct, telegramShareUrl } from "./familyForm";

describe("анкета ребёнка от родителя", () => {
  const ok = { ...CHILD_EMPTY, city: "Ташкент", gpa: 4.6, targetCountries: ["DE" as const] };
  it("нужны имя, город, средний балл в шкале и страна", () => {
    expect(childFormError("Азиз", ok)).toBeNull();
    expect(childFormError(" ", ok)).toMatch(/имя/);
    expect(childFormError("Азиз", { ...ok, city: " " })).toMatch(/город/);
    expect(childFormError("Азиз", { ...ok, gpa: null })).toMatch(/Средний балл/);
    expect(childFormError("Азиз", { ...ok, gpa: 6 })).toMatch(/от 1 до 5/);
    expect(childFormError("Азиз", { ...ok, gpaScale: 100, gpa: 88 })).toBeNull();
    expect(childFormError("Азиз", { ...ok, targetCountries: [] })).toMatch(/страну/);
    expect(childFormError("Азиз", { ...ok, ielts: 10 })).toMatch(/IELTS/);
    expect(childFormError("Азиз", { ...ok, sat: 1350.5 })).toMatch(/SAT/);
  });
  it("достижения есть — хотя бы одна активность; пробелы убираем", () => {
    expect(childProfile({ ...ok, city: " Ташкент ", achievementsText: " Олимпиада " })).toMatchObject({ city: "Ташкент", achievementsText: "Олимпиада", activitiesCount: 1 });
    expect(childProfile({ ...ok, achievementsText: "  ", activitiesCount: 3 }).activitiesCount).toBe(0);
  });
});

describe("коды и ссылки", () => {
  it("код ребёнка: латиница и цифры, верхний регистр", () => {
    expect(normChildCode(" ab-c12 3 ")).toBe("ABC123");
    expect(childCodeReady("abc12")).toBe(false);
    expect(childCodeReady("abc123")).toBe(true);
  });
  it("приглашение: из ссылки или самого кода, 10 символов", () => {
    expect(inviteCodeFrom("https://unihelper.net/join/ABCDE12345")).toBe("ABCDE12345");
    expect(inviteCodeFrom("https://unihelper.net/join/abcde12345?x=1")).toBe("ABCDE12345");
    expect(inviteCodeFrom("ABCDE12345")).toBe("ABCDE12345");
    expect(inviteCodeFrom("https://unihelper.net/join/ABC")).toBeNull();
    expect(inviteCodeFrom("ABCDE123456")).toBeNull();
    expect(inviteCodeFrom(null)).toBeNull();
  });
  it("ссылка «Отправить в Telegram» кодирует адрес и текст", () => {
    expect(telegramShareUrl("https://unihelper.net/join/ABCDE12345")).toMatch(/^https:\/\/t\.me\/share\/url\?url=https%3A%2F%2Funihelper\.net%2Fjoin%2FABCDE12345&text=/);
  });
  it("доля шагов плана", () => {
    expect(roadmapPct(null)).toBe(0);
    expect(roadmapPct({ done: 0, total: 0 })).toBe(0);
    expect(roadmapPct({ done: 3, total: 8 })).toBe(38);
    expect(roadmapPct({ done: 9, total: 8 })).toBe(100);
  });
  it("аккаунт родителя: роль выбрана и своей анкеты нет", () => {
    expect(isParentAccount({ role: "parent" })).toBe(true);
    expect(isParentAccount({ role: "parent", profile: { grade: 10 } })).toBe(false);
    expect(isParentAccount({})).toBe(false);
    expect(isParentAccount(null)).toBe(false);
  });
});
