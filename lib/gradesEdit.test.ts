import { describe, expect, it } from "vitest";
import type { Diary } from "./diary";
import type { Grades } from "./grades";
import {
  applySchoolImport, cleanItems, draftCheck, draftFromGrades, draftFromImport, gradeChange, gradesFromDraft, loginReady,
  readFileReply, readSchoolReply, readTextImport, removeGrades, saveGradesDraft, setUseForGpa, type GradesDraft,
} from "./gradesEdit";
import type { Profile } from "./types";

const NOW = new Date("2026-12-29T10:00:00Z");
const profile = (extra: Partial<Profile> = {}): Profile => ({
  grade: 10, city: "Ташкент", gpa: 4.5, gpaScale: 5, ielts: null, sat: null, achievementsText: "", bestAchievementLevel: "none",
  activitiesCount: 0, ledSomething: false, targetCountries: ["DE"], major: "cs", budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed", ...extra,
});
const grades: Grades = {
  items: [{ subject: "Математика", key: "math", grade: 4.8, special: true }, { subject: "Физика", key: "physics", grade: 4.2 }],
  scale: 5, source: "manual", updatedAt: "2026-10-01T00:00:00Z", useForGpa: false,
};
const diary = { source: "emaktab", fetchedAt: "2026-12-29T09:00:00Z", period: null, school: null, className: null, subjects: [], days: [], absences: null } as Diary;

describe("черновик оценок", () => {
  it("ручной ввод: свои оценки или пустая форма с основными предметами", () => {
    const empty = draftFromGrades(undefined);
    expect(empty.scale).toBe(5);
    expect(empty.source).toBe("manual");
    expect(empty.items).toHaveLength(10);
    expect(empty.items.every((i) => i.grade == null)).toBe(true);
    const mine = draftFromGrades(grades);
    expect(mine.items.map((i) => i.subject)).toEqual(["Математика", "Физика"]);
    mine.items[0].grade = 3;
    expect(grades.items[0].grade).toBe(4.8); // копия, а не те же объекты
  });

  it("импорт переносит отметки «спецпредмет» и ставит автообновление дневника только с сохранённой сессией", () => {
    const d = draftFromImport({ items: [{ subject: "математика", key: "math", grade: 5 }, { subject: "Химия", key: "chemistry", grade: 4 }], scale: 5, source: "emaktab", diary, remembered: false }, grades);
    expect(d.items[0].special).toBe(true);
    expect(d.items[1].special).toBeUndefined();
    expect(d.diary?.auto).toBe(false);
    expect(draftFromImport({ items: [], scale: 5, source: "emis", diary, remembered: true }).diary?.auto).toBe(true);
  });

  it("проверка: оценка вне шкалы — ошибка; нужна хотя бы одна заполненная строка", () => {
    const d: GradesDraft = { items: [{ subject: "Физика", key: "physics", grade: 6 }], scale: 5, source: "manual" };
    expect(draftCheck(d)).toEqual({ bad: true, filled: 1, ok: false });
    expect(draftCheck({ ...d, items: [{ subject: "Физика", key: "physics", grade: null }] })).toEqual({ bad: false, filled: 0, ok: false });
    expect(draftCheck({ ...d, scale: 10 }).ok).toBe(true);
  });

  it("сохранение: пустые строки отбрасываются, ключ предмета по названию, 2 знака после запятой, useForGpa сохраняется", () => {
    const d: GradesDraft = {
      items: [{ subject: "  Информатика ", key: "other", grade: 4.666 }, { subject: "", key: "other", grade: 5 }, { subject: "Химия", key: "chemistry", grade: null }],
      scale: 5, source: "manual",
    };
    const g = gradesFromDraft(d, grades, NOW)!;
    expect(g.items).toEqual([{ subject: "Информатика", key: "informatics", grade: 4.67 }]);
    expect(g.useForGpa).toBe(false);
    expect(g.updatedAt).toBe(NOW.toISOString());
    expect(gradesFromDraft({ ...d, items: [] }, grades, NOW)).toBeUndefined();
  });

  it("класс из системы предлагается, только если он другой и допустимый", () => {
    const d: GradesDraft = { items: [], scale: 5, source: "emaktab", grade: 11 };
    expect(gradeChange(d, profile())).toBe(11);
    expect(gradeChange(d, profile({ grade: 11 }))).toBeNull();
    expect(gradeChange({ ...d, grade: 20 }, profile())).toBeNull();
    expect(gradeChange({ ...d, grade: null }, profile())).toBeNull();
  });

  it("запись в данные аккаунта: оценки, класс по галочке, дневник; остальное не трогаем", () => {
    const data = { profile: profile({ grades }), mocks: [1], myPrograms: ["a"] };
    const d: GradesDraft = { items: [{ subject: "Математика", key: "math", grade: 5, special: true }], scale: 5, source: "emaktab", grade: 11, diary };
    const out = saveGradesDraft(data, d, { updateGrade: true }, NOW);
    const p = out.profile as Profile;
    expect(p.grade).toBe(11);
    expect(p.grades?.items).toEqual([{ subject: "Математика", key: "math", grade: 5, special: true }]);
    expect(p.grades?.source).toBe("emaktab");
    expect(out.diary).toBe(diary);
    expect(out.mocks).toEqual([1]);
    expect((saveGradesDraft(data, d, { updateGrade: false }, NOW).profile as Profile).grade).toBe(10);
    // Все строки пустые — оценки удаляются.
    const cleared = saveGradesDraft(data, { ...d, items: [], diary: undefined }, {}, NOW);
    expect((cleared.profile as Profile).grades).toBeUndefined();
    expect("grades" in (cleared.profile as object)).toBe(false);
    // Без анкеты оценки не пишем, дневник — пишем.
    expect(saveGradesDraft({}, d, {}, NOW)).toEqual({ diary });
  });

  it("удалить оценки и переключить «Считать GPA по этим оценкам»", () => {
    const data = { profile: profile({ grades }) };
    expect("grades" in (removeGrades(data).profile as object)).toBe(false);
    expect(removeGrades({ x: 1 })).toEqual({ x: 1 });
    expect((setUseForGpa(data, true).profile as Profile).grades?.useForGpa).toBe(true);
    expect(setUseForGpa({ profile: profile() }, true)).toEqual({ profile: profile() });
  });
});

describe("импорт из eMaktab / EMIS прямо в дневник", () => {
  it("как applySchoolImport сайта: дневник, оценки в профиль со «спецпредметами», класс — только по просьбе", () => {
    const data = { profile: profile({ grades }), coins: 3 };
    const r = { items: [{ subject: "Математика", key: "math" as const, grade: 4.9 }], scale: 5 as const, source: "emaktab" as const, period: "2026/27", grade: 11, diary, remembered: true };
    const out = applySchoolImport(data, r, {}, NOW);
    const p = out.profile as Profile;
    expect(p.grades?.items[0]).toEqual({ subject: "Математика", key: "math", grade: 4.9, special: true });
    expect(p.grades?.period).toBe("2026/27");
    expect(p.grades?.useForGpa).toBe(false);
    expect(p.grade).toBe(10);
    expect((out.diary as Diary).auto).toBe(true);
    expect(out.coins).toBe(3);
    expect((applySchoolImport(data, r, { updateGrade: true }, NOW).profile as Profile).grade).toBe(11);
    // Без анкеты — только дневник; без оценок профиль не трогаем.
    expect(applySchoolImport({}, r, {}, NOW)).toEqual({ diary: { ...diary, auto: true } });
    expect(applySchoolImport(data, { ...r, items: [] }, {}, NOW).profile).toBe(data.profile);
  });
});

describe("ответы сервера", () => {
  it("вход удался: оценки, дневник с пометкой автообновления, подпись", () => {
    const r = readSchoolReply("emaktab", { status: "ok", items: [{ subject: "Fizika", key: "physics", grade: 4.5, count: 7 }, { subject: "", grade: 5 }, { subject: "X", grade: "5" }], scale: 5, marks: 120, period: "2026/27 учебный год", grade: 10, diary, remembered: true, person: { firstName: "A" } });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.result.items).toEqual([{ subject: "Fizika", key: "physics", grade: 4.5, count: 7 }]);
    expect(r.result.source).toBe("emaktab");
    expect(r.result.diary?.auto).toBe(true);
    expect(r.result.remembered).toBe(true);
    expect(r.result.note).toBe("Из eMaktab: 120 отметок за 2026/27 учебный год.");
    expect("person" in r.result).toBe(false); // имя ученика из системы в профиль не идёт
    const e = readSchoolReply("emis", { status: "ok", items: [{ subject: "Matematika", grade: 5 }], scale: 5, period: "1 семестр" });
    expect(e.kind === "ok" && e.result.note).toBe("Из EMIS: 1 предметов (1 семестр).");
    expect(e.kind === "ok" && e.result.diary).toBeUndefined();
  });

  it("капча: картинка только data:image, иначе без картинки", () => {
    expect(readSchoolReply("emaktab", { status: "captcha", image: "data:image/png;base64,iVBORw0KGgo=", state: "s1", message: "Введи код" }))
      .toEqual({ kind: "captcha", image: "data:image/png;base64,iVBORw0KGgo=", state: "s1", message: "Введи код" });
    const bad = readSchoolReply("emaktab", { status: "captcha", image: "https://evil.example/x.png", state: "s1" });
    expect(bad.kind === "captcha" && bad.image).toBeNull();
  });

  it("ошибки: сообщение сервера с диагностикой; нет ответа — «нет связи»", () => {
    expect(readSchoolReply("emaktab", { status: "invalid", message: "Неверный логин или пароль eMaktab." })).toEqual({ kind: "error", message: "Неверный логин или пароль eMaktab." });
    expect(readSchoolReply("emaktab", { status: "error", message: "Нет формы", diag: "HTTP 500" })).toEqual({ kind: "error", message: "Нет формы [HTTP 500]" });
    expect(readSchoolReply("emis", null)).toEqual({ kind: "error", message: "Нет связи с сервером. Проверь интернет и попробуй ещё раз." });
  });

  it("фото табеля: ИИ просим проверить, пустой результат — ошибка", () => {
    const r = readFileReply("photo", { status: "ok", items: [{ subject: "Физика", grade: 4 }], scale: 5, period: null, grade: 9, via: "ai" });
    expect(r.kind === "ok" && r.result).toEqual({ items: [{ subject: "Физика", key: "physics", grade: 4 }], scale: 5, source: "photo", period: undefined, grade: 9, note: "Распознано ИИ — проверь оценки перед сохранением." });
    expect(readFileReply("emis", { status: "ok", items: [] }).kind).toBe("error");
    expect(readFileReply("photo", { status: "error", message: "Нет оценок" })).toEqual({ kind: "error", message: "Нет оценок" });
  });

  it("вставленная таблица разбирается без сервера", () => {
    const r = readTextImport("Matematika 5 4 5 5\nFizika 4.6\nIngliz tili 5");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") expect(r.result.items.length).toBe(3);
    expect(readTextImport("привет").kind).toBe("error");
  });

  it("оценки из ответа: только строки с названием и числом, не больше 60", () => {
    expect(cleanItems("x")).toEqual([]);
    expect(cleanItems(Array.from({ length: 80 }, (_, i) => ({ subject: `S${i}`, grade: 5 })))).toHaveLength(60);
    expect(cleanItems([{ subject: "Алгебра", key: "nonsense", grade: 5, special: true }])).toEqual([{ subject: "Алгебра", key: "math", grade: 5, special: true }]);
  });

  it("форма входа готова: логин 2–80, пароль есть, код с картинки — если просили", () => {
    expect(loginReady(" a ", "x")).toBe(false);
    expect(loginReady("ab", "")).toBe(false);
    expect(loginReady("ab", "x")).toBe(true);
    expect(loginReady("ab", "x", { needed: true, answer: " " })).toBe(false);
    expect(loginReady("ab", "x", { needed: true, answer: "12ab" })).toBe(true);
  });
});
