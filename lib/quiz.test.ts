import { describe, expect, it } from "vitest";
import { LESSONS } from "@/lib/content/lessons";
import { answerKey, gradeQuestion, paramsFor, publicQuestion, quizProblems, sameExpression, toNumber, type QuizQuestion } from "./quiz";

const single: QuizQuestion = { id: "q1", type: "single", prompt: "2 + 2 = ?", options: [{ id: "a", text: "3" }, { id: "b", text: "4", correct: true }], explanation: "Просто сложение." };
const multi: QuizQuestion = { id: "q2", type: "multiple", prompt: "Чётные?", options: [{ id: "a", text: "2", correct: true }, { id: "b", text: "3" }, { id: "c", text: "4", correct: true }] };
const sorting: QuizQuestion = { id: "q3", type: "sorting", prompt: "Структура эссе", options: [{ id: "h", text: "Зацепка" }, { id: "s", text: "История" }, { id: "r", text: "Вывод" }] };
const matching: QuizQuestion = { id: "q4", type: "matching", prompt: "Сопоставь", pairs: [{ id: "1", left: "however", right: "контраст" }, { id: "2", left: "therefore", right: "следствие" }, { id: "3", left: "moreover", right: "добавление" }] };
const table: QuizQuestion = { id: "q5", type: "table", prompt: "Отметь", table: { rows: ["2", "9"], columns: ["чётное", "квадрат"], correct: [[true, false], [false, true]] } };
const blanks: QuizQuestion = { id: "q6", type: "blanks", prompt: "The data {{1}} that sales rose; {{2}}, costs fell.", blanks: [{ accepted: ["suggest", "suggests"] }, { accepted: ["however"] }] };
const rnd: QuizQuestion = { id: "q7", type: "random_number", prompt: "Скорость {a} км/ч, время {b} ч. Путь?", random: { variables: [{ name: "a", min: 40, max: 90 }, { name: "b", min: 2, max: 5 }], formula: "a*b" } };

describe("вопросы уроков: публичный вид", () => {
  it("без правильных ответов; порядок и правые пары перемешаны", () => {
    const pub = JSON.stringify([single, multi, sorting, matching, table, blanks].map((q) => publicQuestion(q, 7)));
    expect(pub).not.toContain("correct");
    expect(pub).not.toContain("accepted");
    const s = publicQuestion(sorting, 7);
    expect(s.options!.map((o) => o.id)).not.toEqual(["h", "s", "r"]);
    expect(s.options!.map((o) => o.id).sort()).toEqual(["h", "r", "s"]);
    const m = publicQuestion(matching, 7);
    expect(m.left!.map((x) => x.id)).toEqual(["1", "2", "3"]);
    expect(m.right!.map((x) => x.id)).not.toEqual(["1", "2", "3"]);
    expect(publicQuestion(blanks).blanks).toBe(2);
  });
  it("задача с числами: значения по сиду, ответ сервер пересчитывает", () => {
    const p = publicQuestion(rnd, 12345);
    const v = paramsFor(rnd, 12345);
    expect(p.prompt).toBe(`Скорость ${v.a} км/ч, время ${v.b} ч. Путь?`);
    expect(v.a).toBeGreaterThanOrEqual(40);
    expect(gradeQuestion(rnd, { number: String(v.a * v.b), seed: 12345 }).correct).toBe(true);
    expect(gradeQuestion(rnd, { number: v.a * v.b + 1, seed: 12345 }).correct).toBe(false);
    expect(gradeQuestion(rnd, { number: v.a * v.b, seed: 12345 }).expected).toBe(String(v.a * v.b));
  });
});

describe("вопросы уроков: проверка", () => {
  it("один и несколько ответов: точное совпадение множества", () => {
    expect(gradeQuestion(single, { optionIds: ["b"] })).toMatchObject({ correct: true, expected: "4", explanation: "Просто сложение." });
    expect(gradeQuestion(single, { optionIds: ["a", "b"] }).correct).toBe(false);
    expect(gradeQuestion(multi, { optionIds: ["c", "a"] }).correct).toBe(true);
    expect(gradeQuestion(multi, { optionIds: ["a"] })).toMatchObject({ correct: false, partial: 0.5 });
    expect(gradeQuestion(multi, { optionIds: ["a", "b", "c"] })).toMatchObject({ correct: false, partial: 0.5 });
    expect(gradeQuestion(multi, {}).correct).toBe(false);
  });
  it("текст и число: регистр, ё, запятая, дробь, допуск", () => {
    const text: QuizQuestion = { id: "t", type: "text", prompt: "?", accepted: ["Ёлка", "ель"] };
    expect(gradeQuestion(text, { text: "  елка " }).correct).toBe(true);
    expect(gradeQuestion(text, { text: "сосна" }).correct).toBe(false);
    const num: QuizQuestion = { id: "n", type: "number", prompt: "?", value: 0.75, tolerance: 0.001 };
    expect(gradeQuestion(num, { number: "0,75" }).correct).toBe(true);
    expect(gradeQuestion(num, { number: "3/4" }).correct).toBe(true);
    expect(gradeQuestion(num, { number: "0.8" }).correct).toBe(false);
    expect(toNumber("−2,5")).toBe(-2.5);
    expect(toNumber("abc")).toBeNull();
  });
  it("порядок, сопоставление, таблица, пропуски: всё или ничего, доля для подсказки", () => {
    expect(gradeQuestion(sorting, { optionIds: ["h", "s", "r"] })).toMatchObject({ correct: true, expected: "Зацепка → История → Вывод" });
    expect(gradeQuestion(sorting, { optionIds: ["h", "r", "s"] })).toMatchObject({ correct: false, partial: 1 / 3 });
    expect(gradeQuestion(matching, { pairs: { "1": "1", "2": "2", "3": "3" } }).correct).toBe(true);
    expect(gradeQuestion(matching, { pairs: { "1": "1", "2": "3", "3": "2" } })).toMatchObject({ correct: false, partial: 1 / 3 });
    expect(gradeQuestion(table, { cells: ["0:0", "1:1"] }).correct).toBe(true);
    expect(gradeQuestion(table, { cells: ["0:0"] })).toMatchObject({ correct: false, partial: 0.75 });
    expect(gradeQuestion(table, { cells: [] }).expected).toBe("2: чётное; 9: квадрат");
    expect(gradeQuestion(blanks, { texts: ["Suggests", "However"] }).correct).toBe(true);
    expect(gradeQuestion(blanks, { texts: ["suggest", "therefore"] })).toMatchObject({ correct: false, partial: 0.5, expected: "1) suggest; 2) however" });
  });
  it("формула: равные выражения в разной записи", () => {
    expect(sameExpression("2(x+1)", "2x+2", ["x"])).toBe(true);
    expect(sameExpression("x^2-1", "(x-1)(x+1)", ["x"])).toBe(true);
    expect(sameExpression("2x+2", "2x+3", ["x"])).toBe(false);
    expect(sameExpression("2x", "", ["x"])).toBe(false);
    const f: QuizQuestion = { id: "f", type: "formula", prompt: "Упрости 3(x+2) − x", formula: { expression: "2x+6" } };
    expect(gradeQuestion(f, { text: "6 + 2x" }).correct).toBe(true);
    expect(gradeQuestion(f, { text: "2x+5" }).correct).toBe(false);
  });
});

describe("проверка содержимого вопросов", () => {
  it("корректные вопросы без замечаний, ошибки автора видны", () => {
    for (const q of [single, multi, sorting, matching, table, blanks, rnd]) expect(quizProblems(q)).toEqual([]);
    expect(quizProblems({ ...single, options: [{ id: "a", text: "1", correct: true }, { id: "b", text: "2", correct: true }] })).toContain("нужен ровно один верный вариант");
    expect(quizProblems({ ...blanks, prompt: "Только {{1}}" })).toContain("пропуски {{1}}, {{2}}… не совпадают со списком ответов");
    expect(quizProblems({ ...table, table: { rows: ["a"], columns: ["b"], correct: [[true, false]] } })).toContain("размер таблицы не совпадает с отметками");
    expect(quizProblems({ ...rnd, random: { variables: [{ name: "a", min: 1, max: 2 }], formula: "a*(" } })).toContain("формула ответа не разбирается");
  });
});

describe("вопросы в уроках", () => {
  it("каждый вопрос урока решается своим же ключом и не решается пустым ответом", () => {
    const all = LESSONS.flatMap((l) => l.questions ?? []);
    expect(all.length).toBeGreaterThanOrEqual(15);
    expect(new Set(all.map((q) => q.type)).size).toBeGreaterThanOrEqual(8);
    for (const q of all) {
      for (const seed of [1, 99, 123456]) expect(gradeQuestion(q, answerKey(q, seed)).correct, `${q.id} seed ${seed}`).toBe(true);
      if (q.type !== "table") expect(gradeQuestion(q, {}).correct, q.id).toBe(false);
    }
  });
});
