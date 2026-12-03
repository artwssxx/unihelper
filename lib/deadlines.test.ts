import { describe, expect, it } from "vitest";
import { freshDeadline, freshDeadlines, isFreshDeadline } from "./deadlines";

const NOW = new Date("2026-12-03T10:00:00");

describe("сроки подачи: без прошедших наборов", () => {
  it("прошедший год и прошедший месяц текущего года — не действующий срок", () => {
    expect(isFreshDeadline("Winter 2025: 1 September", NOW)).toBe(false);
    expect(isFreshDeadline("Spring 2026: 15 January", NOW)).toBe(false);
    expect(isFreshDeadline("Regular: 15 декабря 2026", NOW)).toBe(true);
    expect(isFreshDeadline("2026/27: 15 January 2027", NOW)).toBe(true);
    expect(isFreshDeadline("Fall: 15 July", NOW)).toBe(true);
  });

  it("«Winter 2025: сверить» и «раунд: сверить» без даты не показываем", () => {
    expect(freshDeadline("Winter 2025: сверить; Spring 2025: сверить", NOW)).toBeNull();
    expect(freshDeadline("Winter Semester: сверить на официальном сайте", NOW)).toBeNull();
    expect(freshDeadline("сверить на официальном сайте", NOW)).toBeNull();
    expect(freshDeadline("", NOW)).toBeNull();
  });

  it("ежегодные сроки без года и тексты каталога остаются", () => {
    expect(freshDeadline("Fall: 15 July; Spring: 15 January", NOW)).toBe("Fall: 15 July; Spring: 15 January");
    expect(freshDeadline("Fall: 15 July; Winter 2025: 1 September", NOW)).toBe("Fall: 15 July");
    expect(freshDeadline("обычно январь–февраль; сверить на сайте", NOW)).toBe("обычно январь–февраль; сверить на сайте");
    expect(freshDeadline("Early Decision — ноябрь, Regular — январь (сверить)", NOW)).toBe("Early Decision — ноябрь, Regular — январь (сверить)");
  });

  it("структурные сроки карточки: только с датой и не в прошлом", () => {
    const list = [
      { round: "Winter 2025", date: "сверить" },
      { round: "Fall", date: "15 July" },
      { round: "Main round", date: "сверить на официальном сайте" },
      { round: "Winter semester", date: "5 September" },
      { round: "Spring 2027", date: "Январь" },
    ];
    expect(freshDeadlines(list, NOW).map((d) => d.round)).toEqual(["Fall", "Winter semester", "Spring 2027"]);
  });
});
