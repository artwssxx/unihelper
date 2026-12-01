import { describe, expect, it } from "vitest";
import { eventSchema } from "@/lib/content/schemas";
import { addTags, advance, applyText, buildEvent, clearField, eventToDraft, nextStep, parseDate, parseType, parseUrl, parseWho, previewKeyboard, previewText, staffMenu, tagsKeyboard, withLinks, type EventDraft } from "./staff";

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
  it("свой тип текстом: совпал с кнопкой — стандартный, иначе «другое» со своим названием", () => {
    expect(parseType("хакатон")).toEqual({ type: "hackathon" });
    expect(parseType("  конференция ")).toEqual({ type: "other", typeLabel: "Конференция" });
    expect(parseType("x")).toBeNull();
    const r = applyText({ step: "type", cover: null, title: "Форум" }, "Форум молодёжи", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft).toMatchObject({ type: "other", typeLabel: "Форум молодёжи", step: "date" });
  });
  it("свои направления: через запятую, без дублей, стандартные — по ключу, шаг не меняется", () => {
    expect(addTags(["any"], "Робототехника, #экология, it, робототехника")).toEqual(["Робототехника", "Экология", "cs"]);
    expect(addTags(["cs"], "x")).toBeNull();
    expect(addTags([], "Для всех")).toEqual(["any"]);
    expect(addTags([], Array.from({ length: 20 }, (_, i) => `Тема ${i}`).join(","))).toHaveLength(12);
    const r = applyText({ step: "tags", tags: ["cs"] }, "Робототехника", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft).toMatchObject({ step: "tags", tags: ["cs", "Робототехника"] });
    // Своё направление — отдельной кнопкой с номером (текст не помещается в callback_data).
    const btns = tagsKeyboard(["cs", "Робототехника"]).inline_keyboard.flat();
    expect(btns.find((b) => b.text === "✓ Робототехника")?.callback_data).toBe("st:tagx:1");
    expect(btns.every((b) => Buffer.byteLength(b.callback_data ?? "") <= 64)).toBe(true);
  });
  it("свой тип и направления попадают в ивент и проходят схему", () => {
    const d: EventDraft = { step: "preview", cover: null, title: "Форум", type: "other", typeLabel: "Форум", startsAt: "2026-12-20T19:00:00+05:00", online: false, location: "Ташкент", organizer: "UH", description: "Длинное описание форума тут.\n\n- пункт 1\n- пункт 2", tags: ["cs", "Робототехника"], tagsDone: true, registrationMode: "external", externalUrl: "https://a.b/c" };
    const ev = buildEvent(d, "ev-forum");
    expect(eventSchema.safeParse(ev).success).toBe(true);
    expect(ev).toMatchObject({ type: "other", typeLabel: "Форум", tags: ["cs", "Робототехника"] });
    expect(previewText(d)).toContain("Форум · ");
    expect(previewText(d)).toContain("IT, Робототехника");
    // Выбор стандартного типа кнопкой после своего — своё название не остаётся.
    expect(buildEvent({ ...d, type: "webinar" }, "ev-forum")).not.toHaveProperty("typeLabel");
  });
  it("правка опубликованного: черновик сразу в предпросмотре и собирается обратно в тот же ивент", () => {
    const d: EventDraft = { step: "preview", cover: "https://x.supabase.co/storage/v1/object/public/event-covers/a.jpg", title: "Хакатон", type: "hackathon", startsAt: "2026-12-20T09:00:00.000Z", online: false, location: "Ташкент", organizer: "UH", description: "Описание хакатона подробное.", tags: ["cs"], tagsDone: true, registrationMode: "unihelper", capacity: 40, questions: ["Команда?"], questionsDone: true };
    const ev = buildEvent(d, "ev-h1");
    const back = eventToDraft(ev);
    expect(nextStep(back)).toBe("preview");
    expect(back).toMatchObject({ eventId: "ev-h1", origCover: ev.cover });
    expect(buildEvent(back, "ev-h1")).toEqual(ev);
    expect(previewKeyboard(back).inline_keyboard[0][0].text).toBe("Сохранить изменения");
    expect(previewKeyboard(d).inline_keyboard[0][0].text).toBe("Опубликовать");
  });
  it("описание: скрытые ссылки Telegram не теряются, лишние пустые строки сжимаются", () => {
    expect(withLinks("Регистрация тут и чат", [{ type: "text_link", offset: 12, length: 3, url: "https://forms.gle/x" }, { type: "bold", offset: 0, length: 11 }]))
      .toBe("Регистрация тут (https://forms.gle/x) и чат");
    expect(withLinks("https://a.b/c", [{ type: "text_link", offset: 0, length: 13, url: "https://a.b/c" }])).toBe("https://a.b/c");
    expect(withLinks("Ссылка", [{ type: "text_link", offset: 0, length: 6, url: "javascript:alert(1)" }])).toBe("Ссылка");
    const r = applyText({ step: "description" }, "Первый абзац описания.\n\n\n\nВторой абзац.", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft.description).toBe("Первый абзац описания.\n\nВторой абзац.");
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

describe("отметка присутствия по QR", () => {
  const t = "0b6f0c2e-1a2b-4c3d-8e9f-0123456789ab";
  it("ссылка и разбор кода билета", async () => {
    const { checkinLink, checkinTicket } = await import("./staff");
    const link = checkinLink("@unihelper_bot", t);
    expect(link).toBe(`https://t.me/unihelper_bot?start=ci_${t}`);
    expect(checkinTicket(new URL(link).searchParams.get("start"))).toBe(t);
    expect(checkinTicket(`ci_${t.toUpperCase()}`)).toBe(t);
  });
  it("не путает с привязкой аккаунта и мусором", async () => {
    const { checkinTicket } = await import("./staff");
    expect(checkinTicket("l123abc")).toBeNull();
    expect(checkinTicket("ci_123")).toBeNull();
    expect(checkinTicket(null)).toBeNull();
  });
});
