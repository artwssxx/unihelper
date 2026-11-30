import { describe, expect, it } from "vitest";
import {
  alignmentOf, bandOf, checkFrom, essayAssessment, findQuote, goalFamily, GOALS, migrateEssays, paragraphs, paragraphSpans,
  practiceFrom, practiceStreak, readFrom, ruleCheck, scoreOf, textHash, themeFor, uniFrom, verbatim, withVersion, wordDiff, type EssayDoc,
} from "./essayKit";

const ESSAY = `Каждое утро в шесть я открывал мастерскую отца на Чиланзаре.

Там пахло машинным маслом и горячим железом. Я чинил первый мотор 3 часа и сломал его дважды.

Теперь я понимаю: ошибка — это часть работы, а не её конец.`;

describe("текст эссе", () => {
  it("абзацы по пустым строкам и разделителям сцен", () => {
    expect(paragraphs(ESSAY)).toHaveLength(3);
    expect(paragraphs("Раз\n* * *\nДва\n\n\nТри")).toEqual(["Раз", "Два", "Три"]);
    const spans = paragraphSpans(ESSAY);
    expect(ESSAY.slice(spans[1].start, spans[1].end)).toBe(spans[1].text);
  });
  it("цитата засчитывается только дословно (пробелы не важны)", () => {
    expect(verbatim("Там пахло   машинным маслом", ESSAY)).toBe("Там пахло машинным маслом");
    expect(verbatim("«Там пахло машинным маслом»", ESSAY)).toBe("Там пахло машинным маслом");
    expect(verbatim("Там пахло бензином", ESSAY)).toBeNull();
  });
  it("отпечаток не зависит от пробелов", () => {
    expect(textHash("а  б\nв")).toBe(textHash("а б в"));
    expect(textHash("а б")).not.toBe(textHash("а в"));
  });
  it("поиск цитаты без учёта регистра", () => {
    const at = findQuote(ESSAY, "ТЕПЕРЬ я понимаю");
    expect(at && ESSAY.slice(at[0], at[1])).toBe("Теперь я понимаю");
  });
});

describe("проверка: балл и уровень считает код", () => {
  it("уровни по баллу", () => {
    expect(bandOf(90)).toBe("exceptional");
    expect(bandOf(60)).toBe("strong");
    expect(bandOf(40)).toBe("solid");
    expect(bandOf(20)).toBe("developing");
    expect(bandOf(5)).toBe("weak");
    expect(scoreOf([{ score: 5 }, { score: 5 }, { score: 0 }, { score: 0 }, { score: 3 }, { score: 2 }])).toBe(50);
  });
  it("ответ ИИ: недостающие критерии — 0, выдуманные цитаты отбрасываются, балл не из ответа", () => {
    const c = checkFrom({
      score: 99,
      dimensions: [
        { dim: "hook", score: 4, quote: "Каждое утро в шесть я открывал мастерскую", comment: "ок" },
        { dim: "detail", score: 9, quote: "выдуманная цитата", comment: "x" },
        { dim: "hook", score: 0, quote: "", comment: "дубль" },
      ],
      prompt_fit: "maybe", strongest: "nonsense", flagged_paragraph: 99, summary: "**жирно**",
    }, ESSAY, 5, true);
    expect(c.dimensions.map((d) => d.dim)).toEqual(["hook", "theme", "detail", "authenticity", "reflection", "writing"]);
    expect(c.dimensions[0]).toMatchObject({ score: 4, quote: "Каждое утро в шесть я открывал мастерскую" });
    expect(c.dimensions[2]).toMatchObject({ score: 5, quote: null });
    expect(c.score).toBe(30);
    expect(c.band).toBe("developing");
    expect(c.promptFit).toBe("partial");
    expect(c.strongest).toBe("detail");
    expect(c.flaggedParagraph).toBe(2);
    expect(c.overLimit).toBe(true);
    expect(c.generic).toBe(true);
    expect(c.summary).toBe("жирно");
  });
  it("без темы — соответствие теме неизвестно", () => {
    expect(checkFrom({ dimensions: [], prompt_fit: "yes" }, ESSAY, null, false).promptFit).toBe("unknown");
  });
  it("проверка без ИИ честно помечена и цитаты в ней настоящие", () => {
    const c = ruleCheck(ESSAY, null, true);
    expect(c.source).toBe("rules");
    expect(c.dimensions).toHaveLength(6);
    for (const d of c.dimensions) if (d.quote) expect(verbatim(d.quote, ESSAY)).toBe(d.quote);
  });
  it("метка оси «Эссе»", () => {
    expect(essayAssessment(70)).toBe("strong");
    expect(essayAssessment(40)).toBe("ok");
    expect(essayAssessment(20)).toBe("weak");
  });
});

describe("глубокое чтение", () => {
  it("номера абзацев в пределах текста, моменты — только дословные", () => {
    const r = readFrom({
      paragraphs: [{ paragraph: 1, role: "hook", reveals: "трудолюбие", strength: "strong" }, { paragraph: 1, role: "turn", strength: "weak" }, { paragraph: 9, role: "?", strength: "?" }],
      uniqueness: 140,
      moments: [{ paragraph: 3, quote: "ошибка — это часть работы", kind: "earned" }, { paragraph: 2, quote: "не из текста", kind: "fresh" }],
      fix_paragraph: 7, fix_dimension: "detail", tropes: ["мастерская отца", "мастерская отца"],
    }, ESSAY);
    expect(r.paragraphs.map((p) => p.paragraph)).toEqual([1, 3]);
    expect(r.paragraphs[1]).toMatchObject({ role: "evidence", strength: "ok" });
    expect(r.uniqueness).toBe(100);
    expect(r.moments).toEqual([{ paragraph: 3, quote: "ошибка — это часть работы", kind: "earned" }]);
    expect(r.fix?.paragraph).toBe(3);
    expect(r.tropes).toEqual(["мастерская отца"]);
  });
});

describe("эссе под программу", () => {
  it("семейство целей: стипендия в названии важнее страны", () => {
    expect(goalFamily({ name: "GKS (Global Korea Scholarship)", country: "KR" })).toBe("gks");
    expect(goalFamily({ name: "Stipendium Hungaricum", country: "HU" })).toBe("hungaricum");
    expect(goalFamily({ name: "Türkiye Bursları", country: "TR" })).toBe("turkiye");
    expect(goalFamily({ name: "Seoul National University", country: "KR" })).toBe("gks");
    expect(goalFamily({ name: "MIT", country: "US" })).toBe("usa");
    expect(goalFamily({ name: "Westminster", country: "UZ" })).toBe("uzbekistan");
    expect(goalFamily({ name: "NUS", country: "SG" })).toBe("asia");
    expect(goalFamily({ name: "X", country: "FR" })).toBe("general");
  });
  it("ИИ не добавляет своих целей; «видно» без цитаты → «частично»; итог считает код", () => {
    const r = uniFrom({
      goals: [
        { key: "why_korea", alignment: "strong", evidence: "Каждое утро в шесть я открывал мастерскую", suggestion: "ок" },
        { key: "study_plan", alignment: "strong", evidence: "нет такой цитаты", suggestion: "добавь план" },
        { key: "invented_goal", alignment: "strong", evidence: "", suggestion: "" },
      ],
      ao_reaction: { summary: "s", likely_positive: ["a"], likely_concerns: ["b"] },
    }, { id: "p1", name: "GKS" }, "gks", ESSAY);
    expect(r.goals.map((g) => g.key)).toEqual(GOALS.gks.goals.map((g) => g.key));
    expect(r.goals[0].alignment).toBe("strong");
    expect(r.goals[1]).toMatchObject({ alignment: "partial", evidence: null });
    expect(r.goals.slice(2).every((g) => g.alignment === "missing")).toBe(true);
    expect(r.alignment).toBe(alignmentOf(r.goals));
    expect(r.alignment).toBe(30);
  });
});

describe("практика дня", () => {
  it("тема дня одна для всех и меняется каждый день", () => {
    expect(themeFor("2026-11-30").key).toBe(themeFor("2026-11-30").key);
    expect(themeFor("2026-11-30").key).not.toBe(themeFor("2026-12-01").key);
  });
  it("серия: подряд до сегодня или вчера", () => {
    expect(practiceStreak(["2026-11-28", "2026-11-29", "2026-11-30"], "2026-11-30")).toBe(3);
    expect(practiceStreak(["2026-11-28", "2026-11-29"], "2026-11-30")).toBe(2);
    expect(practiceStreak(["2026-11-27", "2026-11-29"], "2026-11-30")).toBe(1);
    expect(practiceStreak(["2026-11-20"], "2026-11-30")).toBe(0);
  });
  it("оценка: ровно 4 критерия в порядке, баллы 0–5", () => {
    const e = practiceFrom({ scores: [{ key: "voice", score: 7 }, { key: "imagery", score: 2, comment: "c" }], praise: ["a", "a", "b"] });
    expect(e.scores.map((s) => [s.key, s.score])).toEqual([["imagery", 2], ["voice", 5], ["structure", 0], ["originality", 0]]);
    expect(e.praise).toEqual(["a", "b"]);
  });
});

describe("версии", () => {
  it("пословное сравнение", () => {
    expect(wordDiff("я чинил мотор", "я долго чинил мотор отца")).toEqual([
      { op: "same", text: "я " }, { op: "add", text: "долго " }, { op: "same", text: "чинил мотор " }, { op: "add", text: "отца" },
    ]);
    const d = wordDiff("a b c", "a x c")!;
    expect(d.filter((p) => p.op === "del").map((p) => p.text.trim())).toEqual(["b"]);
    expect(d.filter((p) => p.op === "add").map((p) => p.text.trim())).toEqual(["x"]);
  });
  it("новая версия только при изменении текста", () => {
    const doc: EssayDoc = { id: "1", title: "t", prompt: "", wordLimit: null, text: "один", updatedAt: "", versions: [] };
    const a = withVersion(doc, 40);
    expect(a.versions).toHaveLength(1);
    expect(withVersion(a, 40).versions).toHaveLength(1);
    expect(withVersion({ ...a, text: "один  " }, 45).versions).toEqual([{ ...a.versions[0], score: 45 }]);
    expect(withVersion({ ...a, text: "два" }).versions.map((v) => v.v)).toEqual([1, 2]);
  });
  it("старые версии → эссе по темам", () => {
    const docs = migrateEssays([
      { id: "a", prompt: "Тема 1", text: "старый", at: "2026-01-01" },
      { id: "b", prompt: "Тема 1", text: "новый", at: "2026-02-01" },
      { id: "c", prompt: "Тема 2", text: "x", at: "2026-01-15" },
    ]);
    expect(docs).toHaveLength(2);
    expect(docs[0]).toMatchObject({ text: "новый", versions: [{ v: 1, text: "старый" }, { v: 2, text: "новый" }] });
  });
});
