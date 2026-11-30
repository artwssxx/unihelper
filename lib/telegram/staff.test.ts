import { describe, expect, it } from "vitest";
import { eventSchema } from "@/lib/content/schemas";
import { advance, applyText, buildEvent, clearField, nextStep, parseDate, parseUrl, parseWho, previewText, staffMenu, type EventDraft } from "./staff";

const NOW = new Date("2026-11-30T12:00:00+05:00");

describe("дата ивента (по Ташкенту)", () => {
  it("полная, без года, ISO, без времени", () => {
    expect(parseDate("12.12.2026 18:00", NOW)).toEqual({ iso: "2026-12-12T18:00:00+05:00" });
    expect(parseDate("12.12 18:30", NOW)).toEqual({ iso: "2026-12-12T18:30:00+05:00" });
    expect(parseDate("5.1 9.00", NOW)).toEqual({ iso: "2027-01-05T09:00:00+05:00" });
    expect(parseDate("2027-02-03 10:15", NOW)).toEqual({ iso: "2027-02-03T10:15:00+05:00" });
    expect(parseDate("15.12.26", NOW)).toEqual({ iso: "2026-12-15T10:00:00+05:00" });
  });
  it("ошибки: прошлое, несуществующий день, мусор, слишком далеко", () => {
    expect(parseDate("01.11.2026 10:00", NOW)).toHaveProperty("error");
    expect(parseDate("31.02.2027", NOW)).toHaveProperty("error");
    expect(parseDate("завтра", NOW)).toHaveProperty("error");
    expect(parseDate("12.12.2026 25:00", NOW)).toHaveProperty("error");
    expect(parseDate("12.12.2030", NOW)).toHaveProperty("error");
  });
});

describe("ссылка на регистрацию", () => {
  it("https, http и t.me без схемы", () => {
    expect(parseUrl("https://forms.gle/abc")).toBe("https://forms.gle/abc");
    expect(parseUrl("t.me/unihelper_events")).toBe("https://t.me/unihelper_events");
    expect(parseUrl("javascript:alert(1)")).toBeNull();
    expect(parseUrl("просто текст")).toBeNull();
  });
});

describe("мастер ивента", () => {
  it("проходит шаги по порядку и собирает валидный ивент", () => {
    let d: EventDraft = advance({ step: "cover" });
    expect(d.step).toBe("cover");
    d = advance({ ...d, cover: "https://x.supabase.co/storage/v1/object/public/event-covers/a.jpg" });
    expect(d.step).toBe("title");
    for (const [text, step] of [["Хакатон по ИИ для школьников", "type"]] as const) {
      const r = applyText(d, text, NOW);
      if ("error" in r) throw new Error(r.error);
      d = r.draft;
      expect(d.step).toBe(step);
    }
    d = advance({ ...d, type: "hackathon" });
    expect(d.step).toBe("date");
    const steps: [string, string][] = [["20.12.2026 10:00", "place"], ["Ташкент, IT Park", "organizer"], ["IT Park", "description"], ["48 часов, команды по 3–4 человека, менторы и призы.", "tags"]];
    for (const [text, step] of steps) {
      const r = applyText(d, text, NOW);
      if ("error" in r) throw new Error(r.error);
      d = r.draft;
      expect(d.step).toBe(step);
    }
    d = advance({ ...d, tags: ["cs"], tagsDone: true });
    expect(d.step).toBe("reg");
    d = advance({ ...d, registrationMode: "unihelper" });
    expect(d.step).toBe("capacity");
    expect(applyText(d, "ноль", NOW)).toHaveProperty("error");
    let r = applyText(d, "60", NOW);
    if ("error" in r) throw new Error();
    d = r.draft;
    expect(d.step).toBe("questions");
    r = applyText(d, "Есть ли команда?\nКакой язык знаешь?", NOW);
    if ("error" in r) throw new Error();
    d = r.draft;
    expect(d.step).toBe("preview");
    const ev = buildEvent(d, "ev-test1");
    expect(eventSchema.safeParse(ev).success).toBe(true);
    expect(ev).toMatchObject({ online: false, capacity: 60, questions: ["Есть ли команда?", "Какой язык знаешь?"], cover: expect.stringContaining("event-covers") });
    expect(previewText(d)).toContain("Хакатон по ИИ");
  });
  it("онлайн, внешняя ссылка, без обложки — тоже валидно", () => {
    const d: EventDraft = { step: "preview", cover: null, title: "Вебинар про GKS", type: "webinar", startsAt: "2026-12-20T19:00:00+05:00", online: true, location: "Онлайн", organizer: "UniHelper", description: "Разбор эссе GKS и вопросы.", tags: ["any"], tagsDone: true, registrationMode: "external", externalUrl: "https://forms.gle/x" };
    expect(nextStep(d)).toBe("preview");
    const ev = buildEvent(d, "ev-test2");
    expect(eventSchema.safeParse(ev).success).toBe(true);
    expect(ev.cover).toBeUndefined();
    expect(ev.capacity).toBe(0);
  });
  it("правка поля: спрашивает только его и возвращается к предпросмотру", () => {
    const d: EventDraft = { step: "preview", cover: null, title: "Вебинар", type: "webinar", startsAt: "2026-12-20T19:00:00+05:00", online: true, location: "Онлайн", organizer: "UH", description: "Длинное описание вебинара тут.", tags: ["any"], tagsDone: true, registrationMode: "external", externalUrl: "https://a.b/c" };
    const e = clearField(d, "date");
    expect(e.step).toBe("date");
    const r = applyText(e, "21.12.2026 19:00", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft.step).toBe("preview");
    expect(clearField(d, "reg").step).toBe("reg");
  });
  it("текст на шаге с кнопками — подсказка", () => {
    expect(applyText({ step: "type", cover: null, title: "x" }, "хакатон", NOW)).toHaveProperty("error");
  });
});

describe("команда", () => {
  it("кто: ID или @username", () => {
    expect(parseWho("123456789")).toEqual({ telegramId: 123456789 });
    expect(parseWho("@Some_User")).toEqual({ username: "some_user" });
    expect(parseWho("@x")).toBeNull();
    expect(parseWho("1; drop table")).toBeNull();
  });
  it("модератору — только ивенты, админу — ещё оплаты, жалобы, команда", () => {
    const flat = (r: "admin" | "moderator") => staffMenu(r).keyboard.inline_keyboard.flat().map((b) => b.callback_data);
    expect(flat("moderator")).toEqual(["st:new", "st:events"]);
    expect(flat("admin")).toEqual(expect.arrayContaining(["st:new", "st:events", "st:stats", "st:pays", "st:reports", "st:team"]));
  });
});
