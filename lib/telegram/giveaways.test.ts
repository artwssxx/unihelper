import { describe, expect, it } from "vitest";
import {
  announceKeyboard, announceText, applyGwButton, applyGwText, draftAsGiveaway, draftParts, fromShort, gwBack, gwFlow, gwNext, gwPrompt, migrateGwDraft, parseEnds,
  entryText, joinPrompt, pickAllWinners, pickWinners, postLink, reminderKeyboard, reminderText, remindWait, resultsText, shortId, timeLeft, winnerLines,
  type GwDraft, type GwMode,
} from "./giveaways";

const NOW = new Date("2026-12-07T10:00:00Z");
const ID = "0b6f0c2e-1a2b-4c3d-8e9f-0123456789ab";

describe("мастер розыгрыша", () => {
  it("шаги по порядку; у случайного приза нет выбора «как» и минимума", () => {
    let d: GwDraft = gwNext({ step: "chat", chatId: -100123, chatTitle: "Чат" });
    expect(d.step).toBe("title");
    const r = applyGwText(d, "Новогодний розыгрыш", NOW);
    if ("error" in r) throw new Error(r.error);
    d = r.draft;
    expect(d.step).toBe("description");
    d = applyGwButton(d, "skip", "", NOW)!;
    d = applyGwButton(d, "skip", "", NOW)!;
    expect(d.step).toBe("prize");
    const r2 = applyGwText(d, "3 месяца Pro", NOW);
    if ("error" in r2) throw new Error(r2.error);
    d = r2.draft;
    expect(d.step).toBe("mode");
    d = applyGwButton(d, "mode", "random", NOW)!;
    expect(d.step).toBe("winners");
    expect(gwFlow(d).map((x) => x.step)).not.toContain("pick");
    d = applyGwButton(d, "win", "3", NOW)!;
    expect(d.step).toBe("more");
    d = applyGwButton(d, "more", "done", NOW)!;
    expect(d.step).toBe("ends");
    d = applyGwButton(d, "end", "3", NOW)!;
    expect(d.step).toBe("preview");
    expect(gwBack(d).step).toBe("ends");
    expect(gwBack(gwBack(d)).step).toBe("more");
    expect(gwPrompt(d).text).toContain("Розыгрыш: Новогодний розыгрыш");
    // Один приз — без переключателя «один человек — один приз».
    expect(gwPrompt(d).keyboard.inline_keyboard.flat().map((b) => b.text)).not.toContain("Один человек — один приз");
  });
  it("по приглашениям — выбор «как» и минимум; кнопки мастера до 64 байт", () => {
    let d: GwDraft = { step: "mode", cur: 0, chatId: -1001234567890, title: "Т", parts: [{ prize: "П" }], description: "", image: "" };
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
    expect(applyGwText({ step: "winners", cur: 0, parts: [{}] }, "100", NOW)).toHaveProperty("error");
  });
});

describe("пост и победители", () => {
  const g = { ...draftAsGiveaway({ step: "preview", chatId: -100123, title: "Конкурс <друзей>", parts: [{ prize: "Pro", mode: "referral", pick: "weighted", winners: 2, minScore: 1 }], endsAt: "2026-12-15T15:00:00.000Z" }), id: ID };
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

describe("несколько призов в одном розыгрыше", () => {
  const base: GwDraft = { step: "more", cur: 0, chatId: -100123, chatTitle: "Чат", title: "Большой розыгрыш", description: "", image: "", parts: [{ prize: "iPhone", mode: "activity", pick: "top", winners: 1, minScore: 10 }] };
  it("мастер: «ещё приз» открывает шаги второго приза; назад с пустого — убирает его", () => {
    let d = applyGwButton(base, "more", "add", NOW)!;
    expect(d).toMatchObject({ step: "prize", cur: 1 });
    expect(gwPrompt(d).text).toContain("Приз 2.");
    expect(gwBack(d)).toMatchObject({ step: "more", cur: 0, parts: [base.parts![0]] });
    const r = applyGwText(d, "Курс IELTS", NOW);
    if ("error" in r) throw new Error(r.error);
    d = applyGwButton(r.draft, "mode", "referral", NOW)!;
    d = applyGwButton(d, "pick", "weighted", NOW)!;
    d = applyGwButton(d, "win", "2", NOW)!;
    d = applyGwButton(d, "min", "1", NOW)!;
    expect(d).toMatchObject({ step: "more", cur: 1 });
    d = applyGwButton(d, "more", "add", NOW)!;
    d = applyGwButton({ ...d, ...(applyGwText(d, "Pro", NOW) as { draft: GwDraft }).draft }, "mode", "random", NOW)!;
    d = applyGwButton(d, "win", "3", NOW)!;
    d = applyGwButton(d, "more", "done", NOW)!;
    d = applyGwButton(d, "end", "7", NOW)!;
    expect(d.step).toBe("preview");
    expect(draftParts(d).map((p) => [p.prize, p.mode, p.winners])).toEqual([["iPhone", "activity", 1], ["Курс IELTS", "referral", 2], ["Pro", "random", 3]]);
    // Назад с предпросмотра и правка первого приза — снова к предпросмотру, остальные призы на месте.
    expect(gwNext({ ...d, step: "winners", cur: 0 }).step).toBe("preview");
    const kb = gwPrompt(d).keyboard.inline_keyboard.flat();
    expect(kb.map((b) => b.text)).toContain("Один человек — один приз");
    expect(applyGwButton(d, "one", "", NOW)!.multiWin).toBe(true);
    expect(kb.every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64)).toBe(true);
  });
  it("«Убрать последний приз» — только когда призов больше одного", () => {
    const two: GwDraft = { ...base, cur: 1, parts: [base.parts![0], { prize: "Курс", mode: "random", winners: 1 }] };
    expect(gwPrompt(two).keyboard.inline_keyboard.flat().map((b) => b.text)).toContain("Убрать последний приз");
    expect(applyGwButton(two, "more", "rm", NOW)).toMatchObject({ step: "more", cur: 0, parts: [base.parts![0]] });
    expect(applyGwButton(base, "more", "rm", NOW)).toBeNull();
  });
  it("не больше 5 призов", () => {
    const d: GwDraft = { ...base, parts: Array.from({ length: 5 }, () => base.parts![0]), cur: 4 };
    expect(applyGwButton(d, "more", "add", NOW)).toBeNull();
    expect(gwPrompt(d).text).toContain("максимум");
  });
  it("старый черновик с одним призом переносится", () => {
    const d = migrateGwDraft({ step: "winners", chatId: -100123, title: "Т", prize: "П", mode: "random", description: "", image: "" } as GwDraft);
    expect(d).toMatchObject({ step: "winners", cur: 0, parts: [{ prize: "П", mode: "random" }] });
  });
  it("пост: все призы с условиями, обе ссылки рейтинга, одна кнопка «Участвовать»", () => {
    const d: GwDraft = { ...base, step: "preview", partsDone: true, endsAt: "2026-12-15T15:00:00.000Z", parts: [base.parts![0], { prize: "Курс", mode: "referral", pick: "weighted", winners: 2, minScore: 0 }, { prize: "Pro", mode: "random", winners: 3 }] };
    const g = { ...draftAsGiveaway(d), id: ID };
    const t = announceText(g, 4);
    expect(t).toContain("1. <b>iPhone</b> — по активу в чате, первые места · победителей: 1 · минимум 10 очк.");
    expect(t).toContain("2. <b>Курс</b> — за приглашённых друзей, шанс по очкам · победителей: 2");
    expect(t).toContain("3. <b>Pro</b> — случайно среди участников · победителей: 3");
    expect(t).toContain("не больше одного приза");
    expect(g.prize).toBe("iPhone · Курс · Pro");
    expect(g.winners).toBe(6);
    const kb = announceKeyboard(g, "uh_bot", 4).inline_keyboard;
    expect(kb.flat().map((b) => b.text)).toEqual(["Участвовать · 4", "Моя ссылка-приглашение", "Рейтинг актива", "Рейтинг приглашений"]);
    expect(kb.flat().every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64)).toBe(true);
  });
  it("победители по порядку призов; один человек — один приз, если не разрешено иное", () => {
    const parts = [
      { prize: "A", mode: "activity" as const, pick: "top" as const, winners: 1, minScore: 0 },
      { prize: "B", mode: "referral" as const, pick: "top" as const, winners: 1, minScore: 0 },
      { prize: "C", mode: "random" as const, pick: "weighted" as const, winners: 2, minScore: 0 },
    ];
    const scores: Record<GwMode, Record<number, number>> = { activity: { 1: 50, 2: 10, 3: 0 }, referral: { 1: 5, 2: 3, 3: 0 }, random: { 1: 1, 2: 1, 3: 1 } };
    const candsFor = (m: GwMode) => [1, 2, 3].map((u) => ({ user_id: u, score: scores[m][u] }));
    const one = pickAllWinners(parts, candsFor, true, () => 0);
    expect(one.map((w) => [w.part, w.user_id])).toEqual([[0, 1], [1, 2], [2, 3]]);
    const multi = pickAllWinners(parts, candsFor, false, () => 0);
    expect(multi.map((w) => [w.part, w.user_id])).toEqual([[0, 1], [1, 1], [2, 1], [2, 2]]);
    const g = { ...draftAsGiveaway({ step: "preview", title: "Т", parts, endsAt: "2026-12-15T15:00:00.000Z" }), id: ID, status: "finished" as const };
    const lines = winnerLines(g, one.map((w) => ({ ...w, first_name: `U${w.user_id}` })));
    expect(lines[0]).toBe("<b>A</b> · по активу в чате, первые места");
    expect(lines[1]).toContain("U1</a> — 50 очк.");
    expect(resultsText(g, { participants: 3, winners: one, finishedAt: "" })).toContain("<b>C</b> · случайно среди участников");
    expect(resultsText(g, { participants: 3, winners: [{ user_id: 1, score: 50, part: 0 }], finishedAt: "" })).toContain("никто не выполнил условия");
  });
});

describe("напоминание и участие", () => {
  const parts = [
    { prize: "iPhone", mode: "activity" as const, pick: "top" as const, winners: 1, minScore: 0 },
    { prize: "Курс", mode: "referral" as const, pick: "weighted" as const, winners: 1, minScore: 0 },
  ];
  const g = { ...draftAsGiveaway({ step: "preview", title: "Зимний <розыгрыш>", parts, endsAt: "2026-12-09T15:00:00.000Z" }), id: ID };
  it("сколько осталось и пауза между напоминаниями", () => {
    expect(timeLeft("2026-12-09T15:00:00.000Z", NOW)).toBe("2 дн. 5 ч");
    expect(timeLeft("2026-12-07T13:20:00.000Z", NOW)).toBe("3 ч 20 мин");
    expect(timeLeft("2026-12-07T10:15:00.000Z", NOW)).toBe("15 мин");
    expect(timeLeft("2026-12-07T09:00:00.000Z", NOW)).toBe("меньше минуты");
    expect(remindWait(null, NOW)).toBe(0);
    expect(remindWait("2026-12-07T09:55:00.000Z", NOW)).toBe(5);
    expect(remindWait("2026-12-07T09:40:00.000Z", NOW)).toBe(0);
  });
  it("текст: свой текст, призы, лидеры именами без упоминаний; кнопки — участвовать и ссылка", () => {
    const t = reminderText(g, 12, [
      { mode: "activity", rows: [{ person: { user_id: 1, first_name: "Али" }, score: 40 }, { person: { user_id: 2, first_name: "<b>" }, score: 10 }] },
      { mode: "referral", rows: [] },
    ], "Осталось два дня!", NOW);
    expect(t).toContain("Напоминание: идёт розыгрыш «Зимний &lt;розыгрыш&gt;»");
    expect(t).toContain("Осталось два дня!");
    expect(t).toContain("Призы: <b>iPhone</b> · <b>Курс</b>");
    expect(t).toContain("До итогов: <b>2 дн. 5 ч</b>");
    expect(t).toContain("По активу: 1. Али — 40 · 2. &lt;b&gt; — 10");
    expect(t).not.toContain("tg://user");
    expect(t).not.toContain("По приглашениям");
    const kb = reminderKeyboard(g, "uh_bot", 12).inline_keyboard.flat();
    expect(kb.map((b) => b.text)).toEqual(["Участвовать · 12", "Моя ссылка-приглашение"]);
  });
  it("не участник: вступить и проверить ещё раз; без ссылки — попросить админа", () => {
    const p = joinPrompt(g, "Юни — чат", "https://t.me/+abc");
    expect(p.keyboard.inline_keyboard.flat().map((b) => [b.text, b.url ?? b.callback_data])).toEqual([["Вступить в «Юни — чат»", "https://t.me/+abc"], ["Я вступил(а) — участвовать", `gw:jd:${shortId(ID)}`]]);
    expect(joinPrompt(g, "Чат", null).text).toContain("Попроси админа");
    expect(joinPrompt(g, "Чат", null).keyboard.inline_keyboard.flat()).toHaveLength(1);
  });
  it("участие: личная ссылка, подсказка про актив, правило «остаться в чате»", () => {
    const t = entryText(g, { link: "https://t.me/+e2e", invited: 2 });
    expect(t).toContain("Ты участвуешь в розыгрыше");
    expect(t).toContain("https://t.me/+e2e");
    expect(t).toContain("<b>2</b>");
    expect(t).toContain("Очки актива");
    expect(t).toContain("кто выйдет до итогов, выиграть не сможет");
    expect(announceText(g, 0)).toContain("кто выйдет до итогов, выиграть не сможет");
  });
});
