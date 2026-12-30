import { describe, expect, it } from "vitest";
import { KNOWLEDGE_FILES } from "@/data/knowledge";
import type { KnowledgeFact } from "./knowledge";
import { cleanLife, LIFE_SECTIONS, officialLife, stripNumbers, workKnowledge, type SourceFact } from "./studentLife";
import { StudentLifeSchema } from "./studentLifeSchema";

const src = (field: string, value: unknown, over: Partial<SourceFact> = {}): SourceFact => ({
  field, value, unit: null, as_of: "2025", source_url: "https://www.data.go.kr/data/15136867/fileData.do", source_name: "Academy Info (data.go.kr)", note: null, unverified: false, ...over,
});
const research = Object.values(KNOWLEDGE_FILES).flat() as KnowledgeFact[];
/** Разделитель тысяч в toLocaleString — неразрывный пробел. */
const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

describe("официальная часть", () => {
  it("Корея: город, общежития, иностранцы одной строкой, расходы на жизнь из каталога; источник у каждой строки", () => {
    const o = officialLife({
      country: "KR",
      city: "Seoul",
      inst: [src("dorm_share", 0.211), src("students_total", 6199), src("students_intl", 627), src("intl_share", 0.08), src("tuition_avg", 8537543, { unit: "KRW" })],
      countryFacts: [src("living_cost_month", { min: 750000, max: 1000000 }, { unit: "KRW", source_url: "https://www.studyinkorea.go.kr/en/life/livingExpense.do", source_name: "Study in Korea", as_of: "2026" })],
    });
    expect(o.uni.map((f) => [f.label, sp(f.value)])).toEqual([
      ["Город", "Seoul"],
      ["Места в общежитиях", "на 21,1% студентов"],
      ["Студентов всего", "6 199"],
      ["Иностранных студентов", "627 (8%)"],
    ]);
    expect(o.uni.every((f) => f.source)).toBe(true);
    // Плата за обучение — не про жизнь студента: её здесь нет.
    expect(o.uni.some((f) => f.key === "tuition_avg")).toBe(false);
    expect(o.country).toHaveLength(1);
    expect(o.country[0]).toEqual(expect.objectContaining({ label: "Расходы на жизнь в месяц", source: "Study in Korea", url: "https://www.studyinkorea.go.kr/en/life/livingExpense.do" }));
    expect(sp(o.country[0].value)).toBe("750 000–1 000 000 KRW");
  });

  it("одно поле — один факт: проверенный источник важнее открытых данных", () => {
    const o = officialLife({ country: "US", inst: [src("students_per_staff", 12, { unverified: true, source_name: "OpenDataSet" }), src("students_per_staff", 10, { source_name: "IPEDS" })] });
    expect(o.uni).toEqual([expect.objectContaining({ value: "10", source: "IPEDS", unverified: false })]);
  });

  it("США: College Scorecard важнее открытых данных о том же; работа — факт страны, дубль из базы знаний с той же ссылкой не повторяется", () => {
    const o = officialLife({
      country: "US",
      us: { undergrads: 7500, intlShare: 0.112, release: "2025-06-01" },
      inst: [src("intl_share", 0.2, { source_name: "OpenDataSet" }), src("students_undergrad", 7000), src("students_total", 12000)],
      countryFacts: [src("work_rights", "Студенты F-1 могут работать на кампусе не больше 20 часов в неделю во время учёбы", { source_url: "https://studyinthestates.dhs.gov/students/work/working-in-the-united-states", source_name: "Study in the States" })],
      knowledge: research,
    });
    expect(o.uni.map((f) => [f.label, sp(f.value), f.source])).toEqual([
      ["Студентов бакалавриата", "7 500", "College Scorecard (Минобразования США)"],
      ["Иностранных студентов", "11,2%", "College Scorecard (Минобразования США)"],
      ["Студентов всего", "12 000", "Academy Info (data.go.kr)"],
    ]);
    expect(o.uni[0].asOf).toBe("выпуск 01.06.2025");
    expect(o.country.filter((f) => f.label === "Работа во время учёбы")).toHaveLength(1);
  });

  it("нет фактов страны в каталоге — расходы на жизнь из официальных цифр lib/costs, работа — из базы знаний", () => {
    const o = officialLife({ country: "DE", knowledge: research });
    expect(o.country[0]).toEqual(expect.objectContaining({ label: "Расходы на жизнь в месяц", source: "Study in Germany (DAAD)" }));
    expect(sp(o.country[0].value)).toBe("992 EUR в месяц × 12");
    const fr = officialLife({ country: "FR", knowledge: research });
    expect(fr.country.map((f) => f.key)).toContain("fr-work-964-hours");
    expect(officialLife({ country: "FI", knowledge: research }).country.some((f) => f.label === "После выпуска")).toBe(true);
  });

  it("база знаний: работа студентов и после выпуска, без «отработки» стипендии", () => {
    const ids = (c: string) => workKnowledge(research, c).map((f) => f.id);
    expect(ids("UZ")).toEqual([]);
    expect(ids("US")).toEqual(["us-f1-on-campus-work"]); // «собственная работа» в Common App — не про работу студента
    expect(ids("CA")).toContain("ca-off-campus-work");
  });

  it("общежитие 0 — без «0%»: нет мест или нет данных", () => {
    expect(officialLife({ country: "KR", inst: [src("dorm_share", 0)] }).uni[0].value).toBe("нет мест или нет данных");
  });
});

describe("часть ИИ: без цифр", () => {
  it("убирает предложения с числами, суммами, процентами и валютой; разметку и ссылки", () => {
    expect(stripNumbers("Общежитие рядом с кампусом. Комната стоит около $400 в месяц. **Много** зелени.")).toBe("Общежитие рядом с кампусом. Много зелени.");
    expect(stripNumbers("Около половины студентов живут в кампусе. Примерно 30 процентов — иностранцы.")).toBe("Около половины студентов живут в кампусе.");
    expect(stripNumbers("Rent is a few hundred euros. European students are common.")).toBe("European students are common.");
    expect(stripNumbers("Ijara narxi ming so‘mdan oshadi. Shahar xavfsiz.")).toBe("Shahar xavfsiz.");
    expect(stripNumbers("Зимой до −15 °C. Нужна тёплая куртка.")).toBe("Нужна тёплая куртка.");
    expect(stripNumbers("Сайт: https://example.org — там всё.")).toBe("Сайт: — там всё.");
    expect(stripNumbers("Европейский город, удобная сумка не помешает.")).toBe("Европейский город, удобная сумка не помешает.");
  });

  it("cleanLife: чистит цифры в каждом разделе, убирает пустое и «нет данных», режет длину", () => {
    const life = cleanLife({
      known: true,
      confidence: "medium",
      housing: ["Общежитие вуза — для первокурсников.", "Комната в квартире: около 500 евро.", "", "Общежитие вуза — для первокурсников."],
      campus: "Кампус в центре города. Метро в 5 минутах.",
      clubs: ["Клуб программистов", "Ассоциация иностранных студентов"],
      climate: "нет данных",
      safety: ["Держи документы при себе."],
      community: null,
      work: ["Кафе и магазины рядом с кампусом", "x".repeat(400)],
    })!;
    expect(life.housing).toEqual(["Общежитие вуза — для первокурсников."]);
    expect(life.campus).toBe("Кампус в центре города.");
    expect(life.climate).toBeNull();
    expect(life.community).toBeNull();
    expect(life.work[1].length).toBeLessThanOrEqual(220);
    expect(JSON.stringify(life)).not.toMatch(/\d/);
  });

  it("cleanLife: незнакомый вуз или почти пусто — null; уверенность по умолчанию низкая", () => {
    expect(cleanLife({ known: false, housing: ["Общежитие"] })).toBeNull();
    expect(cleanLife({ known: true, housing: ["Стоит 300$."], campus: "Около 20 тысяч студентов." })).toBeNull();
    expect(cleanLife(null)).toBeNull();
    expect(cleanLife({ housing: ["Общежитие вуза"], campus: "Тихий кампус." })!.confidence).toBe("low");
  });

  it("схема ответа ИИ: все разделы, неизвестное — null", () => {
    const ok = { known: true, confidence: "high", housing: ["Общежитие"], campus: null, clubs: [], climate: null, safety: [], community: null, work: [] };
    expect(StudentLifeSchema.safeParse(ok).success).toBe(true);
    expect(StudentLifeSchema.safeParse({ ...ok, confidence: "sure" }).success).toBe(false);
    expect(StudentLifeSchema.safeParse({ ...ok, housing: "Общежитие" }).success).toBe(false);
    const keys = Object.keys(StudentLifeSchema.shape).filter((k) => k !== "known" && k !== "confidence");
    expect(keys.sort()).toEqual(LIFE_SECTIONS.map((s) => s.key).sort());
  });
});
