import { describe, expect, it } from "vitest";
import { accountPrompt, appendReason, betaLink, betaSummary, checkName, checkReason, isBetaStart, parseBetaCallback, reasonDraft, resumeText, staffCard, type BetaApp } from "./beta";

const app = (o: Partial<BetaApp> = {}): BetaApp => ({
  id: "0b6a3c1e-2f4d-4a5b-9c8d-7e6f5a4b3c2d", telegram_id: 42, username: "aziz", full_name: "Азиз Каримов", ready: true,
  reason: "Хочу помочь сделать приложение лучше. Каждый день готовлюсь к IELTS.", step: "done", status: "submitted", user_id: "u1", submitted_at: "2026-12-30", ...o,
});

describe("ссылка и старт", () => {
  it("ссылка t.me с start=beta", () => {
    expect(betaLink("@unihelperapp_bot")).toBe("https://t.me/unihelperapp_bot?start=beta");
    expect(isBetaStart("beta")).toBe(true);
    expect(isBetaStart("ev_1")).toBe(false);
  });
});

describe("проверка ответов", () => {
  it("ФИО: имя и фамилия, без цифр и ссылок", () => {
    expect(checkName("  Азиз   Каримов ")).toEqual({ ok: true, value: "Азиз Каримов" });
    expect(checkName("Aziz Karimov").ok).toBe(true);
    expect(checkName("Азиз").ok).toBe(false);
    expect(checkName("Азиз 2008").ok).toBe(false);
    expect(checkName("@aziz Karimov").ok).toBe(false);
  });
  it("мотивация: 2–3 предложения", () => {
    expect(checkReason("Хочу помочь сделать приложение лучше. Каждый день готовлюсь к IELTS.").ok).toBe(true);
    expect(checkReason("хочу").ok).toBe(false);
    expect(checkReason("Хочу участвовать потому что интересно и полезно").ok).toBe(false);
    expect(checkReason("а".repeat(1001)).ok).toBe(false);
  });
});

describe("кнопки", () => {
  it("разбор callback", () => {
    expect(parseBetaCallback("bt:ready:y")).toEqual({ kind: "ready", yes: true });
    expect(parseBetaCallback("bt:ready:n")).toEqual({ kind: "ready", yes: false });
    expect(parseBetaCallback("bt:check")).toEqual({ kind: "check" });
    expect(parseBetaCallback("bt:rs:ok")).toEqual({ kind: "reason", done: true });
    expect(parseBetaCallback("bt:rs:redo")).toEqual({ kind: "reason", done: false });
    expect(parseBetaCallback("bt:rs:x")).toBeNull();
    expect(parseBetaCallback(`bt:ok:${app().id}`)).toEqual({ kind: "decide", id: app().id, accept: true });
    expect(parseBetaCallback("bt:no:not-a-uuid")).toBeNull();
    expect(parseBetaCallback("ap:ok:1")).toBeNull();
  });
  it("кнопка аккаунта открывает мини-приложение, вторая — проверка", () => {
    const p = accountPrompt("https://unihelper-eight.vercel.app/tg?to=%2Fdashboard");
    expect(p.reply_markup.inline_keyboard[0][0].web_app?.url).toContain("/tg?to=");
    expect(p.reply_markup.inline_keyboard[1][0].callback_data).toBe("bt:check");
  });
});

describe("команде", () => {
  it("карточка с данными и кнопками, без кнопок после решения; HTML экранируется", () => {
    const c = staffCard(app({ full_name: "Азиз <b>Каримов</b>" }));
    expect(c.text).toContain("Азиз &lt;b&gt;Каримов&lt;/b&gt;");
    expect(c.text).toContain("@aziz");
    expect(c.text).toContain("ориентировочно с 1 по 14 января");
    expect(c.reply_markup!.inline_keyboard[0].map((b) => b.callback_data)).toEqual([`bt:ok:${app().id}`, `bt:no:${app().id}`]);
    expect(staffCard(app({ status: "accepted" })).reply_markup).toBeUndefined();
  });
  it("сводка и возврат к заявке", () => {
    expect(betaSummary([{ status: "submitted" }, { status: "accepted" }, { status: "submitted" }], "L")).toContain("Ждут решения: 2");
    expect(resumeText(app({ status: "draft", step: "reason" }))).toMatch(/Почему/);
    expect(resumeText(app({ status: "submitted" }))).toMatch(/ждём ответа/);
  });
});

describe("ответ на 3-й вопрос несколькими сообщениями", () => {
  it("сообщения копятся, «Готово» появляется только когда ответ полный", () => {
    const one = appendReason(null, "Хочу помочь сделать приложение лучше.");
    const d1 = reasonDraft(one);
    expect(d1.text).toContain("отправь ещё сообщение");
    expect(JSON.stringify(d1.reply_markup)).not.toContain("bt:rs:ok");
    const two = appendReason(one, "Каждый день готовлюсь к IELTS и SAT.");
    expect(two).toBe("Хочу помочь сделать приложение лучше.\nКаждый день готовлюсь к IELTS и SAT.");
    const d2 = reasonDraft(two);
    expect(JSON.stringify(d2.reply_markup)).toContain("bt:rs:ok");
    expect(JSON.stringify(d2.reply_markup)).toContain("bt:rs:redo");
  });
  it("текст экранируется и не длиннее 1000 символов", () => {
    expect(reasonDraft("<b>Хочу</b> помочь. Очень хочу помочь проекту.").text).toContain("&lt;b&gt;");
    expect(appendReason("а".repeat(990), "б".repeat(50)).length).toBe(1000);
  });
});
