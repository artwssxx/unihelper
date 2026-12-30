import { describe, expect, it } from "vitest";
import type { ActivityItem } from "./activities";
import {
  addMajor, CAREER_ITEMS, careerHint, careerSummary, cleanCareerText, careerLine, careerProgress, careerResult, careerStrengths, careerTemplate, cleanAnswers,
  experienceFor, interestScores, makeMainMajor, mentions, mergeCareer, nextQuestion, PROFESSIONS, professionsFor, RIASEC, riasecCode, TRIES,
  type CareerState, type Riasec,
} from "./career";
import type { SubjectKey } from "./grades";
import { MAJORS } from "./profileConst";
import type { Profile } from "./types";

const profile = (over: Partial<Profile> = {}): Profile => ({
  grade: 10, city: "Ташкент", gpa: 4.5, gpaScale: 5, ielts: null, sat: null, achievementsText: "", bestAchievementLevel: "none",
  activitiesCount: 0, ledSomething: false, targetCountries: ["KR"], major: "cs", budgetUsd: 0, essays: "not_assessed", recommendations: "not_assessed",
  ...over,
});

/** Ответы: заданный балл для типов, остальным — 1. */
const answers = (by: Partial<Record<Riasec, number>>, rest = 1) => Object.fromEntries(CAREER_ITEMS.map((i) => [i.id, by[i.type] ?? rest]));

describe("тест интересов", () => {
  it("свои утверждения: по 7 на каждый тип, id уникальны, вперемешку по типам", () => {
    expect(CAREER_ITEMS).toHaveLength(42);
    for (const r of RIASEC) expect(CAREER_ITEMS.filter((i) => i.type === r)).toHaveLength(7);
    expect(new Set(CAREER_ITEMS.map((i) => i.id)).size).toBe(42);
    expect(CAREER_ITEMS.slice(0, 6).map((i) => i.type)).toEqual(RIASEC);
    for (const i of CAREER_ITEMS) expect(i.text.length).toBeLessThan(90);
  });

  it("ответы чистятся: только известные утверждения и 1–5", () => {
    expect(cleanAnswers({ r1: 5, r2: 0, r3: 6, x9: 4, i1: 2.5, a1: "3" as unknown as number })).toEqual({ r1: 5 });
  });

  it("прогресс и следующий вопрос", () => {
    expect(careerProgress({})).toEqual({ done: 0, total: 42 });
    expect(nextQuestion({})).toBe(0);
    expect(nextQuestion({ r1: 3 })).toBe(1);
    expect(nextQuestion(answers({}))).toBe(42);
  });

  it("баллы 0–100 по среднему, код — три сильнейших; при равенстве — порядок RIASEC", () => {
    const s = interestScores(answers({ I: 5, R: 4, C: 3 }));
    expect(s).toEqual({ R: 75, I: 100, A: 0, S: 0, E: 0, C: 50 });
    expect(riasecCode(s)).toBe("IRC");
    expect(riasecCode(interestScores(answers({}, 3)))).toBe("RIA");
    expect(interestScores({}).R).toBeNull();
  });

  it("результат только после всех ответов", () => {
    const a = answers({ I: 5 });
    delete a.c7;
    expect(careerResult({ answers: a, profile: profile() })).toBeNull();
  });
});

describe("направления и причины", () => {
  const grades = (items: [string, SubjectKey, number][]) => ({ items: items.map(([subject, key, grade]) => ({ subject, key, grade })), scale: 5 as const, source: "manual" as const, updatedAt: "2026-12-01" });

  it("исследователь с сильной математикой → IT или науки наверху, причина «интерес к исследованиям + сильная математика»", () => {
    const r = careerResult({
      answers: answers({ I: 5, R: 4, C: 4 }, 2),
      profile: profile({ grades: grades([["Алгебра", "math", 5], ["Геометрия", "math", 4.6], ["Информатика", "informatics", 5], ["Физика", "physics", 4.8], ["Химия", "chemistry", 3]]) }),
    })!;
    expect(r.code).toBe("IRC");
    expect(["cs", "natural_sciences", "engineering"]).toContain(r.directions[0].major);
    const cs = r.directions.find((d) => d.major === "cs")!;
    expect(cs.reasons[0]).toBe("интерес к исследованиям + сильная математика");
    expect(cs.reasons).toContain("математика: 4,8 из 5 в табеле");
    expect(cs.level).toBe("strong");
    // Слабый профильный предмет медицины — предупреждение, без процентов.
    const med = r.directions.find((d) => d.major === "medicine")!;
    expect(med.cautions[0]).toMatch(/^Химия: 3 из 5/);
    for (const d of r.directions) for (const x of [...d.reasons, ...d.cautions]) expect(x).not.toMatch(/%/);
  });

  it("творец без оценок → дизайн первым, данные об оценках отмечены как недостающие", () => {
    const r = careerResult({ answers: answers({ A: 5, E: 3 }, 2), profile: profile() })!;
    expect(r.directions[0].major).toBe("design");
    expect(r.directions[0].reasons[0]).toBe("творческий интерес");
    expect(r.missing).toEqual(["grades", "tests", "activities"]);
    expect(r.directions.map((d) => d.major).sort()).toEqual([...MAJORS].sort());
  });

  it("лидер и помогающий → бизнес и международные отношения выше инженерии", () => {
    const r = careerResult({ answers: answers({ E: 5, S: 4 }, 2), profile: profile() })!;
    const order = r.directions.map((d) => d.major);
    expect(order.indexOf("business")).toBeLessThan(order.indexOf("engineering"));
    expect(order.indexOf("ir")).toBeLessThan(order.indexOf("engineering"));
    expect(order.slice(0, 2).sort()).toEqual(["business", "ir"]);
  });

  it("ровный профиль помечен", () => {
    expect(careerResult({ answers: answers({}, 3), profile: profile() })!.flat).toBe(true);
    expect(careerResult({ answers: answers({ I: 5 }), profile: profile() })!.flat).toBe(false);
  });

  it("сильные стороны: табель, SAT по моку (только целые секции), IELTS", () => {
    const s = careerStrengths({
      answers: {},
      profile: profile({ ielts: 7, grades: grades([["Математика", "math", 4.9], ["Биология", "biology", 3.2], ["Физкультура", "pe", 5]]) }),
      mocks: [
        { section: "math", status: "completed", scoreLow: 680, scoreHigh: 720 },
        { section: "math", status: "completed", scoreLow: 780, scoreHigh: 800, part: "Модуль 1" },
        { section: "rw", status: "interrupted", scoreLow: 700, scoreHigh: 740 },
      ],
    });
    const math = s.find((x) => x.skill === "math")!;
    expect(math.level).toBe("strong");
    expect(math.evidence).toEqual(["4,9 из 5 в табеле", "SAT Math по моку ≈ 700"]);
    expect(s.find((x) => x.skill === "english")!.evidence).toEqual(["IELTS 7"]);
    expect(s.find((x) => x.skill === "biology")!.level).toBe("weak");
    expect(s.some((x) => (x.skill as string) === "pe")).toBe(false);
    expect(s[s.length - 1].level).toBe("weak");
  });

  it("опыт: активности и награды по теме — целыми словами для коротких признаков", () => {
    expect(mentions("Капитан команды робототехники", "engineering")).toBe(true);
    expect(mentions("Written work for a magazine", "cs")).toBe(false); // «it» внутри слова — не IT
    expect(mentions("IT-клуб школы", "cs")).toBe(true);
    expect(mentions("Model UN, Ташкент", "ir")).toBe(true);
    const act = (over: Partial<ActivityItem>): ActivityItem => ({ id: "a", kind: "activity", category: "other", title: "", organization: "", description: "", grades: [], hoursPerWeek: null, weeksPerYear: null, level: null, updatedAt: "", ...over });
    const e = experienceFor({
      answers: {},
      profile: profile(),
      activities: [act({ title: "Олимпиада по информатике", kind: "honor", level: "city" }), act({ id: "b", title: "Основатель IT-клуба" }), act({ id: "c", title: "Танцы" })],
    }, "cs");
    expect(e.notes).toEqual(["награды по теме (город)", "есть активность по теме"]);
    expect(e.power).toBeGreaterThan(0);
    expect(experienceFor({ answers: {}, profile: profile({ achievementsText: "призёр городской олимпиады по химии", bestAchievementLevel: "city" }) }, "medicine").notes).toEqual(["достижения по теме из анкеты"]);
  });

  it("профессии подбираются под код и есть у каждого направления; у каждого — что попробовать", () => {
    for (const m of MAJORS) {
      expect(PROFESSIONS[m].length).toBeGreaterThanOrEqual(8);
      expect(TRIES[m].length).toBeGreaterThanOrEqual(3);
      for (const p of PROFESSIONS[m]) expect(p.code).toMatch(/^[RIASEC]{1,2}$/);
      for (const x of TRIES[m]) expect(x.href).toMatch(/^\/[a-z/]+$/);
    }
    expect(professionsFor("cs", "AIE")[0].name).toBe("Разработчик игр");
    expect(professionsFor("cs", "ICR").slice(0, 2).map((p) => p.name)).toEqual(["Разработчик программ", "Аналитик данных"]);
    expect(professionsFor("medicine", "SIR", 2).map((p) => p.name)).toEqual(["Психолог", "Врач"]);
  });
});

describe("профиль, подсказка, Юни", () => {
  it("«Сделать основным» ставит первым; при максимуме последнее направление уходит", () => {
    expect(makeMainMajor({ major: "cs", majors: ["cs", "business"] }, "business")).toEqual({ patch: { major: "business", majors: ["business", "cs"] }, dropped: null });
    expect(makeMainMajor({ major: "cs" }, "design").patch).toEqual({ major: "design", majors: ["design", "cs"] });
    expect(makeMainMajor({ major: "cs", majors: ["cs", "business", "ir", "design"] }, "medicine")).toEqual({ patch: { major: "medicine", majors: ["medicine", "cs", "business", "ir"] }, dropped: "design" });
  });

  it("«Добавить направлением» — в конец; уже выбранное или максимум — null", () => {
    expect(addMajor({ major: "cs" }, "engineering")).toEqual({ major: "cs", majors: ["cs", "engineering"] });
    expect(addMajor({ major: "cs", majors: ["cs", "engineering"] }, "engineering")).toBeNull();
    expect(addMajor({ major: "cs", majors: ["cs", "business", "ir", "design"] }, "medicine")).toBeNull();
  });

  it("подсказка на главной — тем, кто не определился, пока тест не пройден", () => {
    expect(careerHint({ major: "cs", majors: ["cs", "business", "ir"], grade: 11 }, undefined)).toBe("start");
    expect(careerHint({ major: "cs", grade: 9 }, undefined)).toBe("start");
    expect(careerHint({ major: "cs", grade: 11 }, undefined)).toBeNull();
    expect(careerHint({ major: "cs", grade: 11 }, { answers: { r1: 4 }, updatedAt: "" })).toBe("continue");
    expect(careerHint({ major: "cs", grade: 9 }, { answers: {}, updatedAt: "", hintOff: true })).toBeNull();
    expect(careerHint({ major: "cs", grade: 9 }, { answers: {}, updatedAt: "", finishedAt: "2026-12-01" })).toBeNull();
  });

  it("строка для Юни: код и выбранные направления, только после результата", () => {
    const c: CareerState = { answers: {}, updatedAt: "", finishedAt: "2026-12-01", code: "IRC", chosen: ["cs", "engineering"] };
    expect(careerLine(c)).toBe("ПРОФОРИЕНТАЦИЯ (тест интересов RIASEC — ориентир, не вердикт): код IRC — исследователь, практик, организатор; по итогам теста ученик выбрал направления: IT и Computer Science, Инженерия.");
    expect(careerLine({ ...c, chosen: [] })).toMatch(/направления по итогам теста ещё не выбирал\.$/);
    expect(careerLine({ ...c, finishedAt: null })).toBeNull();
    expect(careerLine({ ...c, code: "XYZ" })).toBeNull();
  });

  it("шаблон объяснения без ИИ: код, направления, «ориентир, а не вердикт», без процентов", () => {
    const r = careerResult({ answers: answers({ I: 5, R: 4, C: 4 }, 2), profile: profile() })!;
    const text = careerTemplate(r);
    expect(text).toMatch(/^Твой код интересов — IRC: исследователь, практик, организатор\./);
    expect(text).toContain("Ближе всего — ");
    expect(text).toContain("ориентир, а не вердикт");
    expect(text).toContain("Добавь оценки по предметам");
    expect(text).not.toMatch(/%/);
    // Одна и та же причина у двух направлений не повторяется.
    expect(text.split(r.directions[0].reasons[0]).length).toBe(2);
  });

  it("текст ИИ: без разметки, процентов и «шансов»", () => {
    expect(cleanCareerText("**Твой код — IRC.** Совпадение 87%. Шансы высокие! Это ориентир, а не вердикт.")).toBe("Твой код — IRC. Это ориентир, а не вердикт.");
    expect(cleanCareerText("Kodingiz IRC. Shansingiz katta. Bu yo‘nalish, hukm emas.")).toBe("Kodingiz IRC. Bu yo‘nalish, hukm emas.");
  });

  it("сводка для ИИ — только итоги кода: три направления, без ответов теста", () => {
    const r = careerResult({ answers: answers({ I: 5, R: 4, C: 4 }, 2), profile: profile() })!;
    const s = careerSummary(r);
    expect(s.code).toBe("IRC");
    expect(s.directions).toHaveLength(3);
    expect(JSON.stringify(s)).not.toMatch(/"r1"|answers/);
  });

  it("слияние двух копий — более свежая", () => {
    const a: CareerState = { answers: { r1: 1 }, updatedAt: "2026-12-01T10:00:00Z" };
    const b: CareerState = { answers: { r1: 5 }, updatedAt: "2026-12-02T10:00:00Z" };
    expect(mergeCareer(a, b)).toBe(b);
    expect(mergeCareer(b, a)).toBe(b);
    expect(mergeCareer(undefined, a)).toBe(a);
  });
});
