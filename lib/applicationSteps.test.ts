import { describe, expect, it } from "vitest";
import {
  applyBody, checkFile, draftHasContent, fieldGroups, filesForCheck, firstErrorPage, formPages, formSize, initialAnswers, keptFields, pageErrorKeys,
  pageIndex, prefillValue, restoreDraft, submitErrorText, uploadErrorText,
} from "./applicationSteps";
import { validateApplication, type ApplicationCfg, type FormField } from "./eventForms";

const f = (id: string, type: FormField["type"], extra: Partial<FormField> = {}): FormField => ({ id, type, label: id, ...extra });

const cfg: ApplicationCfg = {
  deadline: null,
  intro: "",
  fields: [
    f("name", "text", { required: true, prefill: "name" }),
    f("phone", "phone", { required: true, prefill: "phone" }),
    f("tg", "telegram"),
    f("team", "select", { required: true, options: ["Есть команда", "Участвую один"], display: "buttons" }),
    f("teamName", "text", { required: true, showIf: { field: "team", values: ["Есть команда"] } }),
    f("about", "info", { help: "Расскажи о себе" }),
    f("bio", "textarea", { required: true }),
    f("cv", "file"),
    f("prio", "rank", { options: ["A", "B", "C"], required: true }),
    f("grid", "grid", { rows: ["1", "2"], options: ["X", "Y"], oneColumn: true }),
    f("ok", "checkbox"),
  ],
  consents: [{ id: "data", text: "Согласен", required: true }],
  payment: { enabled: true, amount: 50000, currency: "UZS", card: "8600 1234", holder: "", note: "", receiptRequired: true },
};

describe("заявка в приложении: начальные ответы", () => {
  it("из профиля — как на сайте", () => {
    const src = { contact: { fullName: "Ali Valiev", phone: "+998 90 000 00 00" }, profile: { city: "Ташкент", grade: 12 } };
    expect(prefillValue("name", src)).toBe("Ali Valiev");
    expect(prefillValue("grade", src)).toBe("1 курс");
    expect(prefillValue("grade", { profile: { grade: 10 } })).toBe("10 класс");
    expect(prefillValue("city", src)).toBe("Ташкент");
    expect(prefillValue("school", src)).toBe("");
    expect(prefillValue(null, src)).toBe("");
    const a = initialAnswers(cfg, null, src);
    expect(a).toMatchObject({ name: "Ali Valiev", phone: "+998 90 000 00 00", tg: "", team: "", prio: [], grid: ["", ""], ok: false });
    expect("about" in a || "cv" in a).toBe(false);
  });

  it("прошлая заявка важнее профиля", () => {
    const a = initialAnswers(cfg, { name: "Было", prio: ["B"] }, { contact: { fullName: "Новое" } });
    expect(a.name).toBe("Было");
    expect(a.prio).toEqual(["B"]);
  });
});

describe("заявка в приложении: страницы", () => {
  it("пояснение открывает раздел, сетка и приоритет — отдельно, зависимый вопрос — рядом с управляющим", () => {
    expect(fieldGroups(cfg.fields)).toEqual([["name", "phone", "tg"], ["team", "teamName"], ["about", "bio"], ["cv"], ["prio"], ["grid"], ["ok"]]);
  });

  it("скрытые вопросы не показываются, пустые страницы пропадают, order не меняется", () => {
    const none = formPages(cfg, { team: "Участвую один" });
    const team = formPages(cfg, { team: "Есть команда" });
    const p1 = none.find((p) => p.kind === "fields" && p.order === 1);
    expect(p1 && p1.kind === "fields" && p1.fieldIds).toEqual(["team"]);
    const p2 = team.find((p) => p.kind === "fields" && p.order === 1);
    expect(p2 && p2.kind === "fields" && p2.fieldIds).toEqual(["team", "teamName"]);
    expect(none[0].kind).toBe("intro");
    expect(none.at(-2)?.kind).toBe("payment");
    expect(none.at(-1)?.kind).toBe("review");
    const onlyHidden: ApplicationCfg = { ...cfg, payment: { ...cfg.payment, enabled: false }, fields: [f("a", "checkbox"), f("x", "text"), f("y", "text"), f("z", "text"), f("b", "grid", { rows: ["1"], options: ["x"], showIf: { field: "a", values: ["да"] } })] };
    expect(formPages(onlyHidden, { a: false }).map((p) => p.kind)).toEqual(["intro", "fields", "review"]);
    expect(formPages(onlyHidden, { a: true }).map((p) => p.order)).toEqual([-1, 0, 1, 1_000_001]);
  });

  it("текущая страница исчезла — переходим на следующую", () => {
    const pages = formPages(cfg, {});
    expect(pageIndex(pages, 2)).toBe(pages.findIndex((p) => p.order === 2));
    const short = pages.filter((p) => p.order !== 3);
    expect(short[pageIndex(short, 3)].order).toBe(4);
    expect(pageIndex(short, 9_999_999)).toBe(short.length - 1);
  });

  it("ошибки — по страницам (правила — из validateApplication)", () => {
    const answers = initialAnswers(cfg, null, {});
    const errors = validateApplication(cfg, answers, {}, []);
    const pages = formPages(cfg, answers);
    expect(firstErrorPage(pages, errors)).toBe(1);
    expect(pageErrorKeys(pages[1], errors)).toEqual(["name", "phone"]);
    const pay = pages.find((p) => p.kind === "payment")!;
    const review = pages.find((p) => p.kind === "review")!;
    expect(pageErrorKeys(pay, errors)).toEqual(["receipt"]);
    expect(pageErrorKeys(review, errors)).toEqual(["consent:data"]);
    expect(firstErrorPage(pages, {})).toBe(-1);
    expect(firstErrorPage(pages, { unknown: "x" })).toBe(pages.length - 1);
  });

  it("размер формы — только видимые вопросы", () => {
    expect(formSize(cfg, { team: "Участвую один" }).questions).toBe(9);
    expect(formSize(cfg, { team: "Есть команда" }).questions).toBe(10);
    expect(formSize(cfg, {}).minutes).toBeGreaterThanOrEqual(1);
  });
});

describe("заявка в приложении: файлы и тело запроса", () => {
  it("тип файла — по байтам, до 4 МБ", () => {
    expect(checkFile(new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2]))).toEqual({ ok: true, type: "application/pdf" });
    expect(checkFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ ok: true, type: "image/jpeg" });
    expect(checkFile(new Uint8Array([1, 2, 3]))).toEqual({ ok: false, error: "type" });
    expect(checkFile(new Uint8Array(0))).toEqual({ ok: false, error: "type" });
    expect(checkFile(new Uint8Array(4 * 1024 * 1024 + 1))).toEqual({ ok: false, error: "too_big" });
  });

  it("файлы прошлой версии: остаются, пока их не заменили или не убрали; у отозванной — нет", () => {
    const prev = { status: "needs_info" as const, files: [{ field: "cv" }, { field: "receipt" }] };
    expect(keptFields(prev, [], [])).toEqual(["cv", "receipt"]);
    expect(keptFields(prev, [{ field: "cv" }], [])).toEqual(["receipt"]);
    expect(keptFields(prev, [], ["receipt"])).toEqual(["cv"]);
    expect(keptFields({ ...prev, status: "cancelled" }, [], [])).toEqual([]);
    expect(keptFields(null, [], [])).toEqual([]);
  });

  it("тело — как у сайта: ответы видимых полей, новые файлы и keep:<поле>, чек всегда", () => {
    const answers = { name: "Ali", team: "Участвую один", teamName: "Скрытое", bio: "x" };
    const hiddenFile: ApplicationCfg = { ...cfg, fields: [...cfg.fields, f("photo", "file", { showIf: { field: "team", values: ["Есть команда"] } })] };
    const body = applyBody("ev-1", hiddenFile, answers, { data: true }, [{ field: "cv", path: "ev-1/u/cv-1.pdf", name: "cv.pdf", size: 10 }, { field: "photo", path: "p", name: "p", size: 1 }], ["receipt"]);
    expect(body).toEqual({
      eventId: "ev-1",
      answers: { name: "Ali", team: "Участвую один", bio: "x" },
      consents: { data: true },
      files: [{ field: "cv", path: "ev-1/u/cv-1.pdf", name: "cv.pdf" }, { field: "receipt", path: "keep:receipt", name: "" }],
    });
    expect(filesForCheck(hiddenFile, answers, [{ field: "photo" }], ["receipt"])).toEqual([{ field: "receipt" }]);
  });

  it("тексты ошибок — как на сайте", () => {
    expect(uploadErrorText("type")).toBe("Нужен JPG, PNG, WEBP или PDF до 4 МБ");
    expect(uploadErrorText("too_big")).toContain("4 МБ");
    expect(uploadErrorText("db")).toBe("Не получилось загрузить, попробуй ещё раз");
    expect(submitErrorText("closed")).toBe("Приём заявок закрыт.");
    expect(submitErrorText("decided")).toBe("По заявке уже есть решение — изменить её нельзя.");
    expect(submitErrorText("invalid")).toBe("Проверь поля, отмеченные красным, и попробуй ещё раз.");
  });
});

describe("заявка в приложении: черновик", () => {
  const now = Date.parse("2026-12-20T10:00:00Z");
  const raw = {
    v: 1, eventId: "ev-1", at: "2026-12-20T09:00:00Z", page: 2,
    answers: { name: "Ali", ok: "да", prio: ["A"], gone: "x", about: "y" },
    consents: { data: true, other: true },
    files: [{ field: "cv", path: "ev-1/u/cv.pdf", name: "cv.pdf", size: 5 }, { field: "nope", path: "x", name: "x", size: 1 }],
    dropped: ["receipt", "zzz"],
  };

  it("берём только поля нынешней формы и подходящих типов", () => {
    const d = restoreDraft(cfg, "ev-1", raw, null, now)!;
    expect(d.answers).toEqual({ name: "Ali", prio: ["A"] });
    expect(d.consents).toEqual({ data: true });
    expect(d.files.map((x) => x.field)).toEqual(["cv"]);
    expect(d.dropped).toEqual(["receipt"]);
    expect(d.page).toBe(2);
  });

  it("чужой ивент, старый черновик, другая версия или уже отправлено после него — не берём", () => {
    expect(restoreDraft(cfg, "ev-2", raw, null, now)).toBeNull();
    expect(restoreDraft(cfg, "ev-1", { ...raw, v: 2 }, null, now)).toBeNull();
    expect(restoreDraft(cfg, "ev-1", raw, null, now + 31 * 86_400_000)).toBeNull();
    expect(restoreDraft(cfg, "ev-1", raw, { history: [{ at: "2026-12-20T09:30:00Z", status: "submitted", by: "student" }] }, now)).toBeNull();
    expect(restoreDraft(cfg, "ev-1", raw, { history: [{ at: "2026-12-20T09:30:00Z", status: "needs_info", by: "owner" }] }, now)).not.toBeNull();
    expect(restoreDraft(cfg, "ev-1", "мусор", null, now)).toBeNull();
    expect(restoreDraft(cfg, "ev-1", null, null, now)).toBeNull();
  });

  it("пустой черновик не считается", () => {
    const base = initialAnswers(cfg, null, {});
    expect(draftHasContent({ answers: base, files: [], consents: {} }, base)).toBe(false);
    expect(draftHasContent({ answers: { ...base, name: "A" }, files: [], consents: {} }, base)).toBe(true);
    expect(draftHasContent({ answers: base, files: [], consents: { data: true } }, base)).toBe(true);
  });
});
