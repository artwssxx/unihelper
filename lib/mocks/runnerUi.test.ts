import { describe, expect, it } from "vitest";
import { crossedAlert, keyAction, moduleStats, pickAnswer, timerTone, toggleStrike, wordCount, writingShortfall } from "./runnerUi";

describe("moduleStats", () => {
  it("считает отвеченные, пустые и флажки; ведёт к первому пропущенному", () => {
    const s = moduleStats(["a", "b", "c", "d"], { a: "B", b: " ", d: "12" }, ["d"]);
    expect(s).toMatchObject({ total: 4, answered: 2, unanswered: 2, flagged: 1, firstOpen: 1 });
    expect(s.list[3]).toEqual({ index: 3, id: "d", answered: true, flagged: true });
  });
  it("все отвечены — ведёт к вопросу с флажком, иначе никуда", () => {
    expect(moduleStats(["a", "b"], { a: "A", b: "C" }, ["b"]).firstOpen).toBe(1);
    expect(moduleStats(["a"], { a: "A" }, []).firstOpen).toBeNull();
  });
});

describe("таймер", () => {
  it("пороги 5 минут и 1 минута", () => {
    expect(timerTone(301)).toBe("calm");
    expect(timerTone(300)).toBe("warn");
    expect(timerTone(60)).toBe("critical");
  });
  it("напоминание — один раз при пересечении порога", () => {
    expect(crossedAlert(301, 299.5)).toBe(300);
    expect(crossedAlert(299, 298)).toBeNull();
    expect(crossedAlert(61, 59)).toBe(60);
    expect(crossedAlert(400, 30)).toBe(300);
  });
});

describe("keyAction", () => {
  it("буквы, цифры и русская раскладка выбирают вариант", () => {
    expect(keyAction({ key: "b" }, 4)).toEqual({ type: "answer", letter: "B" });
    expect(keyAction({ key: "3" }, 4)).toEqual({ type: "answer", letter: "C" });
    expect(keyAction({ key: "в" }, 4)).toEqual({ type: "answer", letter: "D" });
    expect(keyAction({ key: "e" }, 4)).toBeNull();
    expect(keyAction({ key: "5" }, 4)).toBeNull();
  });
  it("стрелки, флажок и зачёркивание; поле ввода и сочетания не трогаем", () => {
    expect(keyAction({ key: "ArrowRight" }, 0)).toEqual({ type: "next" });
    expect(keyAction({ key: "f" }, 4)).toEqual({ type: "flag" });
    expect(keyAction({ key: "а" }, 4)).toEqual({ type: "flag" });
    expect(keyAction({ key: "x" }, 4)).toEqual({ type: "strike" });
    expect(keyAction({ key: "a", inField: true }, 4)).toBeNull();
    expect(keyAction({ key: "c", ctrlKey: true }, 4)).toBeNull();
  });
});

describe("зачёркивание", () => {
  it("зачёркнутый выбранный ответ снимается, повтор возвращает вариант", () => {
    expect(toggleStrike([], "B", "B")).toEqual({ struck: ["B"], given: "" });
    expect(toggleStrike(["B"], "B", "")).toEqual({ struck: [], given: "" });
    expect(toggleStrike(["C"], "A", "D")).toEqual({ struck: ["A", "C"], given: "D" });
  });
  it("выбор варианта снимает зачёркивание", () => {
    expect(pickAnswer(["A", "C"], "C")).toEqual(["A"]);
  });
});

describe("writing", () => {
  it("напоминает о заданиях ниже минимума", () => {
    expect(writingShortfall({ task1: 120, task2: 260 }, { task1: 150, task2: 250 })).toEqual([{ task: "task1", words: 120, min: 150 }]);
    expect(writingShortfall({ task1: 0, task2: 10 }, { task1: 150, task2: 250 }, "task2")).toEqual([{ task: "task2", words: 10, min: 250 }]);
    expect(wordCount("  one two\nthree  ")).toBe(3);
  });
});
