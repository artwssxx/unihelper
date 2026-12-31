import { describe, expect, it } from "vitest";
import { emptyMun, type MunItem } from "@/lib/muns";
import { COMMANDS, GROUP_COMMANDS, HELP_TEXT } from "./bot";
import { GROUP_HELP } from "./groups";
import {
  applyButton, canRemind, daysRu, dueReminder, munBotLink, munCallback, munCardMessage, munIdFromStart, munPlace, munReminderKeyboard, munReminderMessage,
  munRemindHour, munsListMessage, munStartArg, MUN_LIST_MAX, parseMunCallback, planReminder, regLine, remindOnText, remindStage, seenOnSubscribe, withSent,
  type MunAction,
} from "./muns";

const SITE = "https://unihelper.net";
const BASE = "https://unihelper.net/muns";
const TODAY = "2027-01-10";
const mun = (p: Partial<MunItem>): MunItem => ({ ...emptyMun(p.id ?? "ttmun-2027"), name: "Tashkent MUN", ...p });
const LONG_ID = "a".repeat(60);
const buttons = (kb: { inline_keyboard: { text: string; url?: string; callback_data?: string; web_app?: { url: string } }[][] }) => kb.inline_keyboard.flat();
const bytesOk = (kb: Parameters<typeof buttons>[0]) => buttons(kb).every((b) => !b.callback_data || Buffer.byteLength(b.callback_data) <= 64);

describe("uniMUNs в боте: ссылки и кнопки", () => {
  it("ссылка в бота: mun_<id> влезает в лимит /start (64), иначе — общий список", () => {
    expect(munBotLink("@unihelperapp_bot", "ttmun-2027")).toBe("https://t.me/unihelperapp_bot?start=mun_ttmun-2027");
    expect(munStartArg(LONG_ID)).toHaveLength(64);
    expect(munStartArg(LONG_ID)).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(munBotLink("bot", "a".repeat(61))).toBe("https://t.me/bot?start=muns");
    expect(munBotLink("bot", "Bad ID")).toBe("https://t.me/bot?start=muns");
    expect(munIdFromStart("mun_ttmun-2027")).toBe("ttmun-2027");
    expect(munIdFromStart(munStartArg(LONG_ID))).toBe(LONG_ID);
    expect(munIdFromStart("ev_ttmun")).toBeNull();
    expect(munIdFromStart("mun_")).toBeNull();
  });

  it("callback_data: туда и обратно, не длиннее 64 байт даже при id в 60 знаков", () => {
    const acts: MunAction[] = [
      { op: "list" },
      { op: "card", id: LONG_ID },
      ...(["deadline", "start"] as const).flatMap((kind) => [true, false].map((on) => ({ op: "remind" as const, id: LONG_ID, kind, on, from: "card" as const }))),
      { op: "remind", id: LONG_ID, kind: "deadline", on: false, from: "note" },
      { op: "remind", id: LONG_ID, kind: "start", on: false, from: "note" },
    ];
    const datas = acts.map((a) => munCallback(a));
    for (const [i, d] of datas.entries()) {
      expect(d).not.toBeNull();
      expect(Buffer.byteLength(d!)).toBeLessThanOrEqual(64);
      expect(parseMunCallback(d)).toEqual(acts[i]);
    }
    expect(new Set(datas).size).toBe(datas.length);
    // Включить «из напоминания» нельзя — такой кнопки нет.
    expect(munCallback({ op: "remind", id: "x1", kind: "start", on: true, from: "note" })).toBeNull();
    expect(munCallback({ op: "card", id: "a".repeat(61) })).toBeNull();
    expect(parseMunCallback("mn:qabc")).toBeNull();
    expect(parseMunCallback("ev:l:0:a")).toBeNull();
    expect(parseMunCallback("mn:c")).toBeNull();
  });
});

describe("uniMUNs в боте: подписи", () => {
  it("дни по-русски, место, строка регистрации", () => {
    expect([1, 2, 5, 11, 21, 22, 25].map(daysRu)).toEqual(["1 день", "2 дня", "5 дней", "11 дней", "21 день", "22 дня", "25 дней"]);
    expect(munPlace(mun({ city: "Ташкент", venue: "Лицей №1" }))).toBe("Ташкент, Лицей №1");
    expect(munPlace(mun({ city: "Ташкент", format: "online" }))).toBe("Онлайн");
    expect(munPlace(mun({ city: "Самарканд", format: "hybrid" }))).toBe("Самарканд + онлайн");
    expect(munPlace(mun({}))).toBe("");
    const s = { startDate: "2027-02-12", endDate: "2027-02-13" };
    expect(regLine(mun({ ...s, regDeadline: "2027-01-22" }), TODAY)).toMatch(/^Регистрация: до 22 января 2027.* — осталось 12 дней$/);
    expect(regLine(mun({ ...s, regDeadline: "2027-01-11" }), TODAY)).toMatch(/остался 1 день$/);
    expect(regLine(mun({ ...s, regDeadline: TODAY }), TODAY)).toMatch(/сегодня последний день$/);
    expect(regLine(mun({ ...s, regDeadline: "2027-01-05" }), TODAY)).toMatch(/^Регистрация закрыта: дедлайн 5 января 2027.* прошёл$/);
    expect(regLine(mun({ startDate: "2027-01-01" }), TODAY)).toBe("MUN уже прошёл");
    expect(regLine(mun({ ...s, regUrl: "https://forms.gle/x" }), TODAY)).toBe("Регистрация открыта, дедлайн уточняется");
    expect(regLine(mun(s), TODAY)).toBe("Регистрация: дедлайн уточняется");
  });

  it("«Подать заявку»: через UniHelper (мини-приложение или сайт), у организатора, после дедлайна — нет", () => {
    const viaUh = applyButton(mun({ eventId: "ttmun-apply", regUrl: "https://forms.gle/x" }), SITE, TODAY);
    expect(viaUh?.web_app?.url).toBe(`${SITE}/tg?to=${encodeURIComponent("/events?ev=ttmun-apply&join=1")}`);
    expect(applyButton(mun({ eventId: "ttmun-apply" }), SITE, TODAY, "url")?.url).toBe(`${SITE}/events?ev=ttmun-apply&join=1`);
    expect(applyButton(mun({ regUrl: "https://forms.gle/x" }), SITE, TODAY)?.url).toBe("https://forms.gle/x");
    expect(applyButton(mun({ regUrl: "https://forms.gle/x", regDeadline: "2027-01-01", startDate: "2027-02-01" }), SITE, TODAY)).toBeNull();
    expect(applyButton(mun({}), SITE, TODAY)).toBeNull();
  });
});

describe("uniMUNs в боте: /muns", () => {
  const list = [
    mun({ id: "b-mun", name: "B MUN", startDate: "2027-03-01", price: "$20" }),
    mun({ id: "a-mun", name: "A <MUN> & Co", startDate: "2027-02-12", endDate: "2027-02-13", free: true }),
    mun({ id: "old", name: "Old", startDate: "2026-12-01" }),
    mun({ id: "hidden", name: "Hidden", startDate: "2027-02-05", published: false }),
  ];

  it("личка: «Название — дата — цена», название — ссылка, кнопки с номерами и сайт", () => {
    const m = munsListMessage(list, BASE, { today: TODAY, chat: "private" });
    expect(m.text).toContain("<b>Ближайшие MUNы — uniMUNs</b>");
    expect(m.text).toContain(`1. <a href="${BASE}/a-mun">A &lt;MUN&gt; &amp; Co</a> — 12–13 февраля 2027 г. — Бесплатно`);
    expect(m.text).toContain(`2. <a href="${BASE}/b-mun">B MUN</a> — 1 марта 2027 г. — $20`);
    expect(m.text).not.toContain("Old");
    expect(m.text).not.toContain("Hidden");
    expect(m.text).toContain(`<a href="${BASE}">uniMUNs</a>`);
    expect(m.count).toBe(2);
    expect(m.keyboard.inline_keyboard[0].map((b) => [b.text, b.callback_data])).toEqual([["1", "mn:ca-mun"], ["2", "mn:cb-mun"]]);
    expect(buttons(m.keyboard).at(-1)).toEqual({ text: "Все MUNы на сайте", url: BASE });
  });

  it("группа: только url-кнопки (сайт и бот), без callback и web_app", () => {
    const m = munsListMessage(list, BASE, { today: TODAY, chat: "group", bot: "@unihelperapp_bot" });
    expect(buttons(m.keyboard).every((b) => b.url && !b.callback_data && !b.web_app)).toBe(true);
    expect(buttons(m.keyboard).map((b) => b.url)).toEqual([BASE, "https://t.me/unihelperapp_bot?start=muns"]);
    expect(m.text).not.toContain("Нажми номер");
  });

  it("не больше 15 строк и кнопок; пусто — «загляни позже»", () => {
    const many = Array.from({ length: 20 }, (_, i) => mun({ id: `m-${i}`, name: `MUN ${i}`, startDate: `2027-02-${String(i + 1).padStart(2, "0")}` }));
    const m = munsListMessage(many, BASE, { today: TODAY });
    expect(m.text.split("\n").filter((l) => /^\d+\. /.test(l))).toHaveLength(MUN_LIST_MAX);
    expect(m.text).toContain("…и ещё 5 — на сайте.");
    expect(buttons(m.keyboard).filter((b) => b.callback_data)).toHaveLength(MUN_LIST_MAX);
    expect(m.keyboard.inline_keyboard.slice(0, 3).every((r) => r.length === 5)).toBe(true);
    expect(bytesOk(m.keyboard)).toBe(true);
    const empty = munsListMessage([list[2]], BASE, { today: TODAY });
    expect(empty.text).toContain("Пока MUNов нет — загляни позже");
    expect(empty.count).toBe(0);
    expect(buttons(empty.keyboard)).toEqual([{ text: "Открыть uniMUNs", url: BASE }]);
  });

  it("команда есть в меню лички и групп и в справке", () => {
    expect(COMMANDS.some((c) => c.command === "muns")).toBe(true);
    expect(GROUP_COMMANDS.some((c) => c.command === "muns")).toBe(true);
    expect(HELP_TEXT).toContain("/muns");
    expect(GROUP_HELP).toContain("/muns");
  });
});

describe("uniMUNs в боте: карточка", () => {
  const m = mun({
    shortName: "TMUN", edition: "2027", startDate: "2027-02-12", endDate: "2027-02-13", city: "Ташкент", venue: "Лицей №1", price: "150 000 сум",
    regDeadline: "2027-01-22", eventId: "tmun-apply", website: "https://tmun.uz", organizer: "Youth Club", language: "English",
    committees: ["UNSC", "UNHRC", "DISEC"].map((name) => ({ id: name.toLowerCase(), name, fullName: "", agenda: [], level: null, language: "", seats: null, chairs: [], studyGuide: null, description: "" })),
  });

  it("всё о MUN и кнопки: заявка, сайт организатора, страница, напоминания, назад", () => {
    const c = munCardMessage(m, { site: SITE, base: BASE, subs: { deadline: false, start: true }, today: TODAY });
    expect(c.text).toContain("<b>Tashkent MUN</b>\nTMUN · 2027");
    expect(c.text).toContain("Даты: 12–13 февраля 2027 г.");
    expect(c.text).toContain("Место: Ташкент, Лицей №1");
    expect(c.text).toContain("Цена: 150 000 сум");
    expect(c.text).toMatch(/Регистрация: до 22 января 2027.* — осталось 12 дней/);
    expect(c.text).toContain("Комитеты (3): UNSC, UNHRC, DISEC");
    expect(c.text).toContain("Напоминания: о дедлайне — выключено, о начале — включено");
    expect(c.text).toContain(`<a href="${BASE}/ttmun-2027">страница MUN на uniMUNs</a>`);
    const b = buttons(c.keyboard);
    expect(b.map((x) => x.text)).toEqual(["Подать заявку", "Сайт организатора", "Страница MUN", "Напомнить о дедлайне регистрации", "Не напоминать о начале", "Назад к списку"]);
    expect(b.find((x) => x.text === "Напомнить о дедлайне регистрации")?.callback_data).toBe("mn:dttmun-2027");
    expect(b.find((x) => x.text === "Не напоминать о начале")?.callback_data).toBe("mn:tttmun-2027");
    expect(bytesOk(c.keyboard)).toBe(true);
    expect(buttons(munCardMessage(m, { site: SITE, base: BASE, subs: { deadline: false, start: false }, today: TODAY, fromList: false }).keyboard).at(-1)?.text).toBe("Все MUNы");
  });

  it("прошедший MUN: без заявки и напоминаний; включённое можно выключить", () => {
    const past = mun({ startDate: "2027-01-01", regDeadline: "2026-12-20", regUrl: "https://forms.gle/x" });
    const c = munCardMessage(past, { site: SITE, base: BASE, subs: { deadline: false, start: false }, today: TODAY });
    expect(c.text).toContain("MUN уже прошёл");
    expect(c.text).not.toContain("Напоминания:");
    expect(buttons(c.keyboard).map((x) => x.text)).toEqual(["Страница MUN", "Назад к списку"]);
    const soon = mun({ startDate: "2027-01-11" });
    expect(buttons(munCardMessage(soon, { site: SITE, base: BASE, subs: { deadline: false, start: true }, today: TODAY }).keyboard).map((x) => x.text)).toContain("Не напоминать о начале");
  });
});

describe("uniMUNs в боте: когда напоминать", () => {
  const D = "2027-01-20";

  it("этапы: дедлайн — за 3 (2–3) дня, за день, в день; начало — за 3 дня и за день", () => {
    expect([5, 4, 3, 2, 1, 0, -1].map((n) => remindStage("deadline", n))).toEqual([null, null, "d3", "d3", "d1", "d0", null]);
    expect([4, 3, 2, 1, 0].map((n) => remindStage("start", n))).toEqual([null, "s3", "s3", "s1", null]);
  });

  it("обычный ход: за 3 дня, за день; в день дедлайна — нет, если за день уже приходило", () => {
    expect(dueReminder("deadline", D, [], "2027-01-15")).toBeNull();
    const a = dueReminder("deadline", D, [], "2027-01-17");
    expect(a).toEqual({ key: `d3:${D}`, left: 3 });
    let sent = withSent([], a!.key, D);
    expect(dueReminder("deadline", D, sent, "2027-01-17")).toBeNull();
    expect(dueReminder("deadline", D, sent, "2027-01-18")).toBeNull();
    const b = dueReminder("deadline", D, sent, "2027-01-19");
    expect(b).toEqual({ key: `d1:${D}`, left: 1 });
    sent = withSent(sent, b!.key, D);
    expect(dueReminder("deadline", D, sent, D)).toBeNull();
    expect(dueReminder("deadline", D, sent, "2027-01-21")).toBeNull();
  });

  it("подписался позже: этап подписки пропущен, следующий приходит; за день не приходило — в день дедлайна", () => {
    // Подписка за 2 дня: «за 3 дня» уже не шлём (карточку только что видел), за день — да.
    const s2 = seenOnSubscribe("deadline", D, "2027-01-18");
    expect(s2).toEqual([`~d3:${D}`]);
    expect(dueReminder("deadline", D, s2, "2027-01-18")).toBeNull();
    expect(dueReminder("deadline", D, s2, "2027-01-19")?.key).toBe(`d1:${D}`);
    // Подписка за день: в день дедлайна придёт напоминание.
    const s1 = seenOnSubscribe("deadline", D, "2027-01-19");
    expect(dueReminder("deadline", D, s1, "2027-01-19")).toBeNull();
    expect(dueReminder("deadline", D, s1, D)).toEqual({ key: `d0:${D}`, left: 0 });
    // Подписка заранее — ничего не отмечаем.
    expect(seenOnSubscribe("deadline", D, "2027-01-01")).toEqual([]);
    expect(seenOnSubscribe("start", null, "2027-01-01")).toEqual([]);
  });

  it("дата сменилась — напоминания по новой дате; старые ключи убираются", () => {
    const sent = [`d3:${D}`, `d1:${D}`];
    const moved = "2027-01-27";
    expect(dueReminder("deadline", moved, sent, "2027-01-24")).toEqual({ key: `d3:${moved}`, left: 3 });
    expect(withSent(sent, `d3:${moved}`, moved)).toEqual([`d3:${moved}`]);
  });

  it("план тика: слать, ждать, удалить прошедший; MUN не найден или скрыт — ждём", () => {
    const m = mun({ regDeadline: D, startDate: "2027-02-01" });
    expect(planReminder("deadline", [], m, "2027-01-19")).toEqual({ do: "send", key: `d1:${D}`, date: D, left: 1 });
    expect(planReminder("deadline", [], m, "2027-01-10")).toBeNull();
    expect(planReminder("start", [], m, "2027-01-29")).toEqual({ do: "send", key: "s3:2027-02-01", date: "2027-02-01", left: 3 });
    expect(planReminder("start", [], m, "2027-02-01")).toBeNull();
    expect(planReminder("deadline", [], m, "2027-02-02")).toEqual({ do: "drop" });
    expect(planReminder("deadline", [], undefined, "2027-01-19")).toBeNull();
    expect(planReminder("deadline", [], { ...m, published: false }, "2027-01-19")).toBeNull();
    expect(planReminder("deadline", [], mun({}), "2027-01-19")).toBeNull();
  });

  it("можно ли включить и что ответить", () => {
    const m = mun({ regDeadline: D, startDate: "2027-02-01" });
    expect(canRemind("deadline", m, "2027-01-19")).toBe(true);
    expect(canRemind("deadline", m, D)).toBe(false);
    expect(canRemind("start", m, "2027-01-30")).toBe(true);
    expect(canRemind("start", m, "2027-01-31")).toBe(false);
    expect(canRemind("deadline", mun({}), TODAY)).toBe(true);
    expect(canRemind("start", mun({ startDate: "2027-01-01" }), TODAY)).toBe(false);
    expect(remindOnText("deadline", m, "2027-01-10")).toBe("Включено. Напомню за 3 дня и за день до дедлайна регистрации.");
    expect(remindOnText("deadline", m, "2027-01-18")).toBe("Включено. Напомню за день до дедлайна регистрации.");
    expect(remindOnText("deadline", m, "2027-01-19")).toBe("Включено. Напомню в день дедлайна регистрации.");
    expect(remindOnText("start", mun({}), TODAY)).toMatch(/когда появятся даты/);
    for (const t of [remindOnText("deadline", mun({}), TODAY), remindOnText("start", m, TODAY)]) expect(t.length).toBeLessThanOrEqual(200);
  });

  it("шлём днём по Ташкенту (8:00–22:00)", () => {
    expect(munRemindHour(new Date("2027-01-10T03:00:00Z"))).toBe(true); // 8:00
    expect(munRemindHour(new Date("2027-01-10T16:59:00Z"))).toBe(true); // 21:59
    expect(munRemindHour(new Date("2027-01-10T17:00:00Z"))).toBe(false); // 22:00
    expect(munRemindHour(new Date("2027-01-10T21:00:00Z"))).toBe(false); // 2:00
  });
});

describe("uniMUNs в боте: текст напоминания", () => {
  const m = mun({ startDate: "2027-02-12", endDate: "2027-02-13", regDeadline: "2027-01-20", city: "Ташкент", price: "150 000 сум", regUrl: "https://forms.gle/x" });

  it("дедлайн: сколько осталось, название-ссылка, даты, цена; заявка, страница и «Отключить»", () => {
    const r = munReminderMessage(m, "deadline", 3, { site: SITE, base: BASE, today: "2027-01-17" });
    expect(r.text).toContain("<b>Через 3 дня — дедлайн регистрации</b>");
    expect(r.text).toContain(`<a href="${BASE}/ttmun-2027">Tashkent MUN</a>`);
    expect(r.text).toContain("Регистрация до 20 января 2027");
    expect(r.text).toContain("Даты MUN: 12–13 февраля 2027");
    expect(r.text).toContain("Цена: 150 000 сум");
    expect(buttons(r.keyboard).map((b) => b.text)).toEqual(["Подать заявку", "Страница MUN", "Отключить напоминание"]);
    expect(buttons(r.keyboard).at(-1)?.callback_data).toBe("mn:xttmun-2027");
    expect(munReminderMessage(m, "deadline", 1, { site: SITE, base: BASE }).text).toContain("Завтра — дедлайн регистрации");
    expect(munReminderMessage(m, "deadline", 0, { site: SITE, base: BASE }).text).toContain("Сегодня — последний день регистрации");
  });

  it("начало: без заявки; после «Отключить» — кнопка карточки", () => {
    const r = munReminderMessage(m, "start", 1, { site: SITE, base: BASE, today: "2027-02-11" });
    expect(r.text).toContain("<b>Завтра начинается MUN</b>");
    expect(r.text).toContain("Место: Ташкент");
    expect(buttons(r.keyboard).map((b) => b.text)).toEqual(["Страница MUN", "Отключить напоминание"]);
    expect(buttons(r.keyboard).at(-1)?.callback_data).toBe("mn:yttmun-2027");
    expect(munReminderMessage(m, "start", 2, { site: SITE, base: BASE }).text).toContain("Через 2 дня начинается MUN");
    const off = munReminderKeyboard(m, "start", { site: SITE, base: BASE, active: false });
    expect(buttons(off).at(-1)).toEqual({ text: "Карточка MUN", callback_data: "mn:cttmun-2027" });
  });
});
