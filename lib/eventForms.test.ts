import { describe, expect, it } from "vitest";
import { type ApplicationCfg, answerText, applicationCard, applicationsOpen, canEdit, cleanAnswers, emptyApplication, normTelegram, parseOwner, rankNeed, parseReviewCallback, reviewKeyboard, sniffType, validateApplication, visibleFieldIds } from "./eventForms";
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

describe("ветвления, Telegram и документы организатора", () => {
  const team: ApplicationCfg = {
    ...emptyApplication(),
    fields: [
      { id: "mode", type: "select", label: "Команда", required: true, options: ["Есть команда (5 чел.)", "Участвую один / одна"], display: "buttons" },
      { id: "m1", type: "telegram", label: "@username участника 1", required: true, showIf: { field: "mode", values: ["Есть команда (5 чел.)"] } },
      { id: "m2", type: "telegram", label: "@username участника 2", required: true, showIf: { field: "mode", values: ["Есть команда (5 чел.)"] } },
      { id: "solo", type: "textarea", label: "Чем можешь помочь команде?", required: true, showIf: { field: "mode", values: ["Участвую один / одна"] } },
      { id: "laptop", type: "checkbox", label: "Есть ноутбук" },
      { id: "why", type: "text", label: "Почему без ноутбука?", required: true, showIf: { field: "laptop", values: ["нет"] } },
      // Зависит от скрытого поля — тоже скрыто.
      { id: "deep", type: "text", label: "Название команды", required: true, showIf: { field: "solo", values: ["x"] } },
    ],
    consents: [{ id: "offer", text: "Принимаю условия оферты", required: true, attachment: { url: "https://x.supabase.co/storage/v1/object/public/event-covers/docs/a.pdf", name: "PDF-оферта и регламент" } }],
  };
  it("видимость: ветка по выбору, галочка «да/нет», зависимость от скрытого поля", () => {
    expect([...visibleFieldIds(team, { mode: "Есть команда (5 чел.)", laptop: true })]).toEqual(["mode", "m1", "m2", "laptop"]);
    expect([...visibleFieldIds(team, { mode: "Участвую один / одна", laptop: false })]).toEqual(["mode", "solo", "laptop", "why"]);
    expect([...visibleFieldIds(team, {})]).toEqual(["mode", "laptop", "why"]);
  });
  it("проверка: обязательные только в видимой ветке; @username проверяется", () => {
    const e1 = validateApplication(team, { mode: "Есть команда (5 чел.)", m1: "@ab", laptop: true }, { offer: true }, []);
    expect(Object.keys(e1).sort()).toEqual(["m1", "m2"]);
    expect(e1.m1).toContain("@username");
    expect(validateApplication(team, { mode: "Участвую один / одна", solo: "Дизайн и презентация", laptop: true }, { offer: true }, [])).toEqual({});
    expect(normTelegram("https://t.me/Some_User")).toBe("@Some_User");
    expect(normTelegram("@1abc")).toBeNull();
  });
  it("ответы скрытой ветки не сохраняются, карточка для бота их не показывает", () => {
    const clean = cleanAnswers(team, { mode: "Участвую один / одна", m1: "@someone1", solo: "Помогу с кодом", laptop: true, why: "—" });
    expect(clean).toEqual({ mode: "Участвую один / одна", solo: "Помогу с кодом", laptop: true });
    expect(cleanAnswers(team, { mode: "Есть команда (5 чел.)", m1: "t.me/friend_one", m2: "friend_two" })).toMatchObject({ m1: "@friend_one", m2: "@friend_two" });
    const card = applicationCard({ eventTitle: "Хакатон", status: "submitted", cfg: team, answers: clean, consents: { offer: true }, files: [], createdAt: "2026-12-03T10:00:00Z", shortId: "abcd1234" });
    expect(card).toContain("Чем можешь помочь команде?");
    expect(card).not.toContain("участника 1");
  });
  it("схема: условие — только по вопросу выше и его вариантами; документ — по https", () => {
    // «deep» зависит от текстового поля — так нельзя (только выбор или галочка).
    expect(applicationCfgSchema.safeParse(team).success).toBe(false);
    const ok = { ...team, fields: team.fields.filter((f) => f.id !== "deep") };
    expect(applicationCfgSchema.safeParse(ok).success).toBe(true);
    const below = { ...ok, fields: [team.fields[1], team.fields[0]] };
    expect(applicationCfgSchema.safeParse(below).success).toBe(false);
    const badValue = { ...ok, fields: [team.fields[0], { ...team.fields[1], showIf: { field: "mode", values: ["Нет такого"] } }] };
    expect(applicationCfgSchema.safeParse(badValue).success).toBe(false);
    const http = { ...ok, consents: [{ ...team.consents[0], attachment: { url: "http://x.test/a.pdf", name: "Оферта" } }] };
    expect(applicationCfgSchema.safeParse(http).success).toBe(false);
  });
});

describe("сетка (выбор в каждой строке, как в Google Формах)", () => {
  const committees = ["UNCSW", "HRC", "Совет Безопасности", "GA", "Historical Crisis", "African Union"];
  const grid = { id: "committees", type: "grid" as const, label: "Committee Preferences", required: true, rows: ["1", "2", "3"], options: committees };
  const gcfg: ApplicationCfg = { ...emptyApplication(), consents: [], fields: [grid] };
  it("обязательная — нужен вариант в каждой строке, только из столбцов", () => {
    expect(validateApplication(gcfg, { committees: ["GA", "", "HRC"] }, {}, [])).toEqual({ committees: "Выбери вариант в каждой строке" });
    expect(validateApplication(gcfg, { committees: ["GA", "HRC", "Совет Безопасности"] }, {}, [])).toEqual({});
    // Без ограничения столбца один комитет можно выбрать в нескольких строках (как в исходной форме).
    expect(validateApplication(gcfg, { committees: ["GA", "GA", "GA"] }, {}, [])).toEqual({});
    expect(validateApplication(gcfg, { committees: ["GA", "Хакатон", "HRC"] }, {}, [])).toEqual({ committees: "Выбери варианты из списка" });
    expect(validateApplication(gcfg, { committees: "GA" }, {}, [])).toEqual({ committees: "Неверное значение" });
    expect(validateApplication(gcfg, {}, {}, [])).toEqual({ committees: "Выбери вариант в каждой строке" });
    const optional = { ...gcfg, fields: [{ ...grid, required: false }] };
    expect(validateApplication(optional, { committees: ["", "", ""] }, {}, [])).toEqual({});
  });
  it("«один ответ в столбце» — без повторов", () => {
    const one = { ...gcfg, fields: [{ ...grid, oneColumn: true }] };
    expect(validateApplication(one, { committees: ["GA", "GA", "HRC"] }, {}, [])).toEqual({ committees: "Каждый вариант — только в одной строке" });
    expect(validateApplication(one, { committees: ["GA", "UNCSW", "HRC"] }, {}, [])).toEqual({});
  });
  it("ответ: по строкам; в карточке владельца — «строка — вариант»", () => {
    expect(cleanAnswers(gcfg, { committees: ["GA", "HRC", "UNCSW", "лишнее"] })).toEqual({ committees: ["GA", "HRC", "UNCSW"] });
    expect(cleanAnswers(gcfg, { committees: ["GA"] })).toEqual({ committees: ["GA", "", ""] });
    expect(answerText(grid, ["GA", "", "HRC"])).toBe("1 — GA; 2 — —; 3 — HRC");
    const card = applicationCard({ eventTitle: "EVR Mun", status: "submitted", cfg: gcfg, answers: { committees: ["GA", "HRC", "UNCSW"] }, consents: {}, files: [], createdAt: "2026-12-25T10:00:00Z", shortId: "A1B2" });
    expect(card).toContain("<b>Committee Preferences:</b> 1 — GA; 2 — HRC; 3 — UNCSW");
  });
  it("схема: у сетки нужны строки и варианты", () => {
    expect(applicationCfgSchema.safeParse(gcfg).success).toBe(true);
    expect(applicationCfgSchema.safeParse({ ...gcfg, fields: [{ ...grid, rows: [] }] }).success).toBe(false);
    expect(applicationCfgSchema.safeParse({ ...gcfg, fields: [{ ...grid, options: [] }] }).success).toBe(false);
  });
});

describe("поле «Приоритет» (расставить по порядку)", () => {
  const topics = ["Capitalism vs. Socialism", "Feminism vs. Anti-Feminism", "Наука vs. Мораль"];
  const rank = { id: "topics", type: "rank" as const, label: "Topic preferences", required: true, options: topics };
  const rcfg: ApplicationCfg = { ...emptyApplication(), consents: [], fields: [rank] };
  it("обязательное — все варианты по порядку, без повторов и чужих", () => {
    expect(validateApplication(rcfg, { topics: [topics[1], topics[2], topics[0]] }, {}, [])).toEqual({});
    expect(validateApplication(rcfg, { topics: [topics[1]] }, {}, [])).toEqual({ topics: "Расставь все варианты по порядку" });
    expect(validateApplication(rcfg, {}, {}, [])).toEqual({ topics: "Расставь все варианты по порядку" });
    expect(validateApplication(rcfg, { topics: [topics[1], topics[1], topics[0]] }, {}, [])).toEqual({ topics: "Выбери варианты из списка" });
    expect(validateApplication(rcfg, { topics: [topics[0], "Другая тема", topics[2]] }, {}, [])).toEqual({ topics: "Выбери варианты из списка" });
    expect(validateApplication(rcfg, { topics: topics[0] }, {}, [])).toEqual({ topics: "Неверное значение" });
  });
  it("rankTop — первые N мест; необязательное можно оставить пустым", () => {
    const top2 = { ...rcfg, fields: [{ ...rank, rankTop: 2 }] };
    expect(rankNeed({ options: topics, rankTop: 2 })).toBe(2);
    expect(rankNeed({ options: topics, rankTop: 9 })).toBe(3);
    expect(validateApplication(top2, { topics: [topics[2]] }, {}, [])).toEqual({ topics: "Выбери 2 по порядку" });
    expect(validateApplication(top2, { topics: [topics[2], topics[0]] }, {}, [])).toEqual({});
    expect(validateApplication(top2, { topics: topics }, {}, [])).toEqual({ topics: "Выбери варианты из списка" });
    expect(validateApplication({ ...rcfg, fields: [{ ...rank, required: false }] }, { topics: [] }, {}, [])).toEqual({});
  });
  it("ответ — порядок; в карточке владельца «1. …; 2. …»", () => {
    expect(cleanAnswers(rcfg, { topics: [topics[2], topics[0], topics[1]] })).toEqual({ topics: [topics[2], topics[0], topics[1]] });
    expect(answerText(rank, [topics[2], topics[0], topics[1]])).toBe("1. Наука vs. Мораль; 2. Capitalism vs. Socialism; 3. Feminism vs. Anti-Feminism");
    expect(answerText(rank, [])).toBe("—");
    const card = applicationCard({ eventTitle: "Surrounded Debates", status: "submitted", cfg: rcfg, answers: { topics: [topics[1], topics[0], topics[2]] }, consents: {}, files: [], createdAt: "2026-12-28T10:00:00Z", shortId: "C3D4" });
    expect(card).toContain("<b>Topic preferences:</b> 1. Feminism vs. Anti-Feminism; 2. Capitalism vs. Socialism; 3. Наука vs. Мораль");
    expect(card).not.toContain("команда UniHelper");
    const team = applicationCard({ eventTitle: "Surrounded Debates", status: "submitted", cfg: rcfg, answers: { topics }, consents: {}, files: [], createdAt: "2026-12-28T10:00:00Z", shortId: "E5F6", byTeam: true });
    expect(team).toContain("Заявку внесла команда UniHelper со слов участника");
  });
  it("схема: у приоритета нужны варианты", () => {
    expect(applicationCfgSchema.safeParse(rcfg).success).toBe(true);
    expect(applicationCfgSchema.safeParse({ ...rcfg, fields: [{ ...rank, options: [] }] }).success).toBe(false);
  });
});
