import { describe, expect, it } from "vitest";
import {
  DECLINE_COOLDOWN_DAYS, friendBotLink, friendCodeFromPath, friendCodeFromStart, friendLink, friendsPath, invitesLeft, inviteTitle, isFriendCode, makeFriendCode,
  matchPerson, namesLine, otherOf, pair, parseFriendCode, relationOf, requestDecision, respondStatus, type FriendRow,
} from "./friends";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const NOW = Date.parse("2026-12-29T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const row = (p: Partial<FriendRow>): FriendRow => ({ ...pair(A, B), requested_by: A, status: "pending", updated_at: ago(1000), notified_at: ago(1000), ...p });

describe("код ссылки", () => {
  it("8 знаков без похожих букв и цифр", () => {
    const code = makeFriendCode(Uint8Array.from([0, 1, 2, 3, 31, 32, 255, 100]));
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(isFriendCode(code)).toBe(true);
    expect(isFriendCode("ABCDEFGI")).toBe(false); // I похожа на 1
    expect(isFriendCode("abcdefgh")).toBe(false);
    expect(() => makeFriendCode(new Uint8Array(4))).toThrow();
  });
  it("код из ввода: сам код, ссылка сайта, ссылка бота", () => {
    expect(parseFriendCode("k7m2q9xa")).toBe("K7M2Q9XA");
    expect(parseFriendCode(" K7M2-Q9XA ")).toBe("K7M2Q9XA");
    expect(parseFriendCode("https://unihelper.net/f/K7M2Q9XA")).toBe("K7M2Q9XA");
    expect(parseFriendCode("Добавь меня: https://unihelper.net/f/K7M2Q9XA спасибо")).toBe("K7M2Q9XA");
    expect(parseFriendCode("https://t.me/unihelper_bot?start=fr_K7M2Q9XA")).toBe("K7M2Q9XA");
    expect(parseFriendCode("https://t.me/unihelper_bot?startapp=fr_k7m2q9xa")).toBe("K7M2Q9XA");
    expect(parseFriendCode("fr_K7M2Q9XA")).toBe("K7M2Q9XA");
    expect(parseFriendCode("https://unihelper.net/f/K7M2Q9XAB")).toBeNull();
    expect(parseFriendCode("K7M2Q9X0")).toBeNull(); // 0 нет в алфавите
    expect(parseFriendCode("")).toBeNull();
    expect(parseFriendCode(null)).toBeNull();
  });
  it("параметр /start бота и адрес возврата после входа", () => {
    expect(friendCodeFromStart("fr_k7m2q9xa")).toBe("K7M2Q9XA");
    expect(friendCodeFromStart("ev_abc")).toBeNull();
    expect(friendCodeFromStart("fr_K7M2Q9X")).toBeNull();
    expect(friendCodeFromPath("/community/friends?add=K7M2Q9XA")).toBe("K7M2Q9XA");
    expect(friendCodeFromPath("/community/friends?x=1&add=K7M2Q9XA#top")).toBe("K7M2Q9XA");
    expect(friendCodeFromPath("/community/friends")).toBeNull();
    expect(friendCodeFromPath("/events?add=K7M2Q9XA")).toBeNull();
  });
  it("ссылки", () => {
    expect(friendLink("https://unihelper.net/", "K7M2Q9XA")).toBe("https://unihelper.net/f/K7M2Q9XA");
    expect(friendBotLink("@unihelper_bot", "K7M2Q9XA")).toBe("https://t.me/unihelper_bot?start=fr_K7M2Q9XA");
    expect(friendsPath("K7M2Q9XA")).toBe("/community/friends?add=K7M2Q9XA");
    expect(friendsPath("bad")).toBe("/community/friends");
    expect(friendsPath()).toBe("/community/friends");
  });
});

describe("дружба", () => {
  it("пара хранится в одном порядке", () => {
    expect(pair(B, A)).toEqual({ user_a: A, user_b: B });
    expect(pair(A, B)).toEqual({ user_a: A, user_b: B });
    expect(otherOf(pair(A, B), B)).toBe(A);
  });
  it("кто мы друг другу", () => {
    expect(relationOf(null, A, B)).toBe("none");
    expect(relationOf(null, A, A)).toBe("self");
    expect(relationOf(row({ status: "pending", requested_by: A }), A, B)).toBe("outgoing");
    expect(relationOf(row({ status: "pending", requested_by: A }), B, A)).toBe("incoming");
    expect(relationOf(row({ status: "accepted" }), B, A)).toBe("friends");
    expect(relationOf(row({ status: "declined" }), A, B)).toBe("none");
    expect(relationOf(row({ status: "cancelled" }), A, B)).toBe("none");
  });
  it("заявка: новая, повторная, встречная, уже друзья", () => {
    expect(requestDecision(null, A, NOW)).toEqual({ kind: "insert" });
    expect(requestDecision(row({ status: "accepted" }), A, NOW)).toEqual({ kind: "already", relation: "friends" });
    expect(requestDecision(row({ status: "pending", requested_by: A }), A, NOW)).toEqual({ kind: "already", relation: "outgoing" });
    expect(requestDecision(row({ status: "pending", requested_by: B }), A, NOW)).toEqual({ kind: "accept" });
  });
  it("после отказа — не раньше чем через 30 дней; уведомление — не чаще раза в сутки", () => {
    const days = (n: number) => n * 86400_000;
    expect(requestDecision(row({ status: "declined", requested_by: A, updated_at: ago(days(3)) }), A, NOW)).toEqual({ kind: "cooldown" });
    expect(requestDecision(row({ status: "declined", requested_by: A, updated_at: ago(days(DECLINE_COOLDOWN_DAYS + 1)), notified_at: ago(days(31)) }), A, NOW)).toEqual({ kind: "reopen", notify: true });
    // Я когда-то отклонил его заявку, теперь сам зову — можно сразу.
    expect(requestDecision(row({ status: "declined", requested_by: B, updated_at: ago(days(1)), notified_at: ago(days(1) + 1000) }), A, NOW)).toEqual({ kind: "reopen", notify: true });
    // Отправил, отменил, отправил снова в тот же день — заявка есть, второго уведомления нет.
    expect(requestDecision(row({ status: "cancelled", requested_by: A, notified_at: ago(60_000) }), A, NOW)).toEqual({ kind: "reopen", notify: false });
    expect(requestDecision(row({ status: "cancelled", requested_by: A, notified_at: null }), A, NOW)).toEqual({ kind: "reopen", notify: true });
  });
  it("ответы: принять и отклонить — только получатель, отменить — только отправитель, удалить — только друзей", () => {
    const p = row({ status: "pending", requested_by: A });
    expect(respondStatus(p, B, "accept")).toBe("accepted");
    expect(respondStatus(p, B, "decline")).toBe("declined");
    expect(respondStatus(p, A, "accept")).toBeNull();
    expect(respondStatus(p, A, "cancel")).toBe("cancelled");
    expect(respondStatus(p, B, "cancel")).toBeNull();
    expect(respondStatus(p, A, "remove")).toBeNull();
    expect(respondStatus(row({ status: "accepted" }), B, "remove")).toBe("cancelled");
    expect(respondStatus(row({ status: "accepted" }), A, "accept")).toBeNull();
    expect(respondStatus(null, A, "remove")).toBeNull();
  });
});

describe("приглашения и подписи", () => {
  it("остаток приглашений на сегодня", () => {
    expect(invitesLeft(0)).toBe(20);
    expect(invitesLeft(18)).toBe(2);
    expect(invitesLeft(25)).toBe(0);
    expect(invitesLeft(-3)).toBe(20);
  });
  it("поиск друга по имени, городу и навыкам", () => {
    const p = { name: "Азиз Каримов", city: "Ташкент", skills: ["Python", "Дебаты"] };
    expect(matchPerson(p, "")).toBe(true);
    expect(matchPerson(p, "азиз")).toBe(true);
    expect(matchPerson(p, "python ташкент")).toBe(true);
    expect(matchPerson(p, "самарканд")).toBe(false);
    expect(matchPerson({ name: "Алёна" }, "алена")).toBe(true);
  });
  it("подпись к аватарам друзей", () => {
    expect(namesLine(["Азиз К."])).toBe("Азиз К.");
    expect(namesLine(["Азиз К.", "Мадина"])).toBe("Азиз К. и Мадина");
    expect(namesLine(["Азиз К.", "Мадина", "Тимур", "Лола"])).toBe("Азиз К., Мадина и ещё 2");
    expect(namesLine(["А", "Б", "В"], 3)).toBe("А, Б и В");
    expect(inviteTitle("Азиз К.", "MUN Tashkent")).toBe("Азиз К. зовёт тебя на ивент «MUN Tashkent»");
  });
});

describe("имя в списке всех участников", () => {
  it("«Имя Ф.» из ФИО, пусто — null", async () => {
    const { directoryName } = await import("./friends");
    expect(directoryName("Азиз Каримов")).toBe("Азиз К.");
    expect(directoryName("  азиз   каримович  умаров ")).toBe("азиз К.");
    expect(directoryName("Madina")).toBe("Madina");
    expect(directoryName("")).toBeNull();
    expect(directoryName(null)).toBeNull();
    expect(directoryName("A")).toBeNull();
  });
});
