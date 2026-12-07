import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, captchaMessage, hasLink, judgeMessage, messageQuality, ownCommand, parseDuration, periodStart, ratingMessage, settingsMessage, settingsOf, textHash, toggleSetting, welcomeText, type MemberSnap, type MsgFacts } from "./groups";

const NOW = Date.parse("2026-12-07T10:00:00Z");
const member = (over: Partial<MemberSnap> = {}): MemberSnap => ({ messages: 50, lastPointAt: null, recent: [], warnings: 0, joinedAt: NOW - 30 * 86400_000, ...over });
const msg = (text: string, over: Partial<MsgFacts> = {}): MsgFacts => ({ text, hasLink: hasLink(text), mediaOnly: false, forwarded: false, replyToOther: false, ...over });

describe("очки за актив", () => {
  it("качество: длинное — 2, короткое — 1, «ок»/стикер/пересылка — 0, ответ человеку — +1", () => {
    expect(messageQuality(msg("Подскажите, какой минимальный IELTS нужен для GKS в этом году?"))).toBe(2);
    expect(messageQuality(msg("Спасибо большое"))).toBe(1);
    expect(messageQuality(msg("ок"))).toBe(0);
    expect(messageQuality(msg("", { mediaOnly: true }))).toBe(0);
    expect(messageQuality(msg("Длинный пересланный текст про гранты и стипендии в Корее", { forwarded: true }))).toBe(0);
    expect(messageQuality(msg("Спасибо большое", { replyToOther: true }))).toBe(2);
  });
  it("пауза между начислениями, предела очков нет", () => {
    expect(judgeMessage(member({ lastPointAt: NOW - 5_000 }), msg("Спасибо большое"), DEFAULT_SETTINGS, NOW).points).toBe(0);
    expect(judgeMessage(member({ lastPointAt: NOW - 60_000 }), msg("Спасибо большое"), DEFAULT_SETTINGS, NOW).points).toBe(1);
    // Предела очков нет: много сообщений за день не обнуляют очки.
    expect(judgeMessage(member({ messages: 5000 }), msg("Спасибо большое, очень помогло с эссе"), DEFAULT_SETTINGS, NOW).points).toBeGreaterThan(0);
    expect(judgeMessage(member(), msg("Спасибо большое"), { ...DEFAULT_SETTINGS, rating: false }, NOW).points).toBe(0);
  });
});

describe("защита от спама", () => {
  it("флуд: 6 сообщений за 10 секунд — мут без очков; админа не трогаем", () => {
    const recent = [1, 2, 3, 4, 5].map((i) => ({ t: NOW - i * 1000, h: String(i) }));
    const v = judgeMessage(member({ recent }), msg("ещё одно сообщение подряд"), DEFAULT_SETTINGS, NOW);
    expect(v).toMatchObject({ spam: "flood", action: "mute", muteMinutes: 10, points: 0 });
    expect(judgeMessage(member({ recent }), msg("ещё одно сообщение подряд"), DEFAULT_SETTINGS, NOW, true).spam).toBeNull();
  });
  it("повтор того же текста — удалить и предупредить; третье предупреждение — мут на час", () => {
    const h = textHash("Купи курс!!!");
    const recent = [{ t: NOW - 30_000, h }, { t: NOW - 20_000, h }];
    expect(judgeMessage(member({ recent }), msg("купи КУРС"), DEFAULT_SETTINGS, NOW)).toMatchObject({ spam: "repeat", action: "delete", warnings: 1 });
    expect(judgeMessage(member({ recent, warnings: 2 }), msg("купи курс"), DEFAULT_SETTINGS, NOW)).toMatchObject({ action: "mute", muteMinutes: 60, warnings: 0 });
  });
  it("ссылка: от новичка — удалить, от старожила — можно; выключено — можно", () => {
    expect(judgeMessage(member({ messages: 2 }), msg("Заходите t.me/spamchannel"), DEFAULT_SETTINGS, NOW).spam).toBe("link");
    expect(judgeMessage(member({ joinedAt: NOW - 3600_000 }), msg("Смотри https://example.com"), DEFAULT_SETTINGS, NOW).spam).toBe("link");
    expect(judgeMessage(member(), msg("Официальный сайт: https://www.studyinkorea.go.kr"), DEFAULT_SETTINGS, NOW).spam).toBeNull();
    expect(judgeMessage(member({ messages: 2 }), msg("t.me/x"), { ...DEFAULT_SETTINGS, antilink: false }, NOW).spam).toBeNull();
    expect(hasLink("пиши мне", [{ type: "text_link" }])).toBe(true);
  });
});

describe("рейтинг, настройки, новички", () => {
  it("рейтинг: топ, место смотрящего, кнопки периода до 64 байт", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ user_id: i + 1, value: 100 - i }));
    const people = new Map(rows.map((r) => [r.user_id, { user_id: r.user_id, first_name: `Имя<${r.user_id}>` }]));
    const m = ratingMessage({ title: "Чат", chatId: -1001234567890, period: "week", kind: "a", rows, people, viewer: 12 });
    expect(m.text).toContain("1. Имя&lt;1&gt; — 100 очк.");
    expect(m.text).toContain("Ты на 12-м месте");
    expect(m.keyboard.inline_keyboard.flat().every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64)).toBe(true);
    expect(periodStart("week", NOW).day).toBe("2026-12-01");
    expect(periodStart("all", NOW)).toEqual({ day: null, at: null });
  });
  it("настройки: переключатели и подсказка про права", () => {
    expect(toggleSetting(DEFAULT_SETTINGS, "events").events).toEqual(["any"]);
    expect(toggleSetting(DEFAULT_SETTINGS, "welcome").welcome).toBe("");
    expect(settingsOf({ captcha: true }).antispam).toBe(true);
    const m = settingsMessage("Чат", -100123, DEFAULT_SETTINGS, { admin: true, canDelete: false, canRestrict: true, canInvite: true });
    expect(m.text).toContain("Удалять сообщения");
    expect(m.keyboard.inline_keyboard.flat()[0].callback_data).toBe("gs:-100123:rating");
  });
  it("приветствие и капча; команды только свои", () => {
    expect(welcomeText(DEFAULT_SETTINGS, { user_id: 5, first_name: "Ali" }, "Чат")).toContain('<a href="tg://user?id=5">Ali</a>');
    expect(welcomeText({ ...DEFAULT_SETTINGS, welcome: "" }, { user_id: 5 }, "Чат")).toBeNull();
    expect(captchaMessage({ user_id: 5 }).keyboard.inline_keyboard[0][0].callback_data).toBe("gc:5");
    expect(ownCommand("/top@uh_bot week", "uh_bot")).toEqual({ cmd: "top", arg: "week" });
    expect(ownCommand("/top@other_bot", "uh_bot")).toBeNull();
    expect(ownCommand("/me", "uh_bot")).toEqual({ cmd: "me", arg: "" });
    expect([parseDuration("30"), parseDuration("2h"), parseDuration("1d"), parseDuration(undefined)]).toEqual([30, 120, 1440, 60]);
  });
});
