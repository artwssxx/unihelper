import { describe, expect, it } from "vitest";
import type { Diary, DiaryLesson } from "@/lib/diary";
import { diaryLines } from "@/lib/advisorContext";
import { dayTitle, gpaMessage, homeworkMessage, reminderMessage, remindStatus, scheduleMessage } from "./school";

const SITE = "https://uh.test";
// Четверг 3 декабря 2026, 20:00 по Ташкенту.
const NOW = new Date("2026-12-03T15:00:00Z");
const L = (n: number, subject: string, over: Partial<DiaryLesson> = {}): DiaryLesson => ({ n, start: "08:30", end: "09:15", subject, room: "12", kind: null, topic: null, homework: null, homeworkUrl: null, marks: [], absent: false, ...over });
const diary: Diary = {
  source: "emaktab", fetchedAt: "2026-12-03T10:00:00Z", period: "2-chorak", school: "Школа №1", className: "10-A",
  subjects: [
    { subject: "Algebra", key: "math", grade: 4.6, parts: [] },
    { subject: "Fizika", key: "physics", grade: 3.6, parts: [] },
  ],
  days: [
    { date: "2026-12-03", lessons: [L(1, "Algebra", { marks: [5] }), L(2, "Fizika")] },
    { date: "2026-12-04", lessons: [L(1, "Ingliz tili", { homework: "Ex. 4 p. 21" }), L(2, "Tarix <b>")] },
    { date: "2026-11-30", lessons: [L(1, "Kimyo")] }, // понедельник — для проекции
  ],
  absences: { total: 2, items: [] },
};

describe("дневник в боте", () => {
  it("заголовок дня: сегодня/завтра и день недели", () => {
    expect(dayTitle("2026-12-04", "2026-12-03")).toBe("Завтра, 4 декабря (пятница)");
    expect(dayTitle("2026-12-07", "2026-12-03")).toBe("7 декабря (понедельник)");
  });
  it("расписание: уроки, домашка, экранирование; день не из снимка — обычное расписание без домашки", () => {
    const t = scheduleMessage(diary, 1, SITE, NOW).text;
    expect(t).toContain("Завтра, 4 декабря (пятница)");
    expect(t).toContain("ДЗ: Ex. 4 p. 21");
    expect(t).toContain("Tarix &lt;b&gt;");
    const mon = scheduleMessage(diary, 4, SITE, NOW).text; // 7 декабря, понедельник
    expect(mon).toContain("Kimyo");
    expect(mon).toContain("обычное расписание");
    expect(scheduleMessage(diary, 3, SITE, NOW).text).toContain("Уроков нет"); // воскресенье
    const cb = scheduleMessage(diary, 0, SITE, NOW).keyboard.inline_keyboard.flat().map((b) => b.callback_data).filter(Boolean);
    expect(cb).toEqual(["sc:d:1", "sc:d:2", "sc:hw", "sc:gpa"]);
  });
  it("домашка по датам, GPA и слабые предметы", () => {
    expect(homeworkMessage(diary, SITE, NOW).text).toContain("Ingliz tili: Ex. 4 p. 21");
    const g = gpaMessage(diary, 91, SITE).text;
    expect(g).toContain("GPA: <b>91 из 100</b> — хорошо");
    expect(g.indexOf("Fizika")).toBeLessThan(g.indexOf("Algebra"));
    expect(g).toContain("подтянуть:</b> Fizika");
    expect(gpaMessage(null, null, SITE).text).toContain("GPA пока не посчитан");
  });
  it("напоминание: уроки на завтра с домашкой; без уроков (воскресенье) — не пишем", () => {
    const r = reminderMessage(diary, SITE, NOW);
    expect(r?.text).toContain("уроков: 2, с домашкой: 1");
    expect(reminderMessage(diary, SITE, new Date("2026-12-05T15:00:00Z"))).toBeNull(); // суббота → завтра воскресенье
    expect(remindStatus(true).keyboard.inline_keyboard[0][0].callback_data).toBe("sc:r:off");
  });
  it("Юни видит дневник: GPA, оценки, расписание на сегодня и завтра — без школы и класса", () => {
    const lines = diaryLines(diary, null, NOW).join("\n");
    expect(lines).toContain("Средняя 4.1 из 5");
    expect(lines).toContain("Завтра (2026-12-04): 1) 08:30 Ingliz tili — ДЗ: Ex. 4 p. 21");
    expect(lines).toContain("Пропусков: 2");
    expect(lines).not.toContain("Школа №1");
    expect(lines).not.toContain("10-A");
  });
});
