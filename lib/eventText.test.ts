import { describe, expect, it } from "vitest";
import { eventBlocks } from "./eventText";

describe("описание ивента", () => {
  it("абзацы, списки и переносы внутри абзаца", () => {
    expect(eventBlocks("Первый абзац\nвторая строка.\n\nЧто будет:\n- лекции\n• практика\n  с менторами\n1) защита\n\n\nФинал.")).toEqual([
      { kind: "p", text: "Первый абзац\nвторая строка." },
      { kind: "p", text: "Что будет:" },
      { kind: "list", items: ["лекции", "практика с менторами", "защита"] },
      { kind: "p", text: "Финал." },
    ]);
  });
  it("пустой текст и одни пробелы — без блоков; тире в середине строки — не список", () => {
    expect(eventBlocks("  \n\n ")).toEqual([]);
    expect(eventBlocks("Хакатон — 48 часов")).toEqual([{ kind: "p", text: "Хакатон — 48 часов" }]);
  });
});
