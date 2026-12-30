import { describe, expect, it } from "vitest";
import { calledByName, chatMode, cleanNote, continuesTalk, extractMemory, isYuniMessage, NOTE_MAX, noteWithoutName, parseTurns, pushTurn, stripAddress, turnsBlock, TURNS_KEEP, type Turn } from "./groupChat";

const NOW = Date.UTC(2026, 11, 30, 12);
const turn = (i: number, ago = 0): Turn => ({ u: i, n: `Имя${i}`, q: `вопрос ${i}`, a: `ответ ${i}`, mids: [100 + i], t: NOW - ago });

describe("groupChat: обращение к Юни", () => {
  it("по имени в начале сообщения, без ложных срабатываний", () => {
    expect(calledByName("Юни, как дела?")).toBe(true);
    expect(calledByName("yuni salom")).toBe(true);
    expect(calledByName("Юни!")).toBe(true);
    expect(calledByName("юниор лиги")).toBe(false);
    expect(calledByName("я спросил у Юни вчера")).toBe(false);
    expect(stripAddress("Юни, а в Корее? @unihelperapp_bot", "unihelperapp_bot")).toBe("а в Корее?");
  });

  it("о поступлении — полный режим, разговор — короткий", () => {
    expect(chatMode("какой IELTS нужен для GKS?")).toBe("admissions");
    expect(chatMode("Qaysi universitetga kirish oson?")).toBe("admissions");
    expect(chatMode("как дела? что смотришь?")).toBe("chat");
    expect(chatMode("расскажи анекдот", true)).toBe("admissions");
  });

  it("«спасибо» в ответ — не продолжение, вопрос и фраза — продолжение", () => {
    expect(continuesTalk("спасибо!")).toBe(false);
    expect(continuesTalk("))")).toBe(false);
    expect(continuesTalk("Rahmat")).toBe(false);
    expect(continuesTalk("а сколько стоит?")).toBe(true);
    expect(continuesTalk("я в 10 классе")).toBe(true);
  });
});

describe("groupChat: память об участнике", () => {
  it("заметка без контактов и не длиннее 300 знаков", () => {
    expect(cleanNote("11 класс, хочет в Германию, тел +998 90 123 45 67, пиши @artik или a@b.uz, https://t.me/x")).toBe("11 класс, хочет в Германию, тел, пиши или");
    expect(cleanNote("нет")).toBeNull();
    expect(cleanNote("а".repeat(500))!.length).toBe(NOTE_MAX);
  });

  it("имя в начале заметки убирается", () => {
    expect(noteWithoutName("Аня, учится в 10 классе, любит рисовать", "Аня")).toBe("Учится в 10 классе, любит рисовать");
    expect(noteWithoutName("10 класс, хочет в Корею", "Аня")).toBe("10 класс, хочет в Корею");
    expect(noteWithoutName("Анатолий любит физику", "Аня")).toBe("Анатолий любит физику");
  });

  it("скрытая метка вырезается из ответа, заметка — отдельно", () => {
    const r = extractMemory("Удачи с IELTS!\n\n[[память: 11 класс, цель — TUM, IELTS 6.5]]");
    expect(r.text).toBe("Удачи с IELTS!");
    expect(r.note).toBe("11 класс, цель — TUM, IELTS 6.5");
    expect(extractMemory("Просто ответ").note).toBeNull();
    expect(extractMemory("Ответ [[memory: ]]")).toEqual({ text: "Ответ", note: null });
    expect(extractMemory("Ответ [[что-то служебное]] дальше").text).toBe("Ответ дальше");
  });
});

describe("groupChat: история разговора", () => {
  it("хранит до 8 свежих реплик, старше 6 ч — выбрасывает", () => {
    let turns: Turn[] = [turn(0, 7 * 3600_000)];
    for (let i = 1; i <= 10; i++) turns = pushTurn(turns, turn(i), NOW);
    expect(turns).toHaveLength(TURNS_KEEP);
    expect(turns[0]!.u).toBe(3);
    expect(parseTurns("мусор", NOW)).toEqual([]);
  });

  it("ответ на любое сообщение Юни находит реплику; в промпт — последние и свежие", () => {
    const turns = [turn(1, 4 * 3600_000), turn(2), turn(3)];
    expect(isYuniMessage(turns, 103)?.u).toBe(3);
    expect(isYuniMessage(turns, 999)).toBeNull();
    const block = turnsBlock(turns, NOW);
    expect(block).not.toContain("вопрос 1");
    expect(block).toContain("Имя2: вопрос 2\nЮни: ответ 2");
  });
});
