import { describe, expect, it } from "vitest";
import { BANK, INTERVIEW_KINDS, KIND_LANGS, fillText, interviewQuestion, varsIn } from "./interviewBank";
import {
  buildInterview, cleanFollowUp, cleanOutline, cleanVars, CRITERIA, fallbackFollowUp, interviewMetrics, interviewResult, interviewTarget,
  MAX_FOLLOWUPS, needsFollowUp, onTopic, PLAN, questionText, quoteFound, scoreOf, suggestKind, type InterviewAnswer,
} from "./interview";
import type { Profile, Program } from "./types";

const rnd = (seed: number) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const prog = (p: Partial<Program>): Program => ({
  id: "p", name: "Бакалавриат", university: "X", country: "US", city: "", isLocal: false, isPartner: false, majors: "any", url: null, qsRank: null,
  acceptanceRate: null, typical: { gpa100: null, ielts: null, sat: null }, requirements: { minIelts: null, minGpa100: null, satRequired: false },
  tuitionUsd: 0, livingUsd: 0, funding: { type: "none", basis: "none", needBlindIntl: null, availableToUz: true, note: "" },
  weights: { essay: 0, recommendations: 0, interview: 0 }, isFullGrant: false, deadlineNote: "", verifiedAt: null, ...p,
});
const profile = { major: "cs", targetCountries: ["KR", "US"] } as Partial<Profile>;

describe("банк вопросов", () => {
  it("ID уникальны, у каждого вопроса есть уточняющий на тех же языках", () => {
    expect(new Set(BANK.map((q) => q.id)).size).toBe(BANK.length);
    for (const q of BANK) {
      expect(interviewQuestion(q.id)?.q).toBe(q);
      expect(interviewQuestion(`${q.id}~f`)?.followUp).toBe(true);
      for (const l of ["en", "ru", "uz"] as const) if (q.q[l]) expect(q.fu[l], `${q.id} ${l}`).toBeTruthy();
      // В уточняющих вопросах подстановок нет — их текст не зависит от профиля.
      for (const t of Object.values(q.fu)) expect(varsIn(t!)).toEqual([]);
    }
    expect(interviewQuestion("iv-xx-1")).toBeNull();
    expect(interviewQuestion("sp1-home-1")).toBeNull();
  });
  it("вопросы вуза Узбекистана есть на трёх языках; узбекский — без кириллицы", () => {
    for (const q of BANK.filter((x) => x.kinds.includes("local"))) {
      expect(q.q.ru && q.q.uz, q.id).toBeTruthy();
      expect(/[\u0400-\u04FF]/.test(`${q.q.uz} ${q.fu.uz}`), q.id).toBe(false);
    }
  });
  it("в каждой теме плана есть вопрос без подстановок — интервью собирается и без анкеты", () => {
    for (const kind of INTERVIEW_KINDS) for (const lang of KIND_LANGS[kind]) for (const slot of PLAN[kind]) {
      const ok = slot.some((t) => BANK.some((q) => q.topic === t && q.kinds.includes(kind) && q.q[lang] && !varsIn(q.q[lang]!).length));
      expect(ok, `${kind} ${lang} ${slot}`).toBe(true);
    }
  });
  it("подстановки: нет значения — вопрос не задаётся; первая буква заглавная", () => {
    expect(fillText("Why do you want to study {major}?", {})).toBeNull();
    expect(fillText("{major} sohasidagi yangilik", { major: "tibbiyot" })).toBe("Tibbiyot sohasidagi yangilik");
  });
});

describe("подстановки из анкеты и «Моего списка»", () => {
  const kaist = prog({ id: "kaist", university: "KAIST", country: "KR", weights: { essay: 0, recommendations: 0, interview: 0.3 } });
  const gks = prog({ id: "gks", name: "GKS (Global Korea Scholarship), бакалавриат", university: "Вузы Кореи (по выбору программы)", country: "KR", isFullGrant: true, funding: { type: "full", basis: "government", needBlindIntl: null, availableToUz: true, note: "" } });
  const mext = prog({ id: "mext", name: "MEXT (грант правительства Японии), бакалавриат", university: "Вузы Японии (по распределению)", country: "JP", isFullGrant: true, funding: { type: "full", basis: "government", needBlindIntl: null, availableToUz: true, note: "" } });
  const mit = prog({ id: "mit", name: "Undergraduate Admissions", university: "MIT", country: "US", isFullGrant: true, funding: { type: "full", basis: "need", needBlindIntl: true, availableToUz: true, note: "" } });
  const inha = prog({ id: "inha", university: "Inha University in Tashkent", country: "UZ", isLocal: true });
  const tsul = prog({ id: "tsul", university: "Ташкентский государственный юридический университет", country: "UZ", isLocal: true });

  it("тип по списку: GKS, стипендия, только вузы Узбекистана, иначе — вуз", () => {
    expect(suggestKind([kaist, gks])).toBe("gks");
    expect(suggestKind([mext, kaist])).toBe("scholarship");
    expect(suggestKind([inha, tsul])).toBe("local");
    expect(suggestKind([kaist, inha])).toBe("uni");
    // Финпомощь вуза (need-based) — не стипендиальное интервью.
    expect(suggestKind([kaist, mit])).toBe("uni");
    expect(interviewTarget({ profile, mine: [mit], kind: "scholarship", lang: "en" }).scholarship).toBeUndefined();
    expect(suggestKind([])).toBe("uni");
  });
  it("английское интервью: направление, страна и вуз латиницей; русское название не подставляется", () => {
    expect(interviewTarget({ profile, mine: [gks, kaist], kind: "uni", lang: "en" })).toEqual({ major: "computer science", country: "Korea", uni: "KAIST" });
    expect(interviewTarget({ profile, mine: [gks], kind: "uni", lang: "en" }).uni).toBeUndefined();
    expect(interviewTarget({ profile, mine: [mext], kind: "scholarship", lang: "en" })).toEqual({ major: "computer science", country: "Japan", scholarship: "MEXT" });
    expect(interviewTarget({ profile, mine: [gks], kind: "scholarship", lang: "en" }).scholarship).toBe("GKS (Global Korea Scholarship)");
    expect(interviewTarget({ profile: { ...profile, majorOther: "Кибербезопасность" }, mine: [], kind: "uni", lang: "en" }).major).toBe("computer science");
  });
  it("вуз Узбекистана: по-русски — любое название, по-английски и по-узбекски — только латиница", () => {
    expect(interviewTarget({ profile, mine: [tsul, inha], kind: "local", lang: "ru" })).toEqual({ major: "Информатика и IT", uni: "Ташкентский государственный юридический университет" });
    expect(interviewTarget({ profile, mine: [tsul, inha], kind: "local", lang: "uz" })).toEqual({ major: "kompyuter fanlari va IT", uni: "Inha University in Tashkent" });
  });
  it("подстановки с клиента чистятся: без разметки и не длиннее 70 символов", () => {
    expect(cleanVars({ major: "  <b>cs</b>\n", uni: "x".repeat(200), country: 5, extra: "y" })).toEqual({ major: "b cs /b", uni: "x".repeat(70) });
  });
});

describe("подбор вопросов", () => {
  const vars = { major: "computer science", country: "Korea", uni: "KAIST" };
  it("7 вопросов по плану, без повторов, текст совпадает с серверной сборкой", () => {
    for (const kind of INTERVIEW_KINDS) for (const lang of KIND_LANGS[kind]) {
      const qs = buildInterview(kind, lang, vars, rnd(5));
      expect(qs).toHaveLength(7);
      expect(new Set(qs.map((q) => q.id)).size).toBe(7);
      qs.forEach((q, i) => {
        expect(PLAN[kind][i]).toContain(q.topic);
        expect(questionText(q.id, lang, vars, kind)).toBe(q.text);
      });
    }
  });
  it("с профилем — сначала вопросы о направлении и вузе", () => {
    const qs = buildInterview("uni", "en", vars, rnd(1));
    expect(qs.find((q) => q.topic === "motivation")!.text).toMatch(/computer science/);
    expect(qs.find((q) => q.topic === "why_place")!.text).toMatch(/KAIST|Korea/);
  });
  it("сначала невиданные; когда все видены — давно виденные", () => {
    const first = buildInterview("uni", "en", vars, rnd(2));
    const second = buildInterview("uni", "en", vars, rnd(2), first.map((q) => q.id));
    expect(second.filter((q) => first.some((f) => f.id === q.id))).toHaveLength(0);
    const intro = BANK.filter((q) => q.topic === "intro" && q.kinds.includes("uni")).map((q) => q.id);
    const seen = [intro[2], ...intro.filter((id) => id !== intro[2])];
    expect(buildInterview("uni", "en", vars, rnd(3), seen)[0].id).toBe(intro[2]);
  });
  it("вопрос другого типа или без нужной подстановки сервер не принимает", () => {
    expect(questionText("iv-in-5", "en", vars, "uni")).toBeNull();
    expect(questionText("iv-mo-1", "en", {}, "uni")).toBeNull();
    expect(questionText("iv-mo-1~f", "ru", {}, "local")).toMatch(/нравится/);
  });
});

const LONG_EN = "I want to study computer science because two years ago I built a small app for my school library. For example, 120 students now use it every week to find books. I learned that good software solves real problems, so I plan to study algorithms and work on education technology for Uzbekistan.";
const ans = (qid: string, question: string, transcript: string, typed = false): InterviewAnswer => ({ qid, question, transcript, durationSec: typed ? 0 : 50, typed });

describe("ответ и уточняющий вопрос", () => {
  it("ответ по теме: есть основа слова из вопроса", () => {
    expect(onTopic("Why do you want to study computer science?", LONG_EN)).toBe(true);
    expect(onTopic("Why do you want to study computer science?", "I like football and my friends very much, we play every weekend.")).toBe(false);
    expect(onTopic("Почему вы выбрали направление «Медицина»?", "Медицину я выбрала, потому что мама врач.")).toBe(true);
  });
  it("уточнение нужно короткому ответу или ответу без примера; не больше лимита; не к уточнению", () => {
    expect(needsFollowUp("Because I like it.", "en")).toBe(true);
    expect(needsFollowUp(LONG_EN, "en")).toBe(false);
    expect(needsFollowUp("", "en")).toBe(false);
    expect(fallbackFollowUp("iv-mo-1", "en", "Because I like computers a lot.", 0)).toMatch(/\?$/);
    expect(fallbackFollowUp("iv-mo-1", "en", "Because I like computers a lot.", MAX_FOLLOWUPS)).toBeNull();
    expect(fallbackFollowUp("iv-mo-1~f", "en", "Because I like it.", 0)).toBeNull();
    expect(fallbackFollowUp("iv-mo-1", "uz", "Chunki menga yoqadi va qiziq.", 0)).toMatch(/lahzani/);
  });
  it("уточняющий вопрос ИИ: язык интервью, вопросительный знак, коротко", () => {
    expect(cleanFollowUp("**What did you learn from the app?**", "en")).toBe("What did you learn from the app?");
    expect(cleanFollowUp("Что вы узнали?", "en")).toBeNull();
    expect(cleanFollowUp("What did you learn?", "ru")).toBeNull();
    expect(cleanFollowUp("Tell me more.", "en")).toBeNull();
    expect(cleanFollowUp("x".repeat(300) + "?", "en")).toBeNull();
  });
});

describe("цитаты и баллы", () => {
  it("цитата засчитывается только дословно (без регистра и знаков), от двух слов; кириллица и узбекские апострофы", () => {
    expect(quoteFound("I built a small app", [LONG_EN])).toBe(true);
    expect(quoteFound("i BUILT a small app!", [LONG_EN])).toBe(true);
    expect(quoteFound("I built a big app", [LONG_EN])).toBe(false);
    expect(quoteFound("app", [LONG_EN])).toBe(false);
    expect(quoteFound("мама врач", ["Медицину я выбрала, потому что мама — врач."])).toBe(true);
    expect(quoteFound("o‘qishni davom", ["Men o'qishni davom ettirmoqchiman"])).toBe(true);
  });
  it("подсказки «как построить ответ» — шаги, а не готовые фразы от первого лица", () => {
    expect(cleanOutline(["1. Начни с прямого ответа.", "I have always loved computers.", "«My passion is…»", "Добавь пример с цифрами.", "Начни с прямого ответа."]))
      .toEqual(["Начни с прямого ответа.", "Добавь пример с цифрами."]);
  });
  it("балл критерия — 1 + засчитанные признаки", () => {
    expect(scoreOf([{ met: true }, { met: false }, { met: true }, { met: true }])).toBe(4);
    expect(scoreOf([])).toBe(1);
  });

  const qs = buildInterview("uni", "en", { major: "computer science", country: "Korea", uni: "KAIST" }, rnd(4));
  const answers = qs.map((q) => ans(q.id, q.text, LONG_EN));

  it("ИИ: признак без дословной цитаты не засчитывается; балл и итог считает код", () => {
    const r = interviewResult(answers, "en", {}, {
      checks: [
        { key: "evidence.example", met: true, quote: "I built a small app for my school library" },
        { key: "evidence.detail", met: true, quote: "120 students now use it every week" },
        { key: "evidence.reflect", met: true, quote: "I realised that software is important" },
        { key: "evidence.own", met: true, quote: "" },
        { key: "motivation.reason", met: false, quote: "because two years ago" },
      ],
      answers: [{ index: 0, note: "Хороший пример.", outline: ["Начни с прямого ответа.", "Добавь вывод."] }, { index: 99, note: "x" }],
      strengths: ["Конкретный пример"],
    });
    const ev = r.criteria.find((c) => c.key === "evidence")!;
    expect(ev.checks.filter((c) => c.met).map((c) => c.key)).toEqual(["example", "detail"]);
    expect(ev.score).toBe(3);
    expect(r.criteria.find((c) => c.key === "motivation")!.checks.find((c) => c.key === "reason")!.met).toBe(false);
    expect(r.notes.some((n) => n.includes("без точной цитаты") && n.includes("2"))).toBe(true);
    expect(r.answers[0]).toMatchObject({ note: "Хороший пример.", noteAi: true, outlineAi: true });
    expect(r.answers[1].noteAi).toBe(false);
    expect(r.source).toBe("ai");
    expect(r.tipsFrom).toBe("ai");
    const scored = r.criteria.map((c) => c.score!);
    expect(r.overall).toBe(Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10);
  });
  it("ИИ прислал только заметки (признаки не пришли) — баллы по правилам, заметки от ИИ", () => {
    const r = interviewResult(answers, "en", {}, { checks: null, answers: [{ index: 1, note: "Добавь вывод.", outline: ["Начни с ответа.", "Назови клуб."] }] });
    expect(r.source).toBe("rules");
    expect(r.answers[1]).toMatchObject({ note: "Добавь вывод.", noteAi: true, outlineAi: true });
    expect(r.criteria.find((c) => c.key === "evidence")!.checks.find((c) => c.key === "example")!.met).toBe(true);
  });
  it("без ИИ — признаки по правилам с дословными цитатами, советы из незасчитанного", () => {
    const r = interviewResult(answers, "en", { major: "computer science" }, null);
    expect(r.source).toBe("rules");
    expect(r.tipsFrom).toBe("code");
    const ev = r.criteria.find((c) => c.key === "evidence")!;
    expect(ev.checks.find((c) => c.key === "example")!.met).toBe(true);
    for (const c of r.criteria) for (const ch of c.checks) if (ch.quote) expect(quoteFound(ch.quote, [LONG_EN]), ch.key).toBe(true);
    expect(r.overall).toBeGreaterThanOrEqual(3);
    expect(r.answers.every((a) => a.outline.length >= 2 && !a.outlineAi)).toBe(true);
  });
  it("почти без ответов — потолок 2; на русском английский не оценивается", () => {
    const r = interviewResult(qs.map((q) => ans(q.id, q.text, "I don't know.")), "en", {}, null);
    expect(Math.max(...r.criteria.map((c) => c.score ?? 0))).toBeLessThanOrEqual(2);
    const ru = interviewResult([ans("iv-mo-1", "Почему вы выбрали направление «Медицина»?", "Медицину я выбрала, потому что мама врач. Например, в 2023 году я помогала в больнице и поняла, что хочу лечить детей.")], "ru", {}, null);
    expect(ru.criteria.find((c) => c.key === "language")!.score).toBeNull();
    expect(ru.metrics.withExample).toBe(1);
  });
  it("метрики: слова-паразиты на трёх языках, темп только по голосу", () => {
    expect(interviewMetrics([ans("iv-in-1", "q", "Um, I, uh, study in Tashkent, you know, and um I like math.")], "en").fillersPer100).toBeGreaterThan(20);
    expect(interviewMetrics([ans("iv-in-1", "q", "Ну, я как бы учусь в лицее, ну и короче люблю математику.")], "ru").fillersPer100).toBeGreaterThan(20);
    expect(interviewMetrics([ans("iv-in-1", "q", LONG_EN, true)], "en").wpm).toBeNull();
    expect(CRITERIA.every((c) => c.checks.length === 4)).toBe(true);
  });
});
