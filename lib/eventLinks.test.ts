import { describe, expect, it } from "vitest";
import { eventBotLink, eventIdFromPath, eventIdFromStart, eventJoinPath, eventShareUrl, isEventId } from "./eventLinks";

describe("ссылки на запись на ивент", () => {
  it("сайт, бот и путь после входа", () => {
    expect(eventShareUrl("https://uh.test/", "ev-ab12")).toBe("https://uh.test/e/ev-ab12");
    expect(eventBotLink("@uh_bot", "ev-ab12")).toBe("https://t.me/uh_bot?start=ev_ev-ab12");
    expect(eventJoinPath("ev-ab12")).toBe("/events?ev=ev-ab12&join=1");
  });
  it("разбор: /start ev_<id> и /events?ev=<id>; мусор и чужие адреса — null", () => {
    expect(eventIdFromStart("ev_ev-ab12")).toBe("ev-ab12");
    expect(eventIdFromStart("ci_123")).toBeNull();
    expect(eventIdFromStart("ev_../../x")).toBeNull();
    expect(eventIdFromPath("/events?ev=ev-ab12&join=1")).toBe("ev-ab12");
    expect(eventIdFromPath("/events#ev-ab12")).toBeNull();
    expect(eventIdFromPath("/programs?ev=ev-ab12")).toBeNull();
    expect(eventIdFromPath("/events?ev=%3Cscript%3E")).toBeNull();
    expect(isEventId("tashkent-tech-mun")).toBe(true);
    expect(isEventId("A")).toBe(false);
  });
});
