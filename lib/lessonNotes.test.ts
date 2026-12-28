import { describe, expect, it } from "vitest";
import { filterNotes, hasContent, mergeNotes, noteEntries, noteExport, NOTE_MAX, patchNote, toggleMark } from "./lessonNotes";

const L = [
  { id: "a", title: "Линейные уравнения", courseId: "sat-math", summary: ["Пункт 1", "Пункт 2", "Пункт 3"] },
  { id: "b", title: "Пунктуация", courseId: "sat-rw", summary: ["Точка с запятой"] },
];
const course = (id: string) => (id === "sat-math" ? "SAT Math" : "SAT RW");

describe("заметки к урокам", () => {
  it("patchNote: обрезает текст, чистит отметки, не хранит пустое", () => {
    const m = patchNote(undefined, "a", { text: "x".repeat(NOTE_MAX + 50), marks: [2, 0, 2, -1, 1.5], saved: false }, "2026-12-28T10:00:00Z");
    expect(m.a.text).toHaveLength(NOTE_MAX);
    expect(m.a.marks).toEqual([0, 2]);
    expect(m.a).not.toHaveProperty("saved");
    const cleared = patchNote(m, "a", { text: "", marks: [] }, "2026-12-28T11:00:00Z");
    expect(cleared.a).toEqual({ text: "", updatedAt: "2026-12-28T11:00:00Z" });
    expect(hasContent(cleared.a)).toBe(false);
  });

  it("toggleMark ставит и снимает отметку", () => {
    expect(toggleMark(undefined, 1)).toEqual([1]);
    expect(toggleMark({ text: "", marks: [1, 2], updatedAt: "" }, 1)).toEqual([2]);
  });

  it("слияние устройств: побеждает более свежая запись, очищенная не возвращает старую", () => {
    const old = { a: { text: "старое", updatedAt: "2026-12-01T00:00:00Z" }, b: { text: "b", updatedAt: "2026-12-05T00:00:00Z" } };
    const fresh = { a: { text: "", updatedAt: "2026-12-10T00:00:00Z" } };
    const m = mergeNotes(old, fresh);
    expect(m.a.text).toBe("");
    expect(m.b.text).toBe("b");
    expect(mergeNotes(fresh, old).a.text).toBe("");
  });

  it("список, фильтры и поиск", () => {
    let map = patchNote(undefined, "a", { text: "Умножай всё уравнение", marks: [1] }, "2026-12-02T00:00:00Z");
    map = patchNote(map, "b", { saved: true }, "2026-12-03T00:00:00Z");
    map = patchNote(map, "gone", { text: "урок удалён" }, "2026-12-04T00:00:00Z");
    const list = noteEntries(map, L, course);
    expect(list.map((e) => e.lessonId)).toEqual(["b", "a"]);
    expect(list[1].marked).toEqual(["Пункт 2"]);
    expect(filterNotes(list, "", "saved").map((e) => e.lessonId)).toEqual(["b"]);
    expect(filterNotes(list, "", "text").map((e) => e.lessonId)).toEqual(["a"]);
    expect(filterNotes(list, "", "marked").map((e) => e.lessonId)).toEqual(["a"]);
    expect(filterNotes(list, "уравнение умножай").map((e) => e.lessonId)).toEqual(["a"]);
    expect(filterNotes(list, "пункт 2").map((e) => e.lessonId)).toEqual(["a"]);
    expect(filterNotes(list, "rw").map((e) => e.lessonId)).toEqual(["b"]);
  });

  it("текст для копирования", () => {
    expect(noteExport({ title: "Т", course: "К", text: "мой текст", marked: ["важный"] })).toBe("Т — К\n\nВажное:\n• важный\n\nЗаметки:\nмой текст");
    expect(noteExport({ title: "Т", course: "К", text: "", marked: [] }, { important: "Muhim", notes: "Eslatmalar" })).toBe("Т — К");
  });
});
