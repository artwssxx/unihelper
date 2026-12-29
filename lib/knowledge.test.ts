import { describe, expect, it } from "vitest";
import { buildIndex, factProblems, formatKnowledge, mentionedCountries, searchKnowledge, tokens, type KnowledgeFact } from "./knowledge";
import { countryFact, scholarshipFact } from "./knowledgeSources";

const F = (id: string, o: Partial<KnowledgeFact>): KnowledgeFact => ({
  id,
  topic: "admissions",
  title: "",
  text: "",
  tags: [],
  source_url: "https://example.gov/page",
  as_of: "2027 entry",
  ...o,
});

const FACTS: KnowledgeFact[] = [
  F("de-studienkolleg", { title: "Германия: аттестат 11 лет и Studienkolleg", text: "Выпускникам школ Узбекистана для бакалавриата в Германии нужен Studienkolleg и экзамен Feststellungsprüfung или успешный год вуза.", tags: ["аттестат", "Studienkolleg", "foundation", "Germany"], countries: ["DE"] }),
  F("uk-foundation", { title: "Великобритания: foundation year", text: "Вузы Великобритании обычно требуют foundation year после аттестата Узбекистана.", tags: ["foundation", "аттестат", "UK"], countries: ["GB"] }),
  F("sat-format", { topic: "tests", title: "Формат Digital SAT", text: "Reading and Writing — 2 модуля по 27 вопросов, Math — 2 модуля по 22 вопроса.", tags: ["SAT", "формат", "модули"], countries: ["US"] }),
  F("ielts-round", { topic: "tests", title: "IELTS: как округляется итоговый band", text: "Средний балл четырёх частей округляется до ближайшего целого или половины.", tags: ["IELTS", "band", "балл"] }),
  F("gks", { topic: "scholarships", title: "Стипендия GKS (Корея)", text: "Государственная стипендия Кореи покрывает обучение и проживание.", tags: ["стипендия", "грант", "scholarship"], countries: ["KR"] }),
];
const IDX = buildIndex(FACTS);
const ids = (q: string, o = {}) => searchKnowledge(IDX, q, o).map((f) => f.id);

describe("mentionedCountries", () => {
  it("находит страны в разных падежах и на трёх языках", () => {
    expect(mentionedCountries("Хочу учиться в Германии после 11 класса")).toEqual(["DE"]);
    expect(mentionedCountries("Can I study in the UK or USA?")).toEqual(expect.arrayContaining(["GB", "US"]));
    expect(mentionedCountries("Koreyada o‘qish uchun grant bormi?")).toEqual(["KR"]);
    expect(mentionedCountries("в США")).toEqual(["US"]);
  });
  it("не путает короткие слова", () => {
    expect(mentionedCountries("Расскажи про SAT и эссе")).toEqual([]);
  });
});

describe("tokens", () => {
  it("сводит слова трёх языков к одному понятию", () => {
    expect(tokens("Какие гранты есть?")).toContain("#grant");
    expect(tokens("stipendiya bormi")).toContain("#grant");
    expect(tokens("fully funded scholarships")).toContain("#grant");
    expect(tokens("нужна ли виза")).toContain("#visa");
  });
});

describe("searchKnowledge", () => {
  it("по вопросу о Германии и аттестате — факт про Studienkolleg первым", () => {
    expect(ids("Можно ли поступить в Германию сразу после 11 класса?")[0]).toBe("de-studienkolleg");
  });
  it("про другую страну факт Германии не всплывает первым", () => {
    expect(ids("Нужен ли foundation в Англии?")[0]).toBe("uk-foundation");
  });
  it("по-узбекски", () => {
    expect(ids("Koreya grant haqida aytib ber")).toContain("gks");
  });
  it("тесты", () => {
    expect(ids("сколько вопросов в SAT")[0]).toBe("sat-format");
    expect(ids("how is the IELTS overall band rounded")[0]).toBe("ielts-round");
  });
  it("не по теме — пусто", () => {
    expect(ids("привет, как дела?")).toEqual([]);
    expect(ids("реши уравнение 2x+3=7")).toEqual([]);
  });
  it("страна вуза из вопроса: факты других стран не берём", () => {
    expect(ids("какие стипендии есть", { askedCountries: ["KR"], strictCountries: true })).toEqual(["gks"]);
    expect(ids("foundation аттестат", { askedCountries: ["US"], strictCountries: true })).toEqual([]);
  });
  it("страны профиля помогают, когда в вопросе страны нет", () => {
    expect(ids("какие есть гранты", { profileCountries: ["KR"] })[0]).toBe("gks");
  });
});

describe("formatKnowledge", () => {
  it("с источником и датой, длинный текст обрезан", () => {
    const out = formatKnowledge([F("x", { title: "Заголовок", text: "слово ".repeat(200), source_url: "https://www.daad.de/en/x" })], 100, new Date("2026-12-29"));
    expect(out).toMatch(/^1\. Заголовок\. /);
    expect(out).toContain("(источник: https://www.daad.de/en/x; данные на: 2027 entry)");
    expect(out.length).toBeLessThan(220);
  });
  it("факт прошлого цикла помечен сразу после заголовка", () => {
    const now = new Date("2026-12-29");
    expect(formatKnowledge([F("a", { title: "GKS-U: квота", text: "3 места.", as_of: "2026 GKS-U (предыдущий цикл)" })], 500, now)).toBe(
      "1. GKS-U: квота (прошлый цикл — новые даты не опубликованы или уточнить). 3 места. (источник: https://example.gov/page; данные на: 2026 GKS-U (предыдущий цикл))",
    );
    // «2027 entry» в декабре 2026 — текущий набор; в сентябре 2027 — уже прошлый.
    expect(formatKnowledge([F("b", { title: "UCAS", text: "до 13 января." })], 500, now)).not.toContain("прошлый цикл");
    expect(formatKnowledge([F("b", { title: "UCAS", text: "до 13 января." })], 500, new Date("2027-09-15"))).toContain("UCAS (прошлый цикл");
    // Стипендия, у которой прошли все сроки.
    const sch = F("c", { title: "DAAD", text: "Срок 2 ноября.", as_of: "цикл 2027/28", deadlines: [{ closes: "2026-11-02", status: "confirmed" }] });
    expect(formatKnowledge([sch], 500, now)).toContain("DAAD (сроки этого набора прошли");
    expect(formatKnowledge([sch], 500, new Date("2026-10-01"))).not.toContain("(сроки");
  });
});

describe("источники каталога", () => {
  it("стипендия превращается в факт с покрытием и статусом для Узбекистана", () => {
    const f = scholarshipFact({ id: "kr_gks", name: "GKS", host_country: "KR", official_url: "https://www.studyinkorea.go.kr/x", summary: "Стипендия Кореи.", uz_eligible: "yes", tuition_coverage: "full", living_coverage: "full", travel_coverage: "full", degree_levels: ["bachelor"], deadlines: [{ cycle: "2027", closes_at: "2026-09-30", status: "historical" }] });
    expect(factProblems(f)).toEqual([]);
    expect(f.text).toContain("открыта гражданам Узбекистана");
    expect(f.text).toContain("подача до 2026-09-30 (цикл 2027, прошлый цикл — новые даты уточнить)");
    expect(f.countries).toEqual(["KR"]);
  });
  it("факт страны получает понятный заголовок", () => {
    const f = countryFact({ country: "DE", field: "school_certificate", value: "Нужен Studienkolleg", source_url: "https://www.daad.de/x" }, 0);
    expect(f.title).toBe("Германия: какой школьный документ нужен");
    expect(factProblems(f)).toEqual([]);
  });
});

describe("factProblems", () => {
  it("ловит пустые и небезопасные записи", () => {
    expect(factProblems({ id: "Bad Id", title: "", text: "ой", source_url: "http://x", as_of: "", tags: [] })).toEqual(["id", "title", "text", "source_url", "as_of"]);
  });
});
