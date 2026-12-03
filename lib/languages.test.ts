import { describe, expect, it } from "vitest";
import { getProgram } from "../data/programs";
import { admissionFit } from "./scoring/fit";
import { matchPrograms } from "./scoring/match";
import { langSkillSchema, profileSchema } from "./profileSchema";
import type { Profile, Program } from "./types";
import {
  hasEnglishTrack, langExamNeed, languageAdvantage, languageRequirements, localTrack, normalizeLang, programLangsFromText, programLangsLabel, skillLabel, skillLevel,
  type LangSkill,
} from "./languages";

const base: Profile = {
  grade: 11, city: "Ташкент", gpa: 4.6, gpaScale: 5, ielts: null, sat: null,
  achievementsText: "олимпиада по информатике", bestAchievementLevel: "national", activitiesCount: 3, ledSomething: false,
  targetCountries: ["DE", "IT", "KR"], major: "cs", budgetUsd: 30000, essays: "not_assessed", recommendations: "not_assessed",
};
const prog = (over: Partial<Program>): Program => ({ ...getProgram("asu")!, ...over });
const de = (level: LangSkill["level"], cert?: LangSkill["cert"]): LangSkill => ({ lang: "de", level, cert });

describe("уровни языков", () => {
  it("сертификат задаёт уровень CEFR, самооценка — подпись", () => {
    expect(skillLevel(de("B1", { test: "testdaf", result: "TDN 4" }))).toBe("C1");
    expect(skillLevel({ lang: "ko", level: "A1", cert: { test: "topik", result: "4 уровень" } })).toBe("B2");
    expect(skillLevel({ lang: "ja", level: "A2", cert: { test: "jlpt", result: "N2" } })).toBe("B2");
    expect(skillLevel(de("B2", { test: "нет-такого", result: "x" }))).toBe("B2");
    expect(skillLabel(de("B1"))).toBe("немецкий B1, самооценка");
    expect(skillLabel(de("B1", { test: "dsh", result: "DSH-2" }))).toBe("немецкий C1 (DSH DSH-2)");
  });

  it("свободный текст языка из карточки вуза → код, английский первым", () => {
    expect(normalizeLang("Немецкий")).toBe("de");
    expect(normalizeLang("English")).toBe("en");
    expect(normalizeLang("nemis tili")).toBe("de");
    expect(normalizeLang("корейский язык")).toBe("ko");
    expect(normalizeLang("эсперанто")).toBeNull();
    expect(programLangsFromText(["немецкий", "английский", "German"])).toEqual([{ lang: "en", minLevel: null }, { lang: "de", minLevel: null }]);
    expect(programLangsFromText([])).toBeNull();
  });

  it("схема профиля принимает языки и отбрасывает чужие коды", () => {
    expect(profileSchema.safeParse({ ...base, languages: [de("B2"), { lang: "ru", level: "native" }] }).success).toBe(true);
    expect(langSkillSchema.safeParse({ lang: "xx", level: "B2" }).success).toBe(false);
    expect(langSkillSchema.safeParse({ lang: "de", level: "B3" }).success).toBe(false);
  });

  it("трек на языке страны: явный порог — жёсткий, без порога — обычный B2 с пометкой", () => {
    expect(localTrack([de("C1")], { lang: "de", minLevel: "C1" }).ok).toBe(true);
    expect(localTrack([de("B2")], { lang: "de", minLevel: "C1" })).toMatchObject({ ok: false, reason: "нужен немецкий ≥ C1 (сейчас B2)" });
    expect(localTrack(undefined, { lang: "de" }).ok).toBe(false);
    expect(localTrack([de("A2")], { lang: "de" }).ok).toBe(false);
    expect(localTrack([de("B1")], { lang: "de" })).toMatchObject({ ok: true, via: "unknown_min" });
    expect(localTrack(undefined, { lang: "ko", prep: true })).toMatchObject({ ok: true, via: "prep" });
  });

  it("подпись языков обучения программы", () => {
    expect(programLangsLabel(getProgram("tum")!)).toBe("английский (IELTS ≥ 6,5) или немецкий (≥ C1)");
    expect(programLangsLabel(getProgram("asu")!)).toBe("английский (IELTS ≥ 6)");
    expect(programLangsLabel(getProgram("gks-ug")!)).toContain("корейский (подготовительный год)");
  });
});

describe("языки в Admission Fit", () => {
  const germanOnly = prog({ id: "de-only", country: "DE", languages: [{ lang: "de", minLevel: "C1" }], requirements: { minIelts: null, minGpa100: null, satRequired: false }, typical: { gpa100: 85, ielts: 7, sat: null } });

  it("программа только на немецком: без уровня — не соответствует, с C1 — проходит и IELTS не сравнивается", () => {
    const no = admissionFit(base, germanOnly);
    expect(no.label).toBe("not_eligible");
    expect(no.reasons[0]).toBe("нужен немецкий ≥ C1");
    const yes = admissionFit({ ...base, languages: [de("B1", { test: "testdaf", result: "TDN 4" })] }, germanOnly);
    expect(yes.label).not.toBe("not_eligible");
    expect(yes.reasons.some((r) => r.startsWith("немецкий C1 — достаточно"))).toBe(true);
    expect(yes.reasons).not.toContain("профиль ниже типичного для поступивших");
  });

  it("английский или немецкий: хватает любого трека, а провал показывает оба", () => {
    const tum = getProgram("tum")!;
    expect(admissionFit({ ...base, ielts: 7 }, tum).label).not.toBe("not_eligible");
    expect(admissionFit({ ...base, languages: [de("C1")] }, tum).label).not.toBe("not_eligible");
    const fail = admissionFit({ ...base, ielts: 6, languages: [de("B2")] }, tum);
    expect(fail.label).toBe("not_eligible");
    expect(fail.reasons[0]).toBe("IELTS 6 < минимума 6.5 или нужен немецкий ≥ C1 (сейчас B2)");
  });

  it("без указанного порога: B1 — не выше «Амбициозно» и просьба уточнить порог", () => {
    const p = prog({ id: "de-any", country: "DE", languages: [{ lang: "de" }], acceptanceRate: 0.6, requirements: { minIelts: null, minGpa100: null, satRequired: false } });
    const r = admissionFit({ ...base, languages: [de("B1")] }, p);
    expect(r.label).toBe("ambitious");
    expect(r.unknown).toContain("точный порог по языку (немецкий)");
    expect(admissionFit({ ...base, languages: [de("B2")] }, p).label).not.toBe("not_eligible");
  });

  it("подготовительный год (GKS): язык заранее не нужен, уровень — плюс в причинах", () => {
    const gks = getProgram("gks-ug")!;
    expect(admissionFit(base, gks).label).not.toBe("not_eligible");
    const r = admissionFit({ ...base, languages: [{ lang: "ko", level: "B1" }] }, gks);
    expect(r.reasons.some((x) => x.includes("корейский B1 — плюс"))).toBe(true);
  });

  it("узбекские вузы на узбекском/русском не требуют указать уровень", () => {
    const uz = prog({ id: "uz-local", country: "UZ", isLocal: true, languages: [{ lang: "uz" }, { lang: "ru" }], requirements: { minIelts: null, minGpa100: null, satRequired: false } });
    expect(admissionFit(base, uz).label).not.toBe("not_eligible");
  });

  it("знание языка страны поднимает программу при равных метках (порядок, не метка)", () => {
    const a = prog({ id: "a-it", university: "A Uni", country: "IT", majors: ["cs"] });
    const b = prog({ id: "b-de", university: "B Uni", country: "DE", majors: ["cs"] });
    const profile = { ...base, ielts: 7, languages: [de("B2")] };
    expect(languageAdvantage(profile.languages, b)).toBe(1);
    expect(languageAdvantage(profile.languages, a)).toBe(0);
    const order = matchPrograms(profile, [a, b]).abroad.map((i) => i.program.id);
    expect(order).toEqual(["b-de", "a-it"]);
    expect(admissionFit(profile, b).reasons).toContain("знаешь язык страны (немецкий B2) — плюс для жизни и практики");
  });
});

describe("страница программы без английского трека: язык обучения вместо IELTS", () => {
  const germanOnly = prog({ languages: [{ lang: "de", minLevel: null }], requirements: { minIelts: 6.5, minGpa100: null, satRequired: false } });

  it("английского трека нет — требование по IELTS не показываем, только язык, порог и сертификаты", () => {
    expect(hasEnglishTrack(germanOnly)).toBe(false);
    expect(hasEnglishTrack(getProgram("tum")!)).toBe(true);
    expect(hasEnglishTrack(getProgram("mext")!)).toBe(false);
    const [r] = languageRequirements(germanOnly, { ...base, ielts: 7 });
    expect(r).toMatchObject({ lang: "de", level: "обычно B2–C1 — точный порог уточни у вуза", mine: null, school: false });
    expect(r.certificates).toEqual(["Goethe-Zertifikat", "TestDaF", "DSH", "DSD"]);
    expect(languageRequirements(germanOnly, { ...base, ielts: 7 }).some((x) => x.level.includes("IELTS"))).toBe(false);
  });

  it("уровень ученика, подготовительный год и смешанные программы", () => {
    const profile = { ...base, ielts: 6.5, languages: [de("B1", { test: "testdaf", result: "TDN 4" })] };
    expect(languageRequirements(getProgram("tum")!, profile).map((r) => [r.lang, r.level, r.mine])).toEqual([
      ["en", "IELTS ≥ 6,5", "IELTS 6,5"],
      ["de", "не ниже C1", "немецкий C1 (TestDaF TDN 4)"],
    ]);
    const [ja] = languageRequirements(getProgram("mext")!, base);
    expect(ja).toMatchObject({ lang: "ja", prep: true, level: "есть подготовительный год: знать язык заранее не обязательно" });
    expect(ja.certificates).toEqual(["JLPT"]);
    const uz = languageRequirements({ isLocal: true, languages: [{ lang: "uz" }, { lang: "ru" }] }, base);
    expect(uz.every((r) => r.school && r.certificates.length === 0)).toBe(true);
  });

  it("какой экзамен языка нужен для программы без английского", () => {
    expect(langExamNeed(germanOnly, undefined)).toMatchObject({ lang: "de" });
    // Самооценка без сертификата — экзамен всё ещё нужен; сертификат нужного уровня — нет.
    expect(langExamNeed(germanOnly, [de("C1")])).toMatchObject({ lang: "de" });
    expect(langExamNeed(germanOnly, [de("B1", { test: "dsh", result: "DSH-2" })])).toBeNull();
    expect(langExamNeed(germanOnly, [de("B1", { test: "goethe", result: "B1" })])).toMatchObject({ lang: "de" });
    expect(langExamNeed(getProgram("tum")!, undefined)).toBeNull();
    expect(langExamNeed(getProgram("mext")!, undefined)).toBeNull();
  });
});
