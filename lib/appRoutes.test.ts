import { describe, expect, it } from "vitest";
import { siteEquivalent, appRouteFor, sitePath } from "./appRoutes";

describe("ссылки сайта → экраны приложения", () => {
  it("путь без адреса: свои адреса — да, чужие — нет", () => {
    expect(sitePath("/events#ev-1")).toBe("/events#ev-1");
    expect(sitePath("https://unihelper.net/coins")).toBe("/coins");
    expect(sitePath("https://UniHelper.net")).toBe("/");
    expect(sitePath("https://unihelper-eight.vercel.app?x=1")).toBe("/?x=1");
    expect(sitePath("https://evil.example/events#x")).toBeNull();
    expect(sitePath("//evil.example/x")).toBeNull();
    expect(sitePath("")).toBeNull();
    expect(sitePath(null)).toBeNull();
  });

  it("уведомление о заявке (/events#<ивент>) открывает экран ивента", () => {
    expect(appRouteFor("/events#ev-hack")).toBe("/event/ev-hack");
    expect(appRouteFor("/events?ev=ev-hack&join=1")).toBe("/event/ev-hack");
    expect(appRouteFor("/e/ev-hack")).toBe("/event/ev-hack");
    expect(appRouteFor("https://unihelper.net/e/ev%20x")).toBe("/event/ev%20x");
    expect(appRouteFor("/events")).toBe("/events");
    expect(appRouteFor("/events#")).toBe("/events");
    expect(appRouteFor("/events#bad id with spaces")).toBe("/events");
    expect(appRouteFor("/e/")).toBeNull();
  });

  it("монеты, Pro, моки, план, Юни и главная", () => {
    expect(appRouteFor("/coins")).toBe("/coins");
    expect(appRouteFor("/pricing/buy")).toBe("/pro");
    expect(appRouteFor("/pricing")).toBe("/pro");
    expect(appRouteFor("/mocks/history")).toBe("/mocks/history");
    expect(appRouteFor("/mocks/report")).toBe("/mocks");
    expect(appRouteFor("/plan")).toBe("/plan");
    expect(appRouteFor("/assistant?q=1")).toBe("/yuni");
    expect(appRouteFor("/dashboard")).toBe("/");
    expect(appRouteFor("/")).toBe("/");
    expect(appRouteFor("/programs")).toBe("/programs");
  });

  it("неизвестное и чужое — null (остаёмся в списке)", () => {
    expect(appRouteFor("/admin")).toBeNull();
    expect(appRouteFor("https://t.me/bot")).toBeNull();
    expect(appRouteFor(undefined)).toBeNull();
  });
  it("maps learning and application sections to native screens", () => {
    expect(appRouteFor("/lessons")).toBe("/lessons");
    expect(appRouteFor("/lessons/sat-math-1")).toBe("/lessons/sat-math-1");
    expect(appRouteFor("/lessons/review")).toBe("/review");
    expect(appRouteFor("/lessons/notes")).toBe("/lessons/notes");
    expect(appRouteFor("/flashcards")).toBe("/flashcards");
    expect(appRouteFor("/essays")).toBe("/essays");
    expect(appRouteFor("https://unihelper.net/diary")).toBe("/diary");
    expect(appRouteFor("/review")).toBe("/app-review");
    expect(appRouteFor("/activities")).toBe("/activities");
    expect(appRouteFor("/community")).toBe("/community");
    expect(appRouteFor("/portfolio")).toBe("/portfolio");
    expect(appRouteFor("/mocks/speaking")).toBe("/mocks");
  });
  it("opens community chats and organisations from notification links", () => {
    expect(appRouteFor("/community/chats?c=3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c")).toBe("/community/chat/3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c");
    expect(appRouteFor("/community/org/abc")).toBe("/community/org/abc");
    expect(appRouteFor("/community/chats")).toBe("/community");
  });
  it("opens support tickets from a support reply notification", () => {
    expect(appRouteFor("/support#0f8b2c1a-1111-4222-8333-444455556666")).toBe("/support");
    expect(siteEquivalent("/support")).toBe("/support");
  });
  it("opens the study timer, career test and friends natively", () => {
    expect(appRouteFor("/timer")).toBe("/timer");
    expect(appRouteFor("https://unihelper.net/career")).toBe("/career");
    expect(appRouteFor("/community/friends")).toBe("/community/friends");
    expect(appRouteFor("/community/friends?add=k7m2q9xa")).toBe("/community/friends?add=K7M2Q9XA");
    expect(appRouteFor("/community/friends?add=bad")).toBe("/community/friends");
    expect(appRouteFor("https://unihelper.net/f/K7M2Q9XA")).toBe("/community/friends?add=K7M2Q9XA");
    expect(appRouteFor("/f/nope")).toBeNull();
    expect(siteEquivalent("/community/friends?add=K7M2Q9XA")).toBe("/community/friends");
    expect(siteEquivalent("/community/chat/abc")).toBe("/community");
    expect(siteEquivalent("/f/K7M2Q9XA")).toBe("/community/friends");
    expect(siteEquivalent("/timer")).toBe("/timer");
    expect(siteEquivalent("/career")).toBe("/career");
  });
  it("opens mock results, full mocks and the interview simulator natively", () => {
    expect(appRouteFor("/mocks/result/3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c")).toBe("/mocks/result?id=3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c");
    expect(appRouteFor("/mocks/result/")).toBe("/mocks");
    expect(appRouteFor("/mocks/full?id=3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c")).toBe("/mocks/full?id=3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c");
    expect(appRouteFor("https://unihelper.net/mocks/full?new=ielts")).toBe("/mocks/full?new=ielts");
    expect(appRouteFor("/mocks/full?new=toefl")).toBe("/mocks");
    expect(appRouteFor("/mocks/full")).toBe("/mocks");
    expect(appRouteFor("/interview")).toBe("/interview");
    expect(appRouteFor("/interview#progress")).toBe("/interview");
    expect(siteEquivalent("/interview")).toBe("/interview");
    expect(siteEquivalent("/mocks/full?id=x")).toBe("/mocks/full");
    expect(siteEquivalent("/mocks/result?id=x")).toBe("/mocks/result");
  });
  it("opens a program from ?open=", () => {
    expect(appRouteFor("/programs?open=kr-snu-cs")).toBe("/program/kr-snu-cs");
    expect(appRouteFor("/programs")).toBe("/programs");
  });
  it("opens profile, parent cabinet and family invites", () => {
    expect(appRouteFor("/profile")).toBe("/profile");
    expect(appRouteFor("/parent")).toBe("/parent");
    expect(appRouteFor("https://unihelper.net/join/AB12CD34")).toBe("/profile/join?code=AB12CD34");
  });
  it("maps app screens back to site addresses for analytics, without ids", () => {
    expect(siteEquivalent("/")).toBe("/dashboard");
    expect(siteEquivalent("/event/abc123")).toBe("/events");
    expect(siteEquivalent("/program/kr-snu")).toBe("/programs");
    expect(siteEquivalent("/yuni")).toBe("/assistant");
    expect(siteEquivalent("/review")).toBe("/lessons/review");
    expect(siteEquivalent("/app-review")).toBe("/review");
    expect(siteEquivalent("/essays/x1")).toBe("/essays");
    expect(siteEquivalent("/mocks/run?exam=sat")).toBe("/mocks/run");
    expect(siteEquivalent("/flashcards/lesson-1")).toBe("/flashcards");
  });
});
