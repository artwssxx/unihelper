import { describe, expect, it } from "vitest";
import { daysUntil, emptyMun, munBase, munDates, munIcs, munListLines, pastMuns, priceLabel, regState, tgLink, upcomingMuns, type MunItem } from "./muns";

const mun = (p: Partial<MunItem>): MunItem => ({ ...emptyMun(p.id ?? "x"), name: "Test MUN", ...p });
const TODAY = "2027-01-10";

describe("uniMUNs: даты и цена", () => {
  it("даты по-русски, по-английски и «уточняется»", () => {
    expect(munDates(mun({ startDate: "2027-02-12", endDate: "2027-02-13" }))).toBe("12–13 февраля 2027 г.");
    expect(munDates(mun({ startDate: "2027-02-12", endDate: null }), "en")).toBe("12 February 2027");
    expect(munDates(mun({ startDate: "2027-01-30", endDate: "2027-02-01" }))).toMatch(/^30 января – 1 февраля 2027/);
    expect(munDates(mun({}))).toBe("Дата уточняется");
  });

  it("цена: бесплатно, как у организатора, уточняется", () => {
    expect(priceLabel(mun({ free: true, price: "100 000 сум" }))).toBe("Бесплатно");
    expect(priceLabel(mun({ price: "150 000 сум" }))).toBe("150 000 сум");
    expect(priceLabel(mun({ price: " " }), "en")).toBe("Price TBA");
  });

  it("регистрация: открыта с днями, закрыта, MUN прошёл, неизвестно", () => {
    expect(regState(mun({ regDeadline: "2027-01-15", startDate: "2027-02-01" }), TODAY)).toEqual({ kind: "open", daysLeft: 5 });
    expect(regState(mun({ regDeadline: "2027-01-05", startDate: "2027-02-01" }), TODAY)).toEqual({ kind: "closed" });
    expect(regState(mun({ startDate: "2027-01-01", endDate: "2027-01-02" }), TODAY)).toEqual({ kind: "past" });
    expect(regState(mun({ regUrl: "https://forms.gle/x" }), TODAY)).toEqual({ kind: "open", daysLeft: null });
    expect(regState(mun({}), TODAY)).toEqual({ kind: "unknown" });
    expect(daysUntil(null, TODAY)).toBeNull();
  });
});

describe("uniMUNs: списки и ссылки", () => {
  const list = [
    mun({ id: "b", name: "B MUN", startDate: "2027-03-01" }),
    mun({ id: "a", name: "A MUN", startDate: "2027-02-01", endDate: "2027-02-02" }),
    mun({ id: "old", name: "Old MUN", startDate: "2026-12-01" }),
    mun({ id: "tba", name: "TBA MUN" }),
    mun({ id: "hidden", name: "Hidden", startDate: "2027-02-05", published: false }),
  ];

  it("ближайшие — по дате, без даты в конце, без скрытых и прошедших; прошедшие — отдельно", () => {
    expect(upcomingMuns(list, TODAY).map((m) => m.id)).toEqual(["a", "b", "tba"]);
    expect(pastMuns(list, TODAY).map((m) => m.id)).toEqual(["old"]);
  });

  it("строки для бота: название — ссылка, дата, цена; HTML экранирован", () => {
    const lines = munListLines([mun({ id: "ttmun", name: "Tech <MUN> & Co", startDate: "2027-02-12", endDate: "2027-02-13", price: "150 000 сум" })], "https://unihelper.net/muns");
    expect(lines[0]).toBe('1. <a href="https://unihelper.net/muns/ttmun">Tech &lt;MUN&gt; &amp; Co</a> — 12–13 февраля 2027 г. — 150 000 сум');
  });

  it("основа адресов: /muns на сайте или свой поддомен", () => {
    expect(munBase("https://unihelper.net/", "")).toBe("https://unihelper.net/muns");
    expect(munBase("https://unihelper.net", "https://mun.unihelper.net/")).toBe("https://mun.unihelper.net");
  });

  it("Telegram-ссылка из @ника и t.me-ссылки", () => {
    expect(tgLink("@tashkent_mun")).toBe("https://t.me/tashkent_mun");
    expect(tgLink("https://t.me/tashkent_mun/12")).toBe("https://t.me/tashkent_mun");
    expect(tgLink("не ник")).toBeNull();
  });

  it("календарь: MUN на все дни и дедлайн; без дат — пусто", () => {
    const ics = munIcs(mun({ id: "ttmun", name: "TT, MUN", startDate: "2027-02-12", endDate: "2027-02-13", regDeadline: "2027-01-20", city: "Ташкент" }), "https://unihelper.net/muns", new Date("2027-01-01T00:00:00Z"));
    expect(ics).toContain("DTSTART;VALUE=DATE:20270212");
    expect(ics).toContain("DTEND;VALUE=DATE:20270214");
    expect(ics).toContain("SUMMARY:TT\\, MUN");
    expect(ics).toContain("UID:mun-ttmun-deadline@unihelper.net");
    expect(munIcs(mun({}), "https://x")).toBe("");
  });
});

import { filterMuns, munPrice, munsByMonth, EMPTY_FILTER } from "./muns";

describe("uniMUNs: цена и фильтры", () => {
  it("цена из текста организатора", () => {
    expect(munPrice({ free: false, price: "150 000 сум" })).toEqual({ kind: "paid", uzs: 150000 });
    expect(munPrice({ free: false, price: "150k so'm" })).toEqual({ kind: "paid", uzs: 150000 });
    expect(munPrice({ free: false, price: "150.000 UZS" })).toEqual({ kind: "paid", uzs: 150000 });
    expect(munPrice({ free: false, price: "$10" })).toEqual({ kind: "paid", uzs: 125000 });
    expect(munPrice({ free: false, price: "Бесплатно" })).toEqual({ kind: "free", uzs: 0 });
    expect(munPrice({ free: true, price: "" })).toEqual({ kind: "free", uzs: 0 });
    expect(munPrice({ free: false, price: "" })).toEqual({ kind: "unknown", uzs: null });
    expect(munPrice({ free: false, price: "платно, уточняется" })).toEqual({ kind: "paid", uzs: null });
  });

  const base = { ...emptyMun("a"), name: "A" };
  const list = [
    { ...base, id: "free", name: "Free MUN", free: true, startDate: "2027-01-20", regUrl: "https://x.uz" },
    { ...base, id: "cheap", name: "Cheap MUN", price: "80 000 сум", startDate: "2027-01-25", regDeadline: "2027-01-05", city: "Фергана" },
    { ...base, id: "pricey", name: "Pricey MUN", price: "250 000 сум", startDate: "2027-02-07", committees: [{ id: "unsc", name: "UNSC", fullName: "Security Council", agenda: ["Cyber"], level: null, language: "", seats: null, chairs: [], studyGuide: null, description: "" }] },
    { ...base, id: "tba", name: "Planned MUN" },
  ];
  const ids = (f: Partial<typeof EMPTY_FILTER>) => filterMuns(list, { ...EMPTY_FILTER, ...f }, "2027-01-10").map((m) => m.id);

  it("открытая регистрация, бесплатные/платные, цена до, город, поиск по комитетам", () => {
    expect(ids({ open: true })).toEqual(["free"]);
    expect(ids({ cost: "free" })).toEqual(["free"]);
    expect(ids({ cost: "paid" })).toEqual(["cheap", "pricey"]);
    expect(ids({ maxPrice: 100000 })).toEqual(["free", "cheap"]);
    expect(ids({ city: "Фергана" })).toEqual(["cheap"]);
    expect(ids({ q: "security" })).toEqual(["pricey"]);
  });

  it("группы по месяцам, без даты — в конце", () => {
    expect(munsByMonth(list).map((g) => [g.label, g.items.length])).toEqual([["январь 2027 г.", 2], ["февраль 2027 г.", 1], ["Дата уточняется", 1]]);
  });
});
