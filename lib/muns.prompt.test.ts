import { describe, expect, it } from "vitest";
import { asksAboutMun, emptyMun, munPromptBlock } from "./muns";

describe("uniMUNs для Юни", () => {
  it("узнаёт вопросы о Model UN на разных языках и не путает с другими словами", () => {
    for (const q of ["Какие MUNы будут в феврале?", "где ближайший МУН в Ташкенте", "how to prepare for Model UN", "как написать position paper", "Qaysi MUN bor?"]) expect(asksAboutMun(q)).toBe(true);
    for (const q of ["Какие гранты в Германии?", "Munich university requirements", "Мунира спросила про IELTS"]) expect(asksAboutMun(q)).toBe(false);
  });

  it("блок: ближайшие MUNы с ценой, дедлайном, комитетами и ссылкой; пустая база — честно", () => {
    const m = { ...emptyMun("ttmun"), name: "TT MUN", startDate: "2027-02-12", city: "Ташкент", price: "150 000 сум", regDeadline: "2027-02-01", committees: [{ id: "unsc", name: "UNSC", fullName: "", agenda: [], level: null, language: "", seats: null, chairs: [], studyGuide: null, description: "" }] };
    const b = munPromptBlock([m], "https://unihelper.net/muns", "2027-01-10");
    expect(b).toContain("TT MUN — 12 февраля 2027 г. — Ташкент — 150 000 сум — регистрация до 1 февраля — комитеты: UNSC — https://unihelper.net/muns/ttmun");
    expect(munPromptBlock([], "https://unihelper.net/muns")).toContain("сейчас нет");
  });
});
