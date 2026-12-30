import { describe, expect, it } from "vitest";
import {
  checkShot, checkText, cleanContext, cleanVersion, isKind, parseSupportCallback, shotType, staffCard, supportError, ticketNo, userReplyMessage,
  SHOT_MAX, TEXT_MAX, type StaffTicket,
} from "./support";

const ID = "0f8b2c1a-1111-4222-8333-444455556666";
const ticket = (p: Partial<StaffTicket> = {}): StaffTicket => ({
  id: ID, kind: "bug", text: "Тема не меняется <b>вообще</b>", status: "open", has_screenshot: false, created_at: "2026-12-29T19:30:00Z",
  user_id: "u-1", user_name: "Аня", tg_username: "anya", replies: [],
  context: { path: "/more", platform: "tg", appVersion: null, lang: "ru" }, ...p,
});

describe("текст обращения", () => {
  it("обрезает пробелы, лишние пустые строки и управляющие символы", () => {
    const r = checkText("  Не работает\r\n\n\n\n\nтема\u0007  ");
    expect(r).toEqual({ ok: true, value: "Не работает\n\n\nтема" });
  });
  it("слишком короткий и слишком длинный — ошибка", () => {
    expect(checkText("ой").ok).toBe(false);
    expect(checkText("а".repeat(TEXT_MAX)).ok).toBe(true);
    expect(checkText("а".repeat(TEXT_MAX + 1)).ok).toBe(false);
    expect(checkText(undefined).ok).toBe(false);
  });
  it("типы обращений", () => {
    expect(isKind("bug")).toBe(true);
    expect(isKind("payment")).toBe(true);
    expect(isKind("spam")).toBe(false);
  });
});

describe("контекст", () => {
  it("страница — без ID, токенов и запроса", () => {
    const c = cleanContext({ path: "/mocks/result/abc?x=1", platform: "web" }, { app: false, lang: null });
    expect(c).toEqual({ path: "/mocks/result/[id]", platform: "web", appVersion: null, lang: "ru" });
    expect(cleanContext({ path: "/community/chats/0f8b2c1a-1111-4222-8333-444455556666" }, { app: false, lang: "uz" }).path).toBe("/community/chats/[id]");
  });
  it("чужой адрес и мусор — корень", () => {
    expect(cleanContext({ path: "https://evil.example/x" }, { app: false, lang: null }).path).toBe("/");
    expect(cleanContext({ path: 42 }, { app: false, lang: null }).path).toBe("/");
  });
  it("приложение — по заголовку или по телу; версия только у приложения", () => {
    expect(cleanContext({ platform: "app", appVersion: "0.5.3" }, { app: false, lang: "en" })).toMatchObject({ platform: "app", appVersion: "0.5.3", lang: "en" });
    expect(cleanContext({ platform: "app" }, { app: false, lang: null })).toMatchObject({ platform: "app", appVersion: null });
    expect(cleanContext({ platform: "desktop" }, { app: false, lang: null }).platform).toBe("web");
    expect(cleanContext({ platform: "web", appVersion: "1.0.0" }, { app: true, lang: null })).toMatchObject({ platform: "app", appVersion: "1.0.0" });
    expect(cleanContext({ platform: "tg", appVersion: "1.0.0" }, { app: false, lang: null })).toMatchObject({ platform: "tg", appVersion: null });
  });
  it("версия — только цифры и точки", () => {
    expect(cleanVersion("0.5.3")).toBe("0.5.3");
    expect(cleanVersion("1.2.0-beta.1")).toBe("1.2.0-beta.1");
    expect(cleanVersion("<script>")).toBeNull();
    expect(cleanVersion("")).toBeNull();
  });
});

describe("скриншот", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  it("тип — по байтам, PDF не принимаем", () => {
    expect(shotType(png)).toBe("image/png");
    expect(shotType(jpg)).toBe("image/jpeg");
    expect(shotType(webp)).toBe("image/webp");
    expect(shotType(pdf)).toBeNull();
    expect(checkShot(pdf).ok).toBe(false);
  });
  it("пустой и больше 4 МБ — нельзя", () => {
    expect(checkShot(new Uint8Array()).ok).toBe(false);
    const big = new Uint8Array(SHOT_MAX + 1);
    big.set(png);
    expect(checkShot(big).ok).toBe(false);
    expect(checkShot(png)).toEqual({ ok: true, type: "image/png" });
  });
});

describe("карточка для команды", () => {
  it("экранирует текст ученика, показывает где и кто, кнопки «Ответить» и «Закрыть»", () => {
    const c = staffCard(ticket());
    expect(c.text).toContain("&lt;b&gt;вообще&lt;/b&gt;");
    expect(c.text).toContain("@anya");
    expect(c.text).toContain("/more · Telegram · ru");
    expect(c.text).toContain("30.12 00:30");
    expect(c.text).toContain(`№${ticketNo(ID)}`);
    expect(c.reply_markup.inline_keyboard[0].map((b) => b.callback_data)).toEqual([`hd:r:${ID}`, `hd:x:${ID}`]);
  });
  it("приложение — с версией; закрытое — «Открыть снова»", () => {
    const c = staffCard(ticket({ status: "closed", context: { path: "/support", platform: "app", appVersion: "0.5.3", lang: "uz" } }));
    expect(c.text).toContain("приложение · версия 0.5.3");
    expect(c.reply_markup.inline_keyboard[0].map((b) => b.callback_data)).toEqual([`hd:r:${ID}`, `hd:o:${ID}`]);
  });
  it("последние 4 сообщения переписки, длинный текст обрезан", () => {
    const replies = Array.from({ length: 6 }, (_, i) => ({ id: String(i), author: (i % 2 ? "user" : "staff") as "user" | "staff", text: `сообщение ${i}`, by: i % 2 ? null : "@team", created_at: "2026-12-29T20:00:00Z" }));
    const c = staffCard(ticket({ text: "я".repeat(3000), replies }));
    expect(c.text).toContain("ещё сообщений раньше: 2");
    expect(c.text).not.toContain("сообщение 1");
    expect(c.text).toContain("сообщение 5");
    expect(c.text).toContain("Ответ команды (@team)");
    expect(c.text.length).toBeLessThan(3500);
  });
});

describe("кнопки бота", () => {
  it("разбирает свои кнопки и не трогает чужие", () => {
    expect(parseSupportCallback(`hd:r:${ID}`)).toEqual({ action: "reply", id: ID });
    expect(parseSupportCallback(`hd:x:${ID}`)).toEqual({ action: "close", id: ID });
    expect(parseSupportCallback(`hd:o:${ID}`)).toEqual({ action: "reopen", id: ID });
    expect(parseSupportCallback("hd:r:123")).toBeNull();
    expect(parseSupportCallback(`bt:ok:${ID}`)).toBeNull();
    expect(parseSupportCallback(undefined)).toBeNull();
  });
  it("ответ ученику — экранирован, с номером обращения", () => {
    const m = userReplyMessage({ id: ID, kind: "payment" }, "Проверили <оплату>");
    expect(m).toContain("&lt;оплату&gt;");
    expect(m).toContain("(оплата)");
  });
  it("ошибки — понятным текстом", () => {
    expect(supportError("limit")).toContain("5");
    expect(supportError("whatever")).toContain("Не получилось");
  });
});
