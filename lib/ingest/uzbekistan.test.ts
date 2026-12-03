import { describe, expect, it } from "vitest";
import {
  cellNumber, cityOf, crosswalkUzbmb, htmlText, institutionType, parentKey, parseHemisList, parseJdpuScores, parseUzbmbList, parseUzbmbPage,
  passportFacts, tokenSimilarity, uzbmbForm, uzbmbInstitutionFacts, uzbmbLanguage, uzbmbNames, uzbmbProgram, uzCoreKey, uzKey, type HemisUni, type UzbmbUni,
} from "./uzbekistan";
import { factProblems } from "./factDraft";

// Карточка направления — как на my.uzbmb.uz (сокращено, разметка та же).
const card = (o: { key: string; name: string; form: string; lang: string; fee?: string; grant?: string; f1: string; f2: string; grantScores?: [string, string][]; scores?: [string, string][] }) => `<div class="card_box" data-key="${o.key}"><div class="accordion-item " id="search_box_dir">
    <h2 class="accordion-header" id="heading${o.key}">
        <button class="accordion-button collapsed" type="button">
            <div>
                <div>${o.name}</div>
                <div>
                    <span>${o.form}</span>
                    <span>${o.lang}</span>
                </div>
            </div>
        </button>
    </h2>
    <div id="collapse${o.key}" class="accordion-collapse collapse">
        <div class="accordion-body">
            <div class="d-grid gap-2">
                <div class="bd-accordion-table-header">
                    <div class="col">Kontrakt miqdori</div>
                    <div class="col"><div>Grand</div></div>
                    <div class="col">Kontrakt soni</div>
                    <div class="col">Fan 1</div>
                    <div class="col">Fan 2</div>
                </div>
                <div class="bd-accordion-table-body">
                    <div class="col">
                        <span>Kontrakt miqdori</span>${o.fee ?? "-"}                    </div>
                    <div class="col">
                        ${o.grant ?? `<span> <a href="">Grand soni</a></span>
                            <!--                                <a href="/info/default/grand-detail?id=--><!--"-->
<!--                                    class="text-primary">Grand-->
<!--                                ko'rish</a>-->
                            -`}
                    </div>
                    <div class="col"><span>Kontrakt soni</span>-</div>
                    <div class="col"><span>Fan 1</span>${o.f1}</div>
                    <div class="col"><span>Fan 2</span>${o.f2}</div>
                </div>
            </div>
            ${o.scores ? `<div class="d-grid gap-2 mt-1">
                    <div class="bd-accordion-table-header">
                        <div>O'tish bali</div>${o.scores.map(([y]) => `<div>${y}</div>`).join("")}
                    </div>
                    <div class="bd-accordion-table-body d-none">
                        <div><span>O'tish bali</span>Grand</div>${(o.grantScores ?? o.scores.map(([y]) => [y, "0"] as [string, string])).map(([y, v]) => `
                            <div>
                                <span>${y}</span>
                                ${v}                            </div>`).join("")}
                    </div>
                    <div class="bd-accordion-table-body">
                        <div><span>O'tish bali</span>Kontrakt</div>${o.scores.map(([y, v]) => `
                            <div>
                                <span>${y}</span>
                                ${v}                            </div>`).join("")}
                    </div>
                </div>` : ""}
        </div>
    </div>
</div></div>
`;

const page = (cards: string, next = true) => `<h1>Andijon davlat universiteti</h1>
<div class="bd-about-university-contact">
    <span>Telefon raqam:&nbsp;742238814</span>
    <span>Pochta manzil:&nbsp;info@example.uz</span>
    <span>Web sayt:&nbsp;https://adu.uz</span>
    <span>
         O'zbekiston Respublikasi, Andijon shahar, Universitet ko'chasi 129-uy                        </span>
</div>
${cards}
<ul id="page-id" class="pagination"><li class="page-item page-prev disabled"><span><</span></li>
<li class="page-item page-next${next ? "" : " disabled"}"><a class="page-link" href="?page=2">></a></li></ul>`;

describe("Узбекистан: общие функции", () => {
  it("ключ названия убирает разные апострофы и опечатки", () => {
    expect(uzKey("O‘zbekiston Milliy universiteti")).toBe(uzKey("Oʻzbekiston milliy universiteti"));
    expect(uzKey("Navoiy davlat univeristeti")).toBe(uzKey("Navoiy davlat universiteti"));
    expect(uzKey("Turon universitet Andijon filliali")).toBe("turon universiteti andijon filiali");
    expect(uzKey("OXUS Universiteti")).toBe(uzKey("Oxus University"));
    expect(uzKey("TMC INSTITUTE")).toBe(uzKey("TMC instituti"));
    expect(uzCoreKey("Mirzo Ulug‘bek nomidagi O‘zbekiston Milliy universiteti")).toBe("ozbekiston milliy universiteti");
    expect(tokenSimilarity("aa bb cc", "bb cc dd")).toBeCloseTo(0.5);
  });

  it("числа из ячеек и текст из HTML", () => {
    expect(cellNumber("127.60")).toBe(127.6);
    expect(cellNumber("28 500 000")).toBe(28500000);
    expect(cellNumber("-")).toBeNull();
    expect(cellNumber("Mavjud emas")).toBeNull();
    expect(htmlText("<span>Web sayt:&nbsp;x</span><!-- c -->")).toBe("Web sayt: x");
  });

  it("город из адреса и района HEMIS", () => {
    expect(cityOf("O'zbekiston Respublikasi, Andijon shahar, Universitet ko'chasi 129-uy")).toBe("Andijan");
    expect(cityOf("Toshkent sh., Yunusobod t-ni, Qoraqamish k-si, 2A-uy.")).toBe("Tashkent");
    expect(cityOf("Chirchiq shahri")).toBe("Chirchiq");
    expect(cityOf("Yakkasaroy tumani", "Toshkent shahri")).toBe("Tashkent");
    expect(cityOf("Qibray tumani", "Toshkent viloyati")).toBeNull();
  });

  it("язык и форма обучения", () => {
    expect(uzbmbLanguage("O‘zbekcha")).toBe("uz");
    expect(uzbmbLanguage("Ruscha")).toBe("ru");
    expect(uzbmbLanguage("Qoraqalpoqcha")).toBe("kaa");
    expect(uzbmbLanguage("Qirg'izcha")).toBe("ky");
    expect(uzbmbLanguage("Ingliz tili")).toBe("en");
    expect(uzbmbLanguage("Turkmancha")).toBe("tk");
    expect(uzbmbLanguage("Esperanto")).toBeNull();
    expect(uzbmbForm("Kunduzgi")).toEqual({ mode: "очная", level: "bachelor" });
    expect(uzbmbForm("Sirtqi").mode).toBe("заочная");
    expect(uzbmbForm("Magistratura").level).toBe("master");
  });
});

describe("my.uzbmb.uz", () => {
  it("список вузов: регион по вкладке, форма собственности по значку", () => {
    const html = `<div class="swiper-slide bd-tab-key-swiper" data-id="bd-university-tab1703" role="group">
                        Andijon viloyati                    </div>
      <div class="swiper-slide" data-id="bd-university-tab1726" role="group">Toshkent shahri</div>
      <div class="bd-university-tab-content "
             data-id="bd-university-tab1703">
            <div><a href="/university-about-direction/301" class=""><div class=""><span><img src="/icons/view.svg" alt="">
                            49635                            </span><span>
                                Andijon davlat universiteti                            </span>
                            <span class="position-absolute"><small class="badge badge-success bg-success">Davlat</small></span></div></a></div></div>
      <div class="bd-university-tab-content "
             data-id="bd-university-tab1726">
            <div><a href="/university-about-direction/674" class=""><div class=""><span><img src="/icons/view.svg" alt=""> 10 </span><span>Central Asian University (CAU)</span>
                            <span class="position-absolute"><small class="badge">Nodavlat</small></span></div></a></div></div>`;
    expect(parseUzbmbList(html)).toEqual([
      { id: "301", region: "Andijon viloyati", name: "Andijon davlat universiteti", ownership: "Davlat" },
      { id: "674", region: "Toshkent shahri", name: "Central Asian University (CAU)", ownership: "Nodavlat" },
    ]);
  });

  it("страница вуза: сайт, адрес, направления с баллами по годам; скрытый балл по гранту (0) не берём", () => {
    const p = parseUzbmbPage(page(
      card({ key: "13866", name: "Amaliy matematika", form: "Kunduzgi", lang: "O‘zbekcha", f1: "Matematika", f2: "Fizika", scores: [["2025", "66.30"], ["2024", "99.80"], ["2023", "107.90"]] })
      + card({ key: "6000", name: "Arxitektura (turlari bo‘yicha)", form: "Kechki", lang: "Ruscha", fee: "16000000", grant: "Mavjud emas", f1: "Matematika", f2: "Fizika" }),
    ));
    expect(p.website).toBe("https://adu.uz");
    expect(p.address).toContain("Andijon shahar");
    expect(p.hasNext).toBe(true);
    expect(p.cards).toHaveLength(2);
    expect(p.cards[0]).toMatchObject({
      key: "13866", name: "Amaliy matematika", form: "Kunduzgi", lang: "O‘zbekcha", fee: null, grantAvailable: true, grantCount: null, subjects: ["Matematika", "Fizika"],
      scores: [{ year: 2025, grant: null, contract: 66.3 }, { year: 2024, grant: null, contract: 99.8 }, { year: 2023, grant: null, contract: 107.9 }],
    });
    expect(p.cards[1]).toMatchObject({ fee: 16000000, grantAvailable: false, scores: [] });
    expect(parseUzbmbPage(page("", false)).hasNext).toBe(false);
  });

  it("балл по гранту пишем, только если сайт его показывает", () => {
    const p = parseUzbmbPage(page(card({ key: "1", name: "Tarix", form: "Kunduzgi", lang: "O‘zbekcha", f1: "Tarix", f2: "Matematika", scores: [["2025", "80"]], grantScores: [["2025", "150.5"]] })));
    expect(p.cards[0].scores).toEqual([{ year: 2025, grant: 150.5, contract: 80 }]);
  });

  it("русские названия по data-key", () => {
    const m = uzbmbNames(page(card({ key: "7166", name: "Архитектура и дизайн", form: "Очная", lang: "Английский", f1: "Математика", f2: "Иностранный язык" })));
    expect(m.get("7166")).toBe("Архитектура и дизайн");
  });

  it("направление → программа каталога", () => {
    const p = parseUzbmbPage(page(
      card({ key: "13866", name: "Amaliy matematika", form: "Kunduzgi", lang: "O‘zbekcha", f1: "Matematika", f2: "Fizika", scores: [["2025", "66.30"], ["2024", "99.80"]] })
      + card({ key: "7166", name: "Arxitektura va dizayn", form: "Kunduzgi", lang: "Ingliz tili", fee: "81000000", f1: "Matematika", f2: "Chet tili" })
      + card({ key: "13885", name: "Adaptiv jismoniy tarbiya va sport", form: "Kunduzgi", lang: "O‘zbekcha", f1: "Kasbiy ijodiy imtihon", f2: "Kasbiy ijodiy imtihon", scores: [["2025", "127.60"]] }),
    ));
    const uni = { id: "301", region: "Andijon viloyati", name: "Andijon davlat universiteti", ownership: "Davlat", website: "https://adu.uz", address: null, city: "Andijan" };
    const a = uzbmbProgram(p.cards[0], uni, "Прикладная математика", "2026-12-03")!;
    expect(a.instKey).toBe("301");
    expect(a.host).toBe("adu.uz");
    expect(a.row).toMatchObject({
      external_key: "uzbmb_otm:13866", source_id: "uzbmb_otm", country_code: "UZ", city: "Andijan", name: "Amaliy matematika", degree_level: "bachelor",
      languages: ["uz"], study_mode: "очная", official_url: "https://my.uzbmb.uz/university-about-direction/301", tuition_min: null, currency: null, academic_year: "2025/26",
    });
    expect(a.row.extra).toMatchObject({ session: 2025, passing_score_contract: 66.3, name_ru: "Прикладная математика", exam_subjects: ["Matematika", "Fizika"] });
    expect(a.row.extra.passing_score_grant).toBeUndefined();
    const b = uzbmbProgram(p.cards[1], { ...uni, ownership: "Nodavlat" }, null, "2026-12-03")!;
    expect(b.row).toMatchObject({ tuition_min: 81000000, tuition_max: 81000000, currency: "UZS", languages: ["en"], academic_year: null });
    expect(b.row.extra.passing_score_contract).toBeUndefined();
    expect(uzbmbProgram(p.cards[2], uni, null, "2026-12-03")!.row.extra.creative_exam).toBe(true);
  });

  it("факты вуза: число направлений, самый низкий балл очной формы, диапазон контракта, языки", () => {
    const p = parseUzbmbPage(page(
      card({ key: "1", name: "Amaliy matematika", form: "Kunduzgi", lang: "O‘zbekcha", f1: "M", f2: "F", scores: [["2025", "66.30"], ["2024", "99.80"]] })
      + card({ key: "2", name: "Amaliy matematika", form: "Kunduzgi", lang: "Ruscha", f1: "M", f2: "F", scores: [["2025", "70"]] })
      + card({ key: "3", name: "Bank ishi", form: "Sirtqi", lang: "O‘zbekcha", f1: "M", f2: "C", scores: [["2025", "56.7"]] })
      + card({ key: "4", name: "Iqtisodiyot", form: "Kunduzgi", lang: "Ingliz tili", fee: "18000000", f1: "M", f2: "C" })
      + card({ key: "5", name: "Iqtisodiyot", form: "Kechki", lang: "Ingliz tili", fee: "16000000", f1: "M", f2: "C" }),
    ));
    const f = uzbmbInstitutionFacts(p.cards, { id: "301" }, "2026-12-03");
    const by = Object.fromEntries(f.map((x) => [x.field, x]));
    expect(by.programs_count.value).toBe(3);
    expect(by.passing_score_min.value).toBe("66,3 балла ДТМ (контракт, очная форма, приём 2025)");
    expect(by.contract_fee).toMatchObject({ value: { min: 16000000, max: 18000000 }, unit: "UZS" });
    expect(by.language_of_instruction.value).toBe("узбекский, русский, английский");
    for (const x of f) expect(factProblems(x)).toEqual([]);
  });
});

describe("stat.edu.uz (HEMIS)", () => {
  const passport = {
    generalInfo: { code: "421", name: "Toshkent Xalqaro Vestminster Universiteti", universityType: "Universitet", ownership: "Xorijiy", universityUrl: null, rectorFullName: "X" },
    nqaae: { accreditationStatus: "ACCREDITED", accreditationStatusText: "Akkreditatsiyadan o‘tgan", establishedYear: 2002, certificateNumber: "A-0001", certificateValidUntil: "2029-06-01" },
    students: { totalCount: 7408, foreignCount: 173 },
    studentsByEducationType: [{ name: "Bakalavr", count: 6367 }, { name: "Magistr", count: 1041 }],
    teachers: { totalCount: 52 },
  };

  it("список вузов", () => {
    expect(parseHemisList([{ code: "301", name: " Andijon  davlat universiteti", tin: "202217655", ownership: "Davlat", district: "Andijon shahri", region: "Andijon viloyati" }, { code: "", name: "x" }]))
      .toEqual([{ code: "301", name: "Andijon davlat universiteti", tin: "202217655", ownership: "Davlat", district: "Andijon shahri", region: "Andijon viloyati" }]);
    expect(parseHemisList({})).toEqual([]);
  });

  it("паспорт → факты без персональных данных", () => {
    const f = passportFacts(passport, "421", "2026-12-03");
    const by = Object.fromEntries(f.map((x) => [x.field, x.value]));
    expect(by).toMatchObject({
      students_total: 7408, students_undergrad: 6367, students_intl: 173, staff_academic: 52, institution_type: "Университет, иностранный (филиал или совместный вуз)", founded: 2002,
    });
    expect(by.intl_share).toBeCloseTo(173 / 7408, 3);
    expect(String(by.qa_result)).toContain("A-0001");
    expect(JSON.stringify(f)).not.toContain("rector");
    for (const x of f) expect(factProblems(x)).toEqual([]);
    expect(f[0].source_url).toBe("https://stat.edu.uz/higher-edu/universities/421/passport");
    expect(passportFacts(null, "1", "2026-12-03")).toEqual([]);
    expect(institutionType("Institut", "Nodavlat")).toBe("Институт, негосударственный");
  });
});

describe("сопоставление агентства и HEMIS", () => {
  const H = (code: string, name: string, region: string): HemisUni => ({ code, name, tin: null, ownership: "Davlat", district: null, region });
  const U = (id: string, name: string, region: string): UzbmbUni => ({ id, name, region, ownership: "Davlat" });
  const hemis = [
    H("314", "Mirzo Ulug‘bek nomidagi O‘zbekiston Milliy universiteti", "Toshkent shahri"),
    H("401", "O‘zbekiston Milliy universiteti Jizzax filiali", "Jizzax viloyati"),
    H("437", "Navoiy davlat universiteti", "Navoiy viloyati"),
    H("346", "Berdaq nomidagi Qoraqalpoq davlat universiteti", "Qoraqalpog‘iston Resp."),
    H("327", "Toshkent moliya instituti", "Toshkent shahri"),
  ];

  it("название, «nomidagi», опечатка, факультет → головной вуз", () => {
    const cw = crosswalkUzbmb([
      U("314", "O‘zbekiston Milliy universiteti", "Toshkent shahri"),
      U("401", "Oʻzbekiston Milliy universiteti Jizzax filiali", "Jizzax viloyati"),
      U("437", "Navoiy davlat univeristeti", "Navoiy viloyati"),
      U("346", "Qoraqalpoq davlat universiteti", "Qoraqalpog‘iston Respublikasi"),
      U("423", "Toshkent moliya instituti Andijon fakulteti", "Andijon viloyati"),
      U("999", "Mutlaqo boshqa institut", "Navoiy viloyati"),
    ], hemis);
    expect(cw.get("314")).toEqual({ code: "314", by: "core" });
    expect(cw.get("401")).toEqual({ code: "401", by: "name" });
    expect(cw.get("437")).toEqual({ code: "437", by: "name" });
    expect(cw.get("346")).toEqual({ code: "346", by: "core" });
    expect(cw.get("423")).toEqual({ code: "327", by: "parent" });
    expect(cw.has("999")).toBe(false);
    // Тот же код в том же регионе после переименования; другой регион — не совпадение.
    const renamed = crosswalkUzbmb([U("313", "Samarqand davlat arxitektura-qurilish universiteti", "Samarqand viloyati"), U("327", "Boshqa nom instituti", "Andijon viloyati")],
      [H("313", "Samarqand davlat texnika universiteti", "Samarqand viloyati"), ...hemis]);
    expect(renamed.get("313")).toEqual({ code: "313", by: "code" });
    expect(renamed.has("327")).toBe(false);
    // Ручная таблица важнее; parent — программы головного вуза.
    const manual = crosswalkUzbmb([U("555", "Cyber University", "Toshkent viloyati"), U("675", "Toshkent iqtisodiyot va texnologiyalar universiteti Namangan manzili", "Namangan viloyati")],
      [H("546", "“Cyber university” davlat universiteti", "Toshkent viloyati"), H("433", "Toshkent iqtisodiyot va texnologiyalari universiteti", "Toshkent shahri")],
      { "555": { code: "546" }, "675": { code: "433", parent: true }, "1": { code: "nope" } });
    expect(manual.get("555")).toEqual({ code: "546", by: "manual" });
    expect(manual.get("675")).toEqual({ code: "433", by: "parent" });
    expect(parentKey("Samarqand davlat chet tillar instituti Payariq \"Xorijiy tillar\" fakulʼteti")).toBe("samarqand davlat chet tillar instituti");
    expect(parentKey("Andijon davlat universiteti")).toBeNull();
  });
});

describe("jdpu.uz", () => {
  it("таблица проходных баллов: строки языков продолжают направление, заголовки меняют форму", () => {
    const html = `<table><tr><th>#</th><th>Shifri</th><th>Ta’lim yo‘nalishi (Bakalavriat)</th><th>Ta’lim tili</th><th>Ajratilgan kvota</th><th>O‘tish bali</th></tr>
      <tr><td colspan="6">Kunduzgi</td></tr>
      <tr><td rowspan="2">1</td><td rowspan="2">60110200</td><td rowspan="2">Maktabgacha ta’lim</td><td>o‘zbek</td><td>75</td><td>93.7</td></tr>
      <tr><td>rus</td><td>25</td><td>60.1</td></tr>
      <tr><td>2</td><td>60540100</td><td>Matematika</td><td>o‘zbek</td><td>100</td><td>83.1</td></tr>
      <tr><td colspan="6">Sirtqi</td></tr>
      <tr><td>1</td><td>60110400</td><td>Boshlang‘ich ta’lim</td><td>o‘zbek</td><td>100</td><td>56.7</td></tr></table>`;
    expect(parseJdpuScores(html)).toEqual([
      { code: "60110200", name: "Maktabgacha ta’lim", form: "Kunduzgi", lang: "o‘zbek", quota: 75, score: 93.7 },
      { code: "60110200", name: "Maktabgacha ta’lim", form: "Kunduzgi", lang: "rus", quota: 25, score: 60.1 },
      { code: "60540100", name: "Matematika", form: "Kunduzgi", lang: "o‘zbek", quota: 100, score: 83.1 },
      { code: "60110400", name: "Boshlang‘ich ta’lim", form: "Sirtqi", lang: "o‘zbek", quota: 100, score: 56.7 },
    ]);
  });
});
