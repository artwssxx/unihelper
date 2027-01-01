import { describe, expect, it } from "vitest";
import { eventSchema } from "@/lib/content/schemas";
import { addTags, advance, applyText, back, buildEvent, editField, eventToDraft, flow, migrateDraft, nextStep, parseType, parseUrl, parseWho, previewKeyboard, previewText, promptFor, staffMenu, tagsKeyboard, withLinks, type EventDraft } from "./staff";

const NOW = new Date("2026-11-30T12:00:00+05:00");

describe("ссылка на регистрацию", () => {
  it("https, http, t.me и @бот без схемы, сайт без https", () => {
    expect(parseUrl("https://forms.gle/abc")).toBe("https://forms.gle/abc");
    expect(parseUrl("t.me/unihelper_events")).toBe("https://t.me/unihelper_events");
    expect(parseUrl("@ihlhackregbot")).toBe("https://t.me/ihlhackregbot");
    expect(parseUrl("forms.gle/abc")).toBe("https://forms.gle/abc");
    expect(parseUrl("нет")).toBeNull();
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
    const steps: [string, string][] = [
      ["20.12.2026", "time"], ["10:00", "place"], ["Ташкент, IT Park", "organizer"], ["IT Park", "description"], ["48 часов, команды по 3–4 человека, менторы и призы.", "desc_uz"],
      ["пропустить", "desc_en"], ["48 hours, teams of 3–4, mentors and prizes.", "tags"],
    ];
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
    expect(ev).toMatchObject({ online: false, format: "offline", capacity: 60, questions: ["Есть ли команда?", "Какой язык знаешь?"], cover: expect.stringContaining("event-covers"), descriptionEn: expect.stringContaining("48 hours") });
    expect(ev.startsAt).toBe("2026-12-20T05:00:00.000Z");
    expect(ev).not.toHaveProperty("descriptionUz");
    expect(ev).not.toHaveProperty("noTime");
    expect(previewText(d)).toContain("Хакатон по ИИ");
  });
  it("онлайн, внешняя ссылка, без обложки — тоже валидно", () => {
    const d: EventDraft = { step: "preview", cover: null, title: "Вебинар про GKS", type: "webinar", date: "2026-12-20", time: "19:00", format: "online", location: "Онлайн", organizer: "UniHelper", description: "Разбор эссе GKS и вопросы.", descriptionUz: "", descriptionEn: "", tags: ["any"], tagsDone: true, registrationMode: "external", externalUrl: "https://forms.gle/x" };
    expect(nextStep(d)).toBe("preview");
    const ev = buildEvent(d, "ev-test2");
    expect(eventSchema.safeParse(ev).success).toBe(true);
    expect(ev.cover).toBeUndefined();
    expect(ev.capacity).toBe(0);
  });
  it("правка поля: показывает текущий ответ, после ответа или «Оставить» — снова предпросмотр", () => {
    const d: EventDraft = { step: "preview", cover: null, title: "Вебинар", type: "webinar", date: "2026-12-20", time: "19:00", format: "online", location: "Онлайн", organizer: "UH", description: "Длинное описание вебинара тут.", descriptionUz: "", descriptionEn: "", tags: ["any"], tagsDone: true, registrationMode: "external", externalUrl: "https://a.b/c" };
    const e = editField(d, "date");
    expect(e).toMatchObject({ step: "date", editing: true });
    // Год показывается, если дата не в текущем году — тест не должен зависеть от того, какой сейчас год.
    expect(promptFor(e).text).toMatch(/Сейчас: <b>20 декабря( 2026)?, 19:00<\/b>/);
    expect(promptFor(e).keyboard.inline_keyboard.flat().map((b) => b.callback_data)).toEqual(["st:nodate", "st:keep", "st:back", "st:cancel"]);
    const r = applyText(e, "21.12.2026 19:00", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft.step).toBe("preview");
    // Дата без времени — время спросим отдельно, потом предпросмотр.
    const r2 = applyText(e, "22.12.2026", NOW);
    if ("error" in r2) throw new Error();
    expect(r2.draft.step).toBe("time");
    expect(back(e)).toMatchObject({ step: "preview", editing: false, date: "2026-12-20" });
    expect(editField(d, "reg").step).toBe("reg");
  });
  it("«Назад» — к предыдущему шагу с сохранённым ответом; ответ ведёт к первому незаполненному", () => {
    const d: EventDraft = { step: "url", cover: null, title: "Хакатон", type: "hackathon", date: "2026-12-20", time: null, format: "offline", location: "Ташкент", organizer: "UH", description: "Описание хакатона подробное.", descriptionUz: "", descriptionEn: "", tags: ["cs"], tagsDone: true, registrationMode: "external" };
    const b1 = back(d);
    expect(b1.step).toBe("reg");
    expect(promptFor(b1).text).toContain("Сейчас: <b>ссылка организатора</b>");
    expect(back(b1).step).toBe("tags");
    expect(back({ ...d, step: "cover" }).step).toBe("cover");
    expect(promptFor({ ...d, step: "cover" }).keyboard.inline_keyboard.flat().some((b) => b.callback_data === "st:back")).toBe(false);
    // Без даты шага «время» нет — «Назад» с места ведёт к дате.
    expect(flow({ ...d, date: "" })).not.toContain("time");
    expect(back({ ...d, date: "", step: "place" }).step).toBe("date");
    const r = applyText(b1.step === "reg" ? { ...b1, step: "title" } : b1, "Новый хакатон", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft.step).toBe("url");
    expect(applyText(d, "нет", NOW)).toMatchObject({ error: expect.stringContaining("Назад") });
  });
  it("дата уточняется, без времени, несколько дней, смешанный формат и переводы описания — в ивенте", () => {
    const base: EventDraft = { step: "preview", cover: null, title: "Школа", type: "summer_school", format: "hybrid", location: "Ташкент, IT Park", organizer: "UH", description: "Описание школы подробное.", descriptionUz: "Maktab haqida batafsil.", descriptionEn: "", tags: ["any"], tagsDone: true, registrationMode: "external", externalUrl: "https://a.b/c" };
    const tba = buildEvent({ ...base, date: "" }, "ev-a");
    expect(tba.startsAt).toBe("");
    expect(eventSchema.safeParse(tba).success).toBe(true);
    const multi = buildEvent({ ...base, date: "2026-12-15", endDate: "2026-12-17", time: null }, "ev-b");
    expect(multi).toMatchObject({ noTime: true, endDate: "2026-12-17", format: "hybrid", online: true, location: "Ташкент, IT Park", descriptionUz: "Maktab haqida batafsil." });
    expect(eventSchema.safeParse(multi).success).toBe(true);
    expect(previewText({ ...base, date: "2026-12-15", endDate: "2026-12-17", time: null })).toContain("15–17 декабря");
    expect(previewText({ ...base, date: "" })).toContain("Дата уточняется");
    expect(eventToDraft(multi)).toMatchObject({ date: "2026-12-15", endDate: "2026-12-17", time: null, format: "hybrid" });
    expect(buildEvent(eventToDraft(multi), "ev-b")).toEqual(multi);
    // «Офлайн и онлайн»: следующим сообщением — место очной части.
    const r = applyText({ ...base, step: "place", format: "online", awaitHybrid: true }, "Самарканд", NOW);
    if ("error" in r) throw new Error();
    expect(r.draft).toMatchObject({ format: "hybrid", location: "Самарканд", awaitHybrid: false });
    const r2 = applyText({ ...base, step: "place" }, "Самарканд", NOW);
    if ("error" in r2) throw new Error();
    expect(r2.draft.format).toBe("offline");
  });
  it("старый черновик (начало одной строкой, онлайн флагом) переводится в новый вид", () => {
    const m = migrateDraft({ step: "place", startsAt: "2026-12-20T19:00:00+05:00", online: true, title: "X" });
    expect(m).toMatchObject({ date: "2026-12-20", time: "19:00", format: "online" });
    expect(m).not.toHaveProperty("startsAt");
    expect(m).not.toHaveProperty("online");
    // «Назад» со времени на дату: при загрузке черновик остаётся на дате.
    expect(migrateDraft({ step: "date", date: "2026-12-12" }).step).toBe("date");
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
    const d: EventDraft = { step: "preview", cover: null, title: "Форум", type: "other", typeLabel: "Форум", date: "2026-12-20", time: "19:00", format: "offline", location: "Ташкент", descriptionUz: "", descriptionEn: "", organizer: "UH", description: "Длинное описание форума тут.\n\n- пункт 1\n- пункт 2", tags: ["cs", "Робототехника"], tagsDone: true, registrationMode: "external", externalUrl: "https://a.b/c" };
    const ev = buildEvent(d, "ev-forum");
    expect(eventSchema.safeParse(ev).success).toBe(true);
    expect(ev).toMatchObject({ type: "other", typeLabel: "Форум", tags: ["cs", "Робототехника"] });
    expect(previewText(d)).toContain("Форум · ");
    expect(previewText(d)).toContain("IT, Робототехника");
    // Выбор стандартного типа кнопкой после своего — своё название не остаётся.
    expect(buildEvent({ ...d, type: "webinar" }, "ev-forum")).not.toHaveProperty("typeLabel");
  });
  it("правка опубликованного: черновик сразу в предпросмотре и собирается обратно в тот же ивент", () => {
    const d: EventDraft = { step: "preview", cover: "https://x.supabase.co/storage/v1/object/public/event-covers/a.jpg", title: "Хакатон", type: "hackathon", date: "2026-12-20", time: "14:00", format: "offline", location: "Ташкент", descriptionUz: "", descriptionEn: "", organizer: "UH", description: "Описание хакатона подробное.", tags: ["cs"], tagsDone: true, registrationMode: "unihelper", capacity: 40, questions: ["Команда?"], questionsDone: true };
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
