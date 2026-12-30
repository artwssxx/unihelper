import { describe, expect, it } from "vitest";
import { eventInviteMessage, friendInviteMessage } from "./friends";

const SITE = "https://unihelper.net";

describe("друзья в боте", () => {
  it("ссылка друга: имя без разметки, кнопка ведёт на страницу друзей с кодом", () => {
    const m = friendInviteMessage("Азиз <K>", "K7M2Q9XA", SITE);
    expect(m.text).toContain("<b>Азиз &lt;K&gt;</b> зовёт тебя в друзья");
    const btn = m.keyboard.inline_keyboard[0][0];
    expect(btn.web_app?.url).toBe(`${SITE}/tg?to=${encodeURIComponent("/community/friends?add=K7M2Q9XA")}`);
    expect(friendInviteMessage(null, "K7M2Q9XA", SITE).text.startsWith("Тебя зовут в друзья")).toBe(true);
  });
  it("приглашение на ивент: кто, что, когда и запись в мини-приложении", () => {
    const m = eventInviteMessage("Мадина", { id: "mun-2027", title: "MUN & Co" }, "12 января, 10:00", SITE);
    expect(m.text).toContain("<b>Мадина</b> зовёт тебя на ивент «MUN &amp; Co»");
    expect(m.text).toContain("12 января, 10:00");
    expect(m.keyboard.inline_keyboard[0][0].web_app?.url).toBe(`${SITE}/tg?to=${encodeURIComponent("/events?ev=mun-2027&join=1")}`);
    expect(eventInviteMessage("Мадина", { id: "x1", title: "T" }, "", SITE).text).not.toContain("\n\n\n");
  });
});
