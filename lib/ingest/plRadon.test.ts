import { describe, expect, it } from "vitest";
import { iscedLabel } from "./isced";
import { annualFee, plNameVariants, radonFees, radonInstitution, radonLang, radonNextToken, radonProgram, radonTuition } from "./plRadon";

const inst = radonInstitution({ institutionUuid: "U1", name: "Uniwersytet Warszawski", city: "Warszawa", www: "http://www.uw.edu.pl", statusCode: "1", iKindName: "Uczelnia publiczna" })!;

const course = (over: Record<string, unknown> = {}) => ({
  courseUuid: "C1",
  courseCode: "123",
  courseName: "Informatyka",
  levelCode: "2",
  levelName: "pierwszego stopnia",
  profileCode: "2",
  currentStatusCode: "3",
  iscedCode: "0613",
  iscedName: "Tworzenie i analiza oprogramowania i aplikacji",
  mainInstitutionUuid: "U1",
  mainInstitutionKind: "Uczelnia publiczna",
  leadingInstitutionUuid: "U1",
  leadingInstitutionName: "Uniwersytet Warszawski",
  leadingInstitutionCity: "Warszawa",
  disciplines: [{ disciplineName: "informatyka", disciplineLeading: "Tak" }],
  courseInstances: [
    { statusCode: "3", formCode: "1", languageCode: "pol", numberOfSemesters: "6", ects: "180", titleName: "licencjat", courseName: "Informatyka", dual: "Nie" },
    { statusCode: "3", formCode: "1", languageCode: "eng", numberOfSemesters: "6", ects: "180", titleName: "licencjat", courseName: "Informatyka", dual: "Nie" },
    { statusCode: "3", formCode: "2", languageCode: "pol", numberOfSemesters: "7", ects: "180", titleName: "licencjat", courseName: "Informatyka", dual: "Nie" },
    { statusCode: "2", formCode: "1", languageCode: "ger-deu", numberOfSemesters: "6", ects: "180", titleName: "licencjat", courseName: "Informatyka", dual: "Nie" },
  ],
  ...over,
});

const fees = {
  courseUuid: "C1",
  fees: [
    { kindCode: 3, frequency: "Semestralna", amount: 7000, academicYear: "2024/2025" },
    { kindCode: 3, frequency: "Semestralna", amount: 7500, academicYear: "2025/2026" },
    { kindCode: 5, frequency: "Roczna", amount: 9000, academicYear: "2025/2026" },
    { kindCode: 1, frequency: "Miesięczna", amount: 500, academicYear: "2025/2026" },
    { kindCode: 7, frequency: "Jednorazowa", amount: 85, academicYear: "2025/2026" },
  ],
};

describe("RAD-on: пагинация", () => {
  it("токен на 1 мс раньше последней записи, чтобы не потерять записи с тем же временем", () => {
    expect(atob(radonNextToken([{ lastRefresh: "100" }, { lastRefresh: "105" }], null)!)).toBe("104");
  });
  it("вся страница с одним временем — токен ровно по ней, без зацикливания", () => {
    expect(atob(radonNextToken([{ lastRefresh: "105" }, { lastRefresh: "105" }], null)!)).toBe("105");
    expect(radonNextToken([{ lastRefresh: "105" }, { lastRefresh: "105" }], btoa("105"))).toBeNull();
    expect(radonNextToken([], null)).toBeNull();
  });
});

describe("RAD-on: справочники и плата", () => {
  it("языки POL-on → ISO 639-1", () => {
    expect(radonLang("pol")).toBe("pl");
    expect(radonLang("eng")).toBe("en");
    expect(radonLang("cze-ces")).toBe("cs");
    expect(radonLang("pso")).toBeNull();
  });
  it("плата в год: семестровая ×2, помесячную не пересчитываем", () => {
    expect(annualFee(2150, "Semestralna")).toBe(4300);
    expect(annualFee(4200, "Roczna")).toBe(4200);
    expect(annualFee(500, "Miesięczna")).toBeNull();
    expect(annualFee(0, "Roczna")).toBeNull();
  });
  it("берётся последний учебный год каждого вида", () => {
    const f = radonFees(fees);
    expect(f.get(3)).toMatchObject({ amount: 7500, year: "2025/2026", annual: 15000 });
    expect(f.get(1)?.annual).toBeNull();
  });
  it("диапазон — иностранный язык и польский для иностранцев; ошибочные суммы не берём", () => {
    const t = radonTuition(radonFees(fees));
    expect(t).toMatchObject({ min: 9000, max: 15000, year: "2025/2026" });
    expect(t.note).toContain("на иностранном языке — 15");
    expect(radonTuition(radonFees(fees), false)).toMatchObject({ min: 9000, max: 9000 });
    const bad = radonTuition(radonFees({ fees: [{ kindCode: 5, frequency: "Roczna", amount: 470008, academicYear: "2025/2026" }] }));
    expect(bad.min).toBeNull();
    const nonPublic = radonTuition(radonFees({ fees: [{ kindCode: 6, frequency: "Semestralna", amount: 3000, academicYear: "2025/2026" }] }));
    expect(nonPublic).toMatchObject({ min: 6000, max: 6000 });
    expect(nonPublic.note).toContain("для всех студентов");
  });
});

describe("RAD-on: направление → программа", () => {
  it("бакалавриат: языки и формы действующих запусков, длительность по очной форме", () => {
    const r = radonProgram(course(), inst, fees)!;
    expect(r.instKey).toBe("U1");
    expect(r.host).toBe("uw.edu.pl");
    expect(r.row).toMatchObject({
      external_key: "pl_radon:C1",
      degree_level: "bachelor",
      languages: ["pl", "en"],
      study_mode: "очно, заочно",
      duration_months: 36,
      field: "Информатика и IT",
      tuition_min: 9000,
      tuition_max: 15000,
      currency: "PLN",
    });
    expect(r.row.extra).toMatchObject({ semesters: 6, ects: 180, profile: "academic", application_fee: 85 });
  });
  it("единая магистратура — master с пометкой long_cycle; вторая ступень — master", () => {
    expect(radonProgram(course({ levelCode: "1" }), inst)!.row).toMatchObject({ degree_level: "master", extra: { long_cycle: true } });
    expect(radonProgram(course({ levelCode: "3" }), inst)!.row.degree_level).toBe("master");
  });
  it("не берём: без действующих запусков, закрытое направление, вуз в ликвидации", () => {
    expect(radonProgram(course({ courseInstances: [{ statusCode: "2", formCode: "1", languageCode: "pol" }] }), inst)).toBeNull();
    expect(radonProgram(course({ currentStatusCode: "1" }), inst)).toBeNull();
    expect(radonProgram(course(), { ...inst, operating: false })).toBeNull();
  });
});

describe("ISCED-F", () => {
  it("узкая группа, иначе широкая; неизвестный код — null", () => {
    expect(iscedLabel("0613")).toBe("Информатика и IT");
    expect(iscedLabel("0413")).toBe("Бизнес и управление");
    expect(iscedLabel("0688")).toBe("Информатика и IT");
    expect(iscedLabel("041")).toBe("Бизнес и управление");
    expect(iscedLabel("04")).toBe("Бизнес, управление и право");
    expect(iscedLabel("9999")).toBeNull();
    expect(iscedLabel(null)).toBeNull();
  });
});

describe("RAD-on: варианты названия", () => {
  it("«z siedzibą w» → «w», без патрона; слишком короткие — нет", () => {
    expect(plNameVariants("Wyższa Szkoła Informatyki i Zarządzania z siedzibą w Rzeszowie")).toContain("Wyższa Szkoła Informatyki i Zarządzania w Rzeszowie");
    expect(plNameVariants("Wojskowa Akademia Techniczna im. Jarosława Dąbrowskiego")).toEqual(["Wojskowa Akademia Techniczna"]);
    expect(plNameVariants("Politechnika Bydgoska im. Jana i Jędrzeja Śniadeckich")).toEqual([]);
    expect(plNameVariants("Akademia Nauk Stosowanych im. Haliny Konopackiej w Pruszkowie")).toContain("Akademia Nauk Stosowanych w Pruszkowie");
  });
});
