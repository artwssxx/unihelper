import { describe, expect, it } from "vitest";
import type { EventItem } from "@/lib/content/events";
import { announceMessage, cardMessage, feedOf, listMessage, matchesSub, subMessage, tgLang, toggleSub } from "./events";

const SITE = "https://uh.test";
const ev = (id: string, over: Partial<EventItem> = {}): EventItem => ({
  id, title: `Ивент ${id}`, type: "hackathon", organizer: "UH", location: "Ташкент", online: false, startsAt: "2026-12-12T13:00:00.000Z", tags: ["cs"],
  registrationMode: "unihelper", capacity: 10, registered: 0, questions: [], isPromoted: false, description: "Описание", ...over,
});
const data = (kb: { inline_keyboard: { callback_data?: string }[][] }) => kb.inline_keyboard.flat().map((b) => b.callback_data).filter(Boolean);

describe("подписка на ивенты", () => {
  it("совпадение направлений, «все», ивент «для всех», свои направления без регистра", () => {
    expect(matchesSub(["cs"], ["cs", "design"])).toBe(true);
    expect(matchesSub(["medicine"], ["cs"])).toBe(false);
    expect(matchesSub(["medicine"], ["any"])).toBe(true);
    expect(matchesSub(["any"], ["cs"])).toBe(true);
    expect(matchesSub(["Робототехника"], ["робототехника"])).toBe(true);
    expect(matchesSub(["cs"], null)).toBe(false);
    expect(matchesSub(["cs"], [])).toBe(false);
  });
  it("переключение: «все» и отдельные направления не смешиваются", () => {
    expect(toggleSub(null, "cs")).toEqual(["cs"]);
    expect(toggleSub(["cs"], "cs")).toEqual([]);
    expect(toggleSub(["cs"], "any")).toEqual(["any"]);
    expect(toggleSub(["any"], "design")).toEqual(["design"]);
    expect(toggleSub(["any"], "any")).toEqual([]);
  });
  it("клавиатура: отметки, «все», «не присылать» только при подписке; данные кнопок до 64 байт", () => {
    const m = subMessage(["cs"]);
    expect(m.keyboard.inline_keyboard.flat().find((b) => b.callback_data === "ev:s:cs")?.text).toBe("✓ IT");
    expect(data(m.keyboard)).toContain("ev:s:off");
    expect(data(subMessage(null).keyboard)).not.toContain("ev:s:off");
    expect(subMessage(null, ["cs"]).text).toContain("По анкете тебе подходят: IT");
    expect(data(m.keyboard).every((d) => Buffer.byteLength(d!) <= 64)).toBe(true);
  });
});

describe("лента и карточка", () => {
  const events = Array.from({ length: 7 }, (_, i) => ev(`ev-${i}`, i % 2 ? { tags: ["design"] } : {}));
  it("страницы по 5, номера открывают ивент, листание, «мои направления»", () => {
    const p0 = listMessage(events, 0, "a", ["cs"], SITE);
    expect(data(p0.keyboard).filter((d) => d!.startsWith("ev:o:"))).toHaveLength(5);
    expect(data(p0.keyboard)).toContain("ev:l:1:a");
    expect(data(p0.keyboard)).toContain("ev:l:0:m");
    const mine = listMessage(events, 0, "m", ["cs"], SITE);
    expect(mine.text).toContain("по твоим направлениям");
    expect(feedOf(events, "m", ["cs"])).toHaveLength(4);
    expect(feedOf(events, "m", ["any"])).toHaveLength(7);
    expect(listMessage([], 0, "a", null, SITE).text).toContain("Подпишись");
  });
  it("кнопки по способу записи и состоянию", () => {
    const e = ev("ev-x");
    expect(data(cardMessage(e, { linked: true, status: null, full: false }, SITE).keyboard)).toContain("ev:r:ev-x");
    expect(cardMessage(e, { linked: true, status: null, full: true }, SITE).keyboard.inline_keyboard[0][0].text).toBe("В лист ожидания");
    expect(data(cardMessage(e, { linked: true, status: "registered", full: false }, SITE).keyboard)).toEqual(expect.arrayContaining(["ev:t:ev-x", "ev:c:ev-x"]));
    // Без аккаунта или без анкеты — сначала регистрация в мини-приложении, после неё сразу запись на этот ивент.
    const guest = cardMessage(e, { linked: false, status: null, full: false }, SITE);
    expect(guest.keyboard.inline_keyboard[0][0]).toMatchObject({ text: "Зарегистрироваться и записаться", web_app: { url: `${SITE}/tg?to=${encodeURIComponent("/events?ev=ev-x&join=1")}` } });
    expect(guest.text).toContain("нужен аккаунт UniHelper");
    expect(cardMessage(e, { linked: true, profile: false, status: null, full: false }, SITE).keyboard.inline_keyboard[0][0].text).toBe("Заполнить анкету и записаться");
    expect(cardMessage(ev("ev-ap", { registrationMode: "application" }), { linked: true, profile: true, status: null, full: false }, SITE).keyboard.inline_keyboard[0][0].web_app?.url).toContain(encodeURIComponent("/events?ev=ev-ap&join=1"));
    // «Поделиться» — ссылка на ивент в боте.
    const share = cardMessage(e, { linked: true, status: null, full: false }, SITE, "ru", undefined, "uh_bot").keyboard.inline_keyboard.flat().find((b) => b.text === "Поделиться ивентом");
    expect(share?.url).toContain(encodeURIComponent("https://t.me/uh_bot?start=ev_ev-x"));
    expect(cardMessage(ev("ev-y", { registrationMode: "external", externalUrl: "https://forms.gle/x" }), { linked: true, status: null, full: false }, SITE).keyboard.inline_keyboard[0][0].url).toBe("https://forms.gle/x");
    expect(cardMessage(ev("ev-z", { descriptionUz: "Tavsif" }), { linked: true, status: null, full: false }, SITE, "uz").text).toContain("Tavsif");
    expect(cardMessage(ev("ev-h", { format: "hybrid", online: true }), { linked: true, status: null, full: false }, SITE).text).toContain("Офлайн и онлайн · Ташкент");
  });
  it("уведомление о новом ивенте — с кнопкой настройки подписки; язык из Telegram", () => {
    expect(data(announceMessage(ev("ev-a"), SITE).keyboard)).toContain("ev:sub");
    expect([tgLang("uz"), tgLang("en-US"), tgLang("ru"), tgLang(undefined)]).toEqual(["uz", "en", "ru", "ru"]);
  });
});
