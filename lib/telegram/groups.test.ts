import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, captchaMessage, hasLink, judgeMessage, linkReviewCard, linkReviewDone, messageQuality, ownCommand, parseDuration, periodStart, ratingMessage, settingsMessage, settingsOf, textHash, toggleSetting, welcomeText, type MemberSnap, type MsgFacts } from "./groups";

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
  it("повтор длинного текста (реклама) за 10 минут — удалить и предупредить; третье предупреждение — мут на час", () => {
    const ad = "Курс подготовки к IELTS со скидкой, пишите в личку!!!";
    const h = textHash(ad);
    const recent = [{ t: NOW - 500_000, h }, { t: NOW - 200_000, h }];
    expect(judgeMessage(member({ recent }), msg(ad.toUpperCase()), DEFAULT_SETTINGS, NOW)).toMatchObject({ spam: "repeat", action: "delete", warnings: 1 });
    expect(judgeMessage(member({ recent, warnings: 2 }), msg(ad), DEFAULT_SETTINGS, NOW)).toMatchObject({ action: "mute", muteMinutes: 60, warnings: 0 });
    // Тот же текст, но первый раз был больше 10 минут назад — не спам.
    expect(judgeMessage(member({ recent: [{ t: NOW - 700_000, h }, { t: NOW - 200_000, h }] }), msg(ad), DEFAULT_SETTINGS, NOW).spam).toBeNull();
  });
  it("короткие фразы и эмодзи: повтор не наказывается, только без очков", () => {
    const h = textHash("Здравствуйте");
    const recent = [{ t: NOW - 101_000, h }, { t: NOW - 99_000, h }];
    const v = judgeMessage(member({ recent }), msg("Здравствуйте!"), DEFAULT_SETTINGS, NOW);
    expect(v).toMatchObject({ spam: null, action: "none", warnings: 0, points: 0 });
    expect(judgeMessage(member(), msg("Здравствуйте!"), DEFAULT_SETTINGS, NOW).points).toBe(1);
    // Эмодзи и скобки не считаются одним и тем же текстом.
    expect(textHash("😂")).toBe("");
    expect(textHash("))")).toBe("");
    const emo = [{ t: NOW - 5_000, h: textHash("😂") }, { t: NOW - 3_000, h: textHash("))") }];
    expect(judgeMessage(member({ recent: emo }), msg("+"), DEFAULT_SETTINGS, NOW).spam).toBeNull();
  });
  it("ссылка от новичка (вступил при боте меньше суток назад и меньше 5 сообщений) — не удалять, а админам на проверку", () => {
    const fresh = { joinedAt: NOW - 3600_000, messages: 2 };
    expect(judgeMessage(member(fresh), msg("Заходите t.me/spamchannel"), DEFAULT_SETTINGS, NOW)).toMatchObject({ spam: null, action: "none", warnings: 0, review: "link" });
    // Вступил сегодня, но уже общается (5+ сообщений) — без проверки.
    expect(judgeMessage(member({ joinedAt: NOW - 3600_000, messages: 17 }), msg("Смотри https://example.com"), DEFAULT_SETTINGS, NOW).review).toBeNull();
    // Вступил больше суток назад — без проверки, даже если пишет мало.
    expect(judgeMessage(member({ joinedAt: NOW - 30 * 3600_000, messages: 1 }), msg("Смотри https://example.com"), DEFAULT_SETTINGS, NOW).review).toBeNull();
    // Был в чате до бота (вход не видели) — не новичок.
    expect(judgeMessage(member({ joinedAt: null, messages: 0 }), msg("Официальный сайт: https://www.studyinkorea.go.kr"), DEFAULT_SETTINGS, NOW).review).toBeNull();
    // Настройка выключена или пишет админ — без проверки.
    expect(judgeMessage(member(fresh), msg("t.me/x"), { ...DEFAULT_SETTINGS, antilink: false }, NOW).review).toBeNull();
    expect(judgeMessage(member(fresh), msg("t.me/x"), DEFAULT_SETTINGS, NOW, true).review).toBeNull();
    expect(hasLink("пиши мне", [{ type: "text_link" }])).toBe(true);
  });
  it("карточка проверки: экранирование, ссылка на сообщение, кнопки решения до 64 байт; итог", () => {
    const c = linkReviewCard({ id: 123456789, chatTitle: "Юни <чат>", person: { user_id: 7, first_name: "Амир" }, text: "Сайт <b>тут</b> https://x.uz", joinedMinAgo: 125, messages: 2, link: "https://t.me/c/4358404738/77" });
    expect(c.text).toContain("Юни &lt;чат&gt;");
    expect(c.text).toContain("вступил(а) 2 ч назад · сообщений в чате: 2");
    expect(c.text).toContain("Сайт &lt;b&gt;тут&lt;/b&gt;");
    const kb = c.keyboard.inline_keyboard.flat();
    expect(kb.map((b) => b.text)).toEqual(["Открыть в чате", "Оставить", "Удалить", "Удалить и предупредить", "Удалить и забанить"]);
    expect(kb.every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64)).toBe(true);
    expect(linkReviewDone("ban", { user_id: 1, first_name: "Админ" }, 2)).toBe("<b>Решено:</b> удалить и забанить (сообщений со ссылками: 3) — Админ");
    expect(linkReviewDone("ok", { user_id: 1, first_name: "Админ" })).toContain("больше не проверяю");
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
