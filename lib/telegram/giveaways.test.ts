import { describe, expect, it } from "vitest";
import { announceKeyboard, announceText, applyGwButton, applyGwText, draftAsGiveaway, fromShort, gwBack, gwFlow, gwNext, gwPrompt, parseEnds, pickWinners, postLink, resultsText, shortId, type GwDraft } from "./giveaways";

const NOW = new Date("2026-12-07T10:00:00Z");
const ID = "0b6f0c2e-1a2b-4c3d-8e9f-0123456789ab";

describe("мастер розыгрыша", () => {
  it("шаги по порядку; у случайного розыгрыша нет выбора «как» и минимума", () => {
    let d: GwDraft = gwNext({ step: "chat", chatId: -100123, chatTitle: "Чат" });
    expect(d.step).toBe("title");
    for (const t of ["Новогодний розыгрыш", "3 месяца Pro"]) {
      const r = applyGwText(d, t, NOW);
      if ("error" in r) throw new Error(r.error);
      d = r.draft;
    }
    expect(d.step).toBe("description");
    d = applyGwButton(d, "skip", "", NOW)!;
    d = applyGwButton(d, "skip", "", NOW)!;
    expect(d.step).toBe("mode");
    d = applyGwButton(d, "mode", "random", NOW)!;
    expect(d.step).toBe("winners");
    expect(gwFlow(d)).not.toContain("pick");
    d = applyGwButton(d, "win", "3", NOW)!;
    expect(d.step).toBe("ends");
    d = applyGwButton(d, "end", "3", NOW)!;
    expect(d.step).toBe("preview");
    expect(gwBack(d).step).toBe("ends");
    expect(gwPrompt(d).text).toContain("Розыгрыш: Новогодний розыгрыш");
  });
  it("по приглашениям — выбор «как» и минимум; кнопки мастера до 64 байт", () => {
    let d: GwDraft = { step: "mode", chatId: -1001234567890, title: "Т", prize: "П", description: "", image: "" };
    d = applyGwButton(d, "mode", "referral", NOW)!;
    expect(d.step).toBe("pick");
    d = applyGwButton(d, "pick", "top", NOW)!;
    d = applyGwButton(d, "win", "1", NOW)!;
    expect(d.step).toBe("minScore");
    const kb = gwPrompt(d).keyboard.inline_keyboard.flat();
    expect(kb.every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64)).toBe(true);
    expect(gwPrompt({ step: "chat" }, [{ chat_id: -1001234567890, title: "Очень длинное название чата" }]).keyboard.inline_keyboard[0][0].callback_data).toBe("gw:w:chat:-1001234567890");
  });
  it("окончание: дата со временем, без времени — 20:00, «через N дней», не в прошлом", () => {
    expect(parseEnds("15.12 18:00", NOW)).toEqual({ iso: "2026-12-15T13:00:00.000Z" });
    expect(parseEnds("15.12", NOW)).toEqual({ iso: "2026-12-15T15:00:00.000Z" });
    expect(parseEnds("через 2 дня", NOW)).toEqual({ iso: "2026-12-09T10:00:00.000Z" });
    expect(parseEnds("через 5 минут", NOW)).toHaveProperty("error");
    expect(applyGwText({ step: "winners" }, "100", NOW)).toHaveProperty("error");
  });
});

describe("пост и победители", () => {
  const g = { ...draftAsGiveaway({ step: "preview", chatId: -100123, title: "Конкурс <друзей>", prize: "Pro", mode: "referral", pick: "weighted", winners: 2, minScore: 1, endsAt: "2026-12-15T15:00:00.000Z" }), id: ID };
  it("текст экранирован, кнопки: участвовать, личная ссылка, рейтинг", () => {
    expect(announceText(g, 7)).toContain("Конкурс &lt;друзей&gt;");
    expect(announceText(g, 7)).toContain("15 декабря, 20:00");
    const kb = announceKeyboard(g, "uh_bot", 7).inline_keyboard.flat();
    expect(kb.map((b) => b.text)).toEqual(["Участвовать · 7", "Моя ссылка-приглашение", "Рейтинг розыгрыша"]);
    expect(kb[1].url).toBe(`https://t.me/uh_bot?start=gw_${shortId(ID)}`);
    expect(fromShort(shortId(ID))).toBe(ID);
    expect(announceKeyboard({ ...g, status: "finished" }, "uh_bot", 7).inline_keyboard.flat()[0].text).toBe("Итоги");
  });
  it("победители: топ — по очкам и раньше вступившие; лотерея — без повторов, ноль и ниже минимума не участвуют", () => {
    const c = [{ user_id: 1, score: 5, joined_at: "b" }, { user_id: 2, score: 5, joined_at: "a" }, { user_id: 3, score: 1 }, { user_id: 4, score: 0 }];
    expect(pickWinners(c, 2, "top", 0).map((x) => x.user_id)).toEqual([2, 1]);
    const seq = [0.99, 0.0];
    const w = pickWinners(c, 3, "weighted", 2, () => seq.shift() ?? 0);
    expect(w.map((x) => x.user_id)).toEqual([2, 1]);
    const many = new Set(Array.from({ length: 200 }, () => pickWinners(c, 1, "weighted", 0)[0].user_id));
    expect(many.has(4)).toBe(false);
  });
  it("итоги с упоминаниями; ссылка на пост", () => {
    const t = resultsText(g, { participants: 9, winners: [{ user_id: 42, first_name: "Ali", score: 3 }], finishedAt: "" });
    expect(t).toContain('<a href="tg://user?id=42">Ali</a> — 3 приглаш.');
    expect(resultsText(g, { participants: 0, winners: [], finishedAt: "" })).toContain("Победителей нет");
    expect(postLink(-1001234567890, null, 55)).toBe("https://t.me/c/1234567890/55");
    expect(postLink(-1001234567890, "uh_chat", 55)).toBe("https://t.me/uh_chat/55");
  });
});
