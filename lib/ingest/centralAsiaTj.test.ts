import { describe, expect, it } from "vitest";
import { assignLines, tjFootnotes, tjInstKey, tjPageRows, tjPrograms, tjSectionOf, type PdfItem, type TjRow } from "./centralAsiaTj";

const it_ = (str: string, x: number, y: number, w = str.length * 5): PdfItem => ({ str, x, y, w });

/** Шапка таблицы, как на страницах плана НЦТ. */
const header: PdfItem[] = [
  it_("Ихтисос", 148, 495), it_("ID", 51, 472, 11), it_("рамз", 141, 472), it_("ва ном", 165, 472), it_("ном", 410, 472), it_("макон", 566, 477),
  it_("(шаҳр/ноҳия)", 550, 466, 60), it_("Шакли", 619, 484), it_("таҳсил*", 618, 472), it_("Намуди", 676, 495), it_("бо", 669, 461, 10), it_("сомон", 682, 461),
  it_("З", 733, 484, 5), it_("абони", 738, 484), it_("Нақшаи", 782, 463), it_("қабул", 793, 468),
];

const row = (id: string, y: number, parts: PdfItem[]): PdfItem[] => [it_(id, 54, y, 5 * id.length), ...parts];

const page: PdfItem[] = [
  ...header,
  ...row("1", 448, [
    it_("131030408", 72, 448, 45), it_("-", 119, 448, 3), it_("WEB", 125, 448, 22), it_("-", 148, 448, 3), it_("дизайн ва графикаи компютерӣ", 151, 448, 134),
    it_("Донишгоҳи давлатии тиҷорати Тоҷикистон", 293, 448, 186), it_("Душанбе", 550, 448, 39), it_("рӯзона", 615, 448, 29), it_("пулакӣ (6950)", 662, 448, 59),
    it_("тоҷикӣ", 731, 448, 30), it_("20", 779, 448, 10),
  ]),
  // Две строки в ячейке вуза и языка — по центру строки таблицы.
  ...row("2", 430, [
    it_("131030408", 72, 430, 45), it_("-", 119, 430, 3), it_("WEB", 125, 430, 22), it_("-", 148, 430, 3), it_("дизайн ва графикаи компютерӣ", 151, 430, 134),
    it_("Донишгоҳи давлатии Хуҷанд ба номи академик", 293, 435, 200), it_("Бобоҷон Ғафуров", 293, 424, 72), it_("Хуҷанд", 550, 430, 32), it_("рӯзона", 615, 430, 29),
    it_("ройгон", 662, 430, 30), it_("тоҷикӣ,", 731, 436, 33), it_("русӣ", 731, 424, 20), it_("5", 779, 430, 5),
  ]),
  // Пометка «(ИЭваММ)» приподнята, у суммы — надстрочная сноска «3».
  ...row("3", 405, [
    it_("1690101", 72, 405, 35), it_("-", 109, 405, 3), it_("Меъморӣ", 115, 405, 40), it_("(ИЭваММ)", 158, 409, 31),
    it_("Донишгоҳи байналмилалии сайёҳӣ ва соҳибкории Тоҷикистон", 293, 405, 240), it_("Душанбе", 550, 405, 39), it_("фосилавӣ", 615, 405, 41),
    it_("пулакӣ (2917)", 662, 405, 59), it_("3", 722, 409, 4), it_("тоҷикӣ", 731, 405, 30), it_("25", 779, 405, 10),
  ]),
  it_("Эзоҳ:", 78, 65), it_("Таъкид менамоем, ки тағйирёбии маблағи таҳсил…", 107, 65, 300),
];

describe("план приёма НЦТ (PDF)", () => {
  it("раздел по заголовку", () => {
    expect(tjSectionOf([it_("ФЕҲРИСТИ КОМБИНАТСИЯҲОИ ИХТИСОСҲОИ МУАССИСАҲОИ ТАҲСИЛОТИ ОЛИИ КАСБӢ ВА", 77, 528), it_("НАҚШАИ ҚАБУЛИ", 656, 528)])).toBe("he");
    expect(tjSectionOf([it_("ТАҲСИЛОТИ МИЁНАИ КАСБӢ ВА НАҚШАИ ҚАБУЛИ", 77, 528)])).toBe("sve");
    expect(tjSectionOf([it_("ФЕҲРИСТИ МУАССИСАҲОИ ТАЪЛИМИИ ТАҲСИЛОТИ ОЛИИ КАСБӢ", 77, 528)])).toBe("list");
    expect(tjSectionOf([it_("МУНДАРИҶА", 400, 528)])).toBe("toc");
    expect(tjSectionOf(page)).toBeNull();
  });

  it("строки ячейки распределяются по центру строк таблицы", () => {
    // Ячейка из трёх строк у первой строки таблицы и из одной — у второй: середина между ID неоднозначна, центр блока — нет.
    const lines = [111.5, 100, 88.5, 77].map((y, i) => ({ y, text: `L${i}` }));
    expect(assignLines(lines, [100, 77])).toEqual([["L0", "L1", "L2"], ["L3"]]);
    expect(assignLines([{ y: 77, text: "x" }], [100, 77])).toEqual([[], ["x"]]);
  });

  it("страница → строки плана", () => {
    const problems: string[] = [];
    const rows = tjPageRows(page, problems);
    expect(problems).toEqual([]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ id: 1, code: "131030408", specialty: "WEB-дизайн ва графикаи компютерӣ", institution: "Донишгоҳи давлатии тиҷорати Тоҷикистон", city: "Душанбе", form: "очная", paid: true, fees: [6950], languages: ["tg"], quota: 20 });
    expect(rows[1]).toMatchObject({ institution: "Донишгоҳи давлатии Хуҷанд ба номи академик Бобоҷон Ғафуров", paid: false, fees: [], languages: ["tg", "ru"], quota: 5 });
    expect(rows[2]).toMatchObject({ code: "1690101", specialty: "Меъморӣ", exam: "creative", form: "дистанционная", fees: [2917], footnote: "3", quota: 25 });
    expect(tjPageRows(header)).toEqual([]);
  });

  it("сноски документа", () => {
    const legend = [
      it_("ИҚҚАТ", 91, 341), it_("Г.1", 68, 211, 15), it_("1", 68, 176, 4), it_("Ба маблағи мазкур ҳамчунин арзиши хобгоҳ ва хӯрок дохил мешавад.", 73, 171.5, 300),
      it_("3", 68, 128, 4), it_("Маблағи шартномаи таҳсил бе назардошти пардохти андозҳои ҳатмӣ нишон дода шудааст.", 73, 120, 400),
      it_("Эзоҳ:", 78, 65),
    ];
    expect(tjFootnotes(legend)).toEqual({
      "1": "Ба маблағи мазкур ҳамчунин арзиши хобгоҳ ва хӯрок дохил мешавад.",
      "3": "Маблағи шартномаи таҳсил бе назардошти пардохти андозҳои ҳатмӣ нишон дода шудааст.",
    });
    expect(tjFootnotes(page)).toEqual({});
  });

  it("строки → программы: бюджет и платные места вместе, повтор в другой группе не суммируется", () => {
    const base: Omit<TjRow, "id" | "paid" | "fees" | "quota" | "footnote" | "group"> = {
      code: "1690101", specialty: "Меъморӣ", institution: "Донишгоҳи техникии Тоҷикистон", city: "Душанбе", form: "очная", languages: ["ru", "tg"], exam: "creative",
    };
    const rows: TjRow[] = [
      { ...base, id: 18, paid: false, fees: [], quota: 8, footnote: null, group: "g1" },
      { ...base, id: 15, paid: true, fees: [7235], quota: 67, footnote: "3", group: "g1" },
      { ...base, id: 2050, paid: true, fees: [7235], quota: 67, footnote: "1", group: "g3" },
    ];
    const [p, ...rest] = tjPrograms(rows, 2026, { g1: { "3": "Без налогов." } });
    expect(rest).toHaveLength(0);
    expect(p.instKey).toBe(tjInstKey("Донишгоҳи техникии Тоҷикистон"));
    expect(p.row).toMatchObject({ languages: ["tg", "ru"], tuition_min: 7235, currency: "TJS", field: "g1", academic_year: "2026/27", degree_level: "bachelor", study_mode: "очная" });
    expect(p.row.extra).toMatchObject({ quota_grant: 8, quota_contract: 67, quota_total: 75, fee_note_tg: "Без налогов." });
    expect(p.row.external_key).toMatch(/^tj_ntc:2026:1690101:/);
  });
});
