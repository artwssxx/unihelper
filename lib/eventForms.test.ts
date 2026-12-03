import { describe, expect, it } from "vitest";
import {
  applicationCard, applicationsOpen, canEdit, cleanAnswers, emptyApplication, parseOwner, parseReviewCallback, reviewKeyboard, sniffType, validateApplication,
  type ApplicationCfg,
} from "./eventForms";
import { applicationCfgSchema } from "./content/schemas";

const cfg: ApplicationCfg = {
  owner: "@org_owner",
  deadline: null,
  intro: "",
  fields: [
    { id: "name", type: "text", label: "Имя", required: true },
    { id: "email", type: "email", label: "Почта", required: false },
    { id: "level", type: "select", label: "Уровень", required: true, options: ["A", "B"] },
    { id: "langs", type: "multiselect", label: "Языки", required: false, options: ["en", "ru"] },
    { id: "laptop", type: "checkbox", label: "Есть ноутбук", required: true },
    { id: "cv", type: "file", label: "Резюме", required: true },
    { id: "note", type: "info", label: "Пояснение" },
  ],
  consents: [{ id: "photo", text: "Согласен на съёмку", required: true }, { id: "news", text: "Рассылка", required: false }],
  payment: { enabled: true, amount: 100000, currency: "UZS", card: "8600 0000 0000 0000", holder: "UniHelper", note: "", receiptRequired: true },
};

describe("заявки на ивенты", () => {
  it("проверка: обязательные поля, варианты списка, согласия, файлы и чек", () => {
    const e = validateApplication(cfg, { name: "", level: "C", langs: ["de"], laptop: false, email: "x" }, {}, []);
    expect(e).toMatchObject({ name: "Обязательное поле", level: "Выбери вариант из списка", langs: "Выбери варианты из списка", laptop: "Нужно отметить", email: "Проверь почту", cv: "Прикрепи файл", "consent:photo": "Нужно согласие", receipt: "Прикрепи чек об оплате" });
    expect(e["consent:news"]).toBeUndefined();
    const ok = validateApplication(cfg, { name: "Ali", level: "A", langs: ["en"], laptop: true, email: "" }, { photo: true }, [{ field: "cv" }, { field: "receipt" }]);
    expect(ok).toEqual({});
  });

  it("лишние поля из запроса отбрасываются, строки обрезаются", () => {
    const a = cleanAnswers(cfg, { name: "  Ali  ", hacker: "x", note: "y", cv: "z", langs: ["en", 5 as unknown as string] });
    expect(a).toEqual({ name: "Ali", langs: ["en"] });
  });

  it("тип файла — по первым байтам", () => {
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("image/png");
    expect(sniffType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffType(new TextEncoder().encode("<html>"))).toBeNull();
  });

  it("владелец: ID или @username; кнопки бота и их разбор", () => {
    expect(parseOwner("@Org_Owner")).toEqual({ username: "org_owner" });
    expect(parseOwner("https://t.me/org_owner")).toEqual({ username: "org_owner" });
    expect(parseOwner("6183915985")).toEqual({ id: 6183915985 });
    expect(parseOwner("@a")).toBeNull();
    const id = "3f2b6c1e-1111-4222-8333-944455556666";
    const kb = reviewKeyboard(id);
    for (const row of kb.inline_keyboard) for (const b of row) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
    expect(parseReviewCallback(`ap:accepted:${id}`)).toEqual({ action: "accepted", id });
    expect(parseReviewCallback(`ap:delete:${id}`)).toBeNull();
  });

  it("карточка для бота экранирует ввод ученика", () => {
    const t = applicationCard({ eventTitle: "Хакатон <b>", status: "submitted", cfg, answers: { name: "<script>", laptop: true }, consents: { photo: true }, files: [{ field: "receipt", path: "p", name: "r.pdf", type: "application/pdf", size: 1 }], createdAt: new Date().toISOString(), shortId: "abcd1234" });
    expect(t).toContain("&lt;script&gt;");
    expect(t).toContain("Хакатон &lt;b&gt;");
    expect(t).toContain("[да] Согласен на съёмку");
    expect(t).toMatch(/100\s000 UZS/);
  });

  it("приём заявок и правка", () => {
    const start = new Date(Date.now() + 86400_000).toISOString();
    expect(applicationsOpen({ deadline: null }, start)).toBe(true);
    expect(applicationsOpen({ deadline: new Date(Date.now() - 1000).toISOString() }, start)).toBe(false);
    expect(canEdit("needs_info")).toBe(true);
    expect(canEdit("accepted")).toBe(false);
  });

  it("схема: заготовка валидна; списки без вариантов и оплата без карты — ошибка", () => {
    expect(applicationCfgSchema.safeParse(emptyApplication()).success).toBe(true);
    expect(applicationCfgSchema.safeParse(cfg).success).toBe(true);
    expect(applicationCfgSchema.safeParse({ ...cfg, fields: [{ id: "x", type: "select", label: "X", options: [] }] }).success).toBe(false);
    expect(applicationCfgSchema.safeParse({ ...cfg, payment: { ...cfg.payment, card: "" } }).success).toBe(false);
  });
});
