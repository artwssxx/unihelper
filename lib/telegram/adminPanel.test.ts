import { describe, expect, it } from "vitest";
import { broadcastList, broadcastPreview, fmtDate, groupCard, userCardMessage, userList, type UserCard } from "./adminPanel";

const U = "0b6f0c2e-1a2b-4c3d-8e9f-0123456789ab";
const card = (over: Partial<UserCard> = {}): UserCard => ({
  user_id: U, display_name: "Али <test>", telegram_username: "ali_uz", telegram_id: 123456789, plan: "pro", plan_expires_at: "2027-01-07T00:00:00Z", plan_source: "admin",
  updated_at: "2026-12-07T10:00:00Z", email: "ali@example.test", created_at: "2026-11-25T10:00:00Z", last_sign_in_at: "2026-12-07T09:00:00Z",
  tg_notify: true, tg_diary_remind: false, coins: 240,
  data: { profile: { grade: 10, city: "Ташкент", major: "cs", targetCountries: ["KR", "DE"], gpa: 4.6, gpaScale: 5, ielts: 6.5, sat: null }, mocks: [1, 2], events: { a: { status: "registered" } } },
  ...over,
});

describe("админка бота", () => {
  it("карточка: экранирование, тариф, анкета, прогресс; кнопки до 64 байт", () => {
    const m = userCardMessage(card(), Date.parse("2026-12-07T10:00:00Z"));
    expect(m.text).toContain("Али &lt;test&gt;");
    expect(m.text).toContain("Pro</b> до 7 янв 2027 (от команды)");
    expect(m.text).toContain("10 кл. · Ташкент · cs · KR, DE");
    expect(m.text).toContain("Моки: 2");
    expect(m.text).toContain("ивенты: 1");
    const data = m.keyboard.inline_keyboard.flat().map((b) => b.callback_data!);
    expect(data).toEqual(expect.arrayContaining([`ad:pro:${U}:30`, `ad:pro:${U}:0`, `ad:coin:${U}:500`, `ad:msg:${U}`]));
    expect(data.every((d) => Buffer.byteLength(d) <= 64)).toBe(true);
    // Free и без Telegram — нет «Снять Pro» и «Написать».
    const free = userCardMessage(card({ plan: "free", telegram_id: null }), Date.parse("2026-12-07T10:00:00Z")).keyboard.inline_keyboard.flat().map((b) => b.callback_data);
    expect(free).not.toContain(`ad:pro:${U}:0`);
    expect(free).not.toContain(`ad:msg:${U}`);
  });
  it("список: номера сквозные по страницам, листание; поиск без листания", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ user_id: `${U.slice(0, -2)}${String(i).padStart(2, "0")}`, display_name: `U${i}`, telegram_username: null, telegram_id: null, plan: "free", plan_expires_at: null, updated_at: "2026-12-07T10:00:00Z" }));
    const l = userList(rows, "tg", 1, true);
    expect(l.text).toContain("9. <b>U0</b>");
    expect(l.keyboard.inline_keyboard.flat().map((b) => b.callback_data)).toEqual(expect.arrayContaining(["ad:ul:tg:0", "ad:ul:tg:2"]));
    expect(userList([], "find", 0, false).text).toContain("Никого не нашлось");
  });
  it("рассылка: предпросмотр экранирован, с отпиской; список с прогрессом", () => {
    const p = broadcastPreview("Привет <b>всем</b>", "pro", 4);
    expect(p.text).toContain("Привет &lt;b&gt;всем&lt;/b&gt;");
    expect(p.text).toContain("/stop");
    expect(p.keyboard.inline_keyboard[0][0].callback_data).toBe("ad:bcgo:pro");
    const l = broadcastList([{ id: "x", segment: "linked", total: 10, sent: 4, failed: 1, status: "sending", created_at: "2026-12-07T10:00:00Z", text: "Текст" }]);
    expect(l.text).toContain("идёт: 4 из 10, не дошло 1");
    expect(l.keyboard.inline_keyboard[0][0].callback_data).toBe("ad:bcx:x");
  });
  it("группа: права бота и топ недели", () => {
    const g = groupCard({ chat_id: -100123, title: "Чат", type: "supergroup", username: null, bot_status: "administrator", can_delete: true, can_restrict: false, can_invite: true }, { week: [{ user_id: 1, points: 20, name: "Ali" }], messagesWeek: 50, activeWeek: 7, invitedWeek: 3, giveaways: 1 });
    expect(g.text).toContain("не может мутить");
    expect(g.text).toContain("1. Ali — 20");
    expect(fmtDate("2026-12-07T13:05:00Z", true)).toBe("7 дек, 18:05");
  });
});
