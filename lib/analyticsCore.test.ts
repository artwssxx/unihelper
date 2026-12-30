import { describe, expect, it } from "vitest";
import {
  ID_RE, SESSION_IDLE_MS, cleanCode, cleanProps, cleanUtm, deviceClass, isUntracked, nextSession, parseUtm, randomId,
  referrerHost, sanitizePath,
} from "./analyticsCore";

describe("своя аналитика: адреса", () => {
  it("коды приглашений, сертификатов, рефералов и свои колоды — шаблоном", () => {
    expect(sanitizePath("/join/AB12CD")).toBe("/join/[code]");
    expect(sanitizePath("/cert/UH-1234-ABCD")).toBe("/cert/[code]");
    expect(sanitizePath("/r/xYz123")).toBe("/r/[code]");
    expect(sanitizePath("/f/K7M2Q9XA")).toBe("/f/[code]");
    expect(sanitizePath("/flashcards/my-deck-9f2")).toBe("/flashcards/[id]");
    expect(sanitizePath("/flashcards/new")).toBe("/flashcards/new");
  });
  it("длинные числа и токены — шаблоном, адреса статей остаются", () => {
    expect(sanitizePath("/tg/123456789")).toBe("/tg/[n]");
    expect(sanitizePath("/x/Ab3dEfGh1jKlMnOpQrStUv")).toBe("/x/[id]");
    expect(sanitizePath("/blog/how-to-get-gks-scholarship-in-2027")).toBe("/blog/how-to-get-gks-scholarship-in-2027");
    expect(sanitizePath("/lessons/sat-math-1/")).toBe("/lessons/sat-math-1");
    expect(sanitizePath("")).toBe("/");
    expect(sanitizePath("dashboard?x=1#t")).toBe("/dashboard");
  });
  it("служебные страницы и админку не отслеживаем", () => {
    expect(isUntracked("/admin/analytics")).toBe(true);
    expect(isUntracked("/app-embed")).toBe(true);
    expect(isUntracked("/auth/callback")).toBe(true);
    expect(isUntracked("/quiz")).toBe(false);
  });
});

describe("своя аналитика: параметры событий", () => {
  it("только разрешённые ключи и короткие коды", () => {
    expect(cleanProps({ exam: "sat", mode: "hard", name: "Азиз", score: 82.456, ai: true, junk: 1 })).toEqual({ exam: "sat", mode: "hard", score: 82.46, ai: true });
  });
  it("отбрасывает почту, телефоны, Telegram ID, UUID и тексты с пробелами", () => {
    expect(cleanProps({ source: "a@b.uz", program: "998901234567", kind: "65c0e2ae-b1b2-4d37-8f89-6731597e7e6c", template: "my essay" })).toEqual({});
    expect(cleanCode("custom-tum-1")).toBe("custom-tum-1");
    expect(cleanCode("x".repeat(65))).toBeNull();
  });
  it("числа — конечные и не огромные; не объект — пусто", () => {
    expect(cleanProps({ score: Infinity, due: 2e7, cards: 12 })).toEqual({ cards: 12 });
    expect(cleanProps(null)).toEqual({});
    expect(cleanProps(["exam"])).toEqual({});
  });
  it("не больше 8 параметров", () => {
    const many = Object.fromEntries(["exam", "section", "mode", "part", "source", "method", "kind", "system", "template", "visibility"].map((k) => [k, "a"]));
    expect(Object.keys(cleanProps(many))).toHaveLength(8);
  });
});

describe("своя аналитика: источники", () => {
  it("utm-метки: строчные коды без личного", () => {
    expect(parseUtm("?utm_source=Telegram&utm_medium=Post%20Bio&utm_campaign=Winter_2026")).toEqual({ source: "telegram", medium: "post-bio", campaign: "winter_2026" });
    expect(parseUtm("")).toEqual({ source: "", medium: "", campaign: "" });
    expect(cleanUtm("user@mail.com")).toBe("");
    expect(cleanUtm("id998901234567")).toBe("");
  });
  it("источник — только домен; свой сайт — пусто", () => {
    expect(referrerHost("https://www.google.com/search?q=unihelper")).toBe("google.com");
    expect(referrerHost("https://t.me/uniHelper_uz/12", "unihelper.net")).toBe("t.me");
    expect(referrerHost("https://unihelper.net/blog", "unihelper.net")).toBe("");
    expect(referrerHost("https://app.unihelper.net/", "www.unihelper.net")).toBe("");
    expect(referrerHost("android-app://org.telegram.messenger/")).toBe("org.telegram.messenger");
    expect(referrerHost("javascript:alert(1)")).toBe("");
    expect(referrerHost("")).toBe("");
  });
});

describe("своя аналитика: устройство и сеанс", () => {
  it("класс устройства", () => {
    expect(deviceClass("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148")).toBe("mobile");
    expect(deviceClass("Mozilla/5.0 (Linux; Android 13; SM-A145F) Chrome/120 Mobile Safari/537.36")).toBe("mobile");
    expect(deviceClass("Mozilla/5.0 (Linux; Android 13; SM-X200) Chrome/120 Safari/537.36")).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)")).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 1024)).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120", 1440)).toBe("desktop");
    expect(deviceClass("okhttp/4.12.0")).toBe("mobile");
  });
  it("случайный ID подходит под формат", () => {
    const a = randomId();
    expect(a).toMatch(ID_RE);
    expect(randomId()).not.toBe(a);
  });
  it("сеанс продолжается до 30 минут перерыва, дальше — новый", () => {
    const id = () => "newsession01";
    expect(nextSession(null, 1000, id)).toEqual({ id: "newsession01", last: 1000, fresh: true });
    expect(nextSession({ id: "oldsession01", last: 1000 }, 1000 + SESSION_IDLE_MS, id)).toEqual({ id: "oldsession01", last: 1000 + SESSION_IDLE_MS, fresh: false });
    expect(nextSession({ id: "oldsession01", last: 1000 }, 1001 + SESSION_IDLE_MS, id).fresh).toBe(true);
    expect(nextSession({ id: "bad id", last: 1000 }, 2000, id).fresh).toBe(true);
    // Часы ушли назад больше чем на минуту — тоже новый сеанс.
    expect(nextSession({ id: "oldsession01", last: 1_000_000 }, 1000, id).fresh).toBe(true);
  });
});
