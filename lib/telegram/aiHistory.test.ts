import { describe, expect, it } from "vitest";
import { appendTurn, ASSISTANT_CHARS, chatMessages, clip, freshHistory, HISTORY_MAX, HISTORY_TTL_MS, NEW_CHAT_COMMANDS, USER_CHARS, type AiTurn } from "./aiHistory";
import { COMMANDS, HELP_TEXT, parseCommand } from "./bot";

const NOW = Date.parse("2026-12-29T12:00:00Z");
const T = (role: AiTurn["role"], content: string, ago = 0): AiTurn => ({ role, content, at: NOW - ago });

describe("история переписки с Юни в боте", () => {
  it("уточнение идёт вместе с прошлым вопросом и ответом", () => {
    const h = appendTurn([], "Нужен ли foundation в Великобритании после 11 класса?", "Да, обычно нужен foundation year.", NOW);
    expect(chatMessages(h, "а в Корее?")).toEqual([
      { role: "user", content: "Нужен ли foundation в Великобритании после 11 класса?" },
      { role: "assistant", content: "Да, обычно нужен foundation year." },
      { role: "user", content: "а в Корее?" },
    ]);
  });
  it("помнит только последние сообщения", () => {
    let h: AiTurn[] = [];
    for (let i = 0; i < 10; i++) h = appendTurn(h, `вопрос ${i}`, `ответ ${i}`, NOW);
    expect(h).toHaveLength(HISTORY_MAX);
    expect(h[0]).toMatchObject({ role: "user", content: "вопрос 6" });
    expect(h.at(-1)).toMatchObject({ role: "assistant", content: "ответ 9" });
  });
  it("старше суток — забывается", () => {
    const h = [T("user", "старый", HISTORY_TTL_MS + 1), T("assistant", "старый ответ", HISTORY_TTL_MS + 1), T("user", "свежий", 1000), T("assistant", "свежий ответ", 1000)];
    expect(freshHistory(h, NOW).map((m) => m.content)).toEqual(["свежий", "свежий ответ"]);
    expect(freshHistory([T("user", "старый", HISTORY_TTL_MS + 5)], NOW)).toEqual([]);
  });
  it("история начинается с вопроса ученика; мусор из базы отбрасывается", () => {
    expect(freshHistory([T("assistant", "ответ без вопроса"), T("user", "вопрос"), T("assistant", "ответ")], NOW).map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(freshHistory(null, NOW)).toEqual([]);
    expect(freshHistory("[]", NOW)).toEqual([]);
    expect(freshHistory([{ role: "system", content: "x", at: NOW }, { role: "user", content: "  ", at: NOW }, { role: "user", content: "ok" }, 5], NOW)).toEqual([]);
  });
  it("длинные сообщения обрезаются по слову", () => {
    const long = "слово ".repeat(600);
    const h = appendTurn([], long, long, NOW);
    expect(h[0].content.length).toBeLessThanOrEqual(USER_CHARS + 1);
    expect(h[1].content.length).toBeLessThanOrEqual(ASSISTANT_CHARS + 1);
    expect(h[1].content.endsWith("слово…")).toBe(true);
    expect(clip("коротко", 100)).toBe("коротко");
  });
  it("пустой ответ не сохраняется", () => {
    expect(appendTurn([], "вопрос", "  ", NOW).map((m) => m.role)).toEqual(["user"]);
  });
  it("/new — в меню команд и справке, разбирается как команда сброса", () => {
    expect(COMMANDS.some((c) => c.command === "new")).toBe(true);
    expect(HELP_TEXT).toContain("/new");
    expect(NEW_CHAT_COMMANDS).toContain(parseCommand("/new@unihelperapp_bot")!.cmd);
  });
});
