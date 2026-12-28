import { describe, expect, it } from "vitest";
import { adminMenuRows } from "./adminPanel";
import { parseWish, shuffled, WISH_TEXT_COPY, WISH_TEXT_POPUP, wishAlert, wishConfirm, WISHES, wishKeyboard, wishPanel, wishPostText, wishTargets } from "./wishes";

// Детерминированный «случайный» генератор для проверок.
const seq = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("подарки-пожелания", () => {
  it("20 пожеланий, каждое помещается в окошко Telegram (до 200 символов)", () => {
    expect(WISHES).toHaveLength(20);
    for (let i = 0; i < WISHES.length; i++) expect(wishAlert(i).length).toBeLessThanOrEqual(200);
    expect(wishAlert(1)).toBe("🎁 May you get accepted into your dream university!");
  });

  it("окошко: 5 рядов по 4 подарка, все номера по разу, порядок перемешан", () => {
    const kb = wishKeyboard("popup", seq());
    expect(kb.inline_keyboard).toHaveLength(5);
    expect(kb.inline_keyboard.every((r) => r.length === 4)).toBe(true);
    const ids = kb.inline_keyboard.flat().map((x) => x.callback_data);
    expect(new Set(ids).size).toBe(20);
    expect(ids.every((d) => parseWish(d) != null)).toBe(true);
    expect(ids).not.toEqual(WISHES.map((_, i) => `wish:${i}`));
    expect(kb.inline_keyboard.flat().every((x) => x.text === "🎁" && !x.copy_text)).toBe(true);
  });

  it("копирование: кнопка копирует пожелание, без обращения к боту", () => {
    const kb = wishKeyboard("copy", seq(3));
    const all = kb.inline_keyboard.flat();
    expect(all.every((x) => !x.callback_data && x.copy_text?.text.startsWith("🎁 May"))).toBe(true);
    expect(new Set(all.map((x) => x.copy_text!.text)).size).toBe(20);
    expect(wishPostText("copy")).toBe(WISH_TEXT_COPY);
    expect(wishPostText("popup")).toBe(WISH_TEXT_POPUP);
  });

  it("разбор кнопки wish:<номер>", () => {
    expect(parseWish("wish:0")).toBe(0);
    expect(parseWish("wish:19")).toBe(19);
    expect(parseWish("wish:20")).toBeNull();
    expect(parseWish("wish:-1")).toBeNull();
    expect(parseWish("gw:jn:1")).toBeNull();
    expect(parseWish(undefined)).toBeNull();
  });

  it("перемешивание не теряет элементов", () => {
    expect(shuffled([1, 2, 3, 4, 5], seq(11)).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("админка: выключено — только «Включить»; включено — предпросмотр и отправка", () => {
    const off = wishPanel({ enabled: false, mode: "popup" });
    const offData = off.keyboard.inline_keyboard.flat().map((x) => x.callback_data);
    expect(offData).toContain("ad:wish:on");
    expect(offData).not.toContain("ad:wish:pick");
    const on = wishPanel({ enabled: true, mode: "copy" });
    const onData = on.keyboard.inline_keyboard.flat().map((x) => x.callback_data);
    expect(onData).toEqual(expect.arrayContaining(["ad:wish:off", "ad:wish:mode", "ad:wish:test", "ad:wish:pick", "ad:menu"]));
    expect(on.text).toContain("копируется");
    expect(adminMenuRows().flat().map((x) => x.callback_data)).toContain("ad:wish");
  });

  it("выбор чата и подтверждение; кнопки укладываются в 64 байта", () => {
    const t = { chat_id: -1001234567890, title: "UniHelper <Новости>", type: "channel", username: "uniHelper_uz" };
    const list = wishTargets([t]);
    expect(list.keyboard.inline_keyboard[0][0].callback_data).toBe("ad:wish:to:-1001234567890");
    expect(wishTargets([]).text).toContain("не администратор");
    const c = wishConfirm(t, "popup");
    expect(c.text).toContain("UniHelper &lt;Новости&gt;");
    expect(c.keyboard.inline_keyboard[0][0].callback_data).toBe("ad:wish:go:-1001234567890");
    for (const b of [...list.keyboard.inline_keyboard.flat(), ...c.keyboard.inline_keyboard.flat()]) expect(Buffer.byteLength(b.callback_data ?? "")).toBeLessThanOrEqual(64);
  });
});
