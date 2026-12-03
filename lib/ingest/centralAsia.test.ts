import { describe, expect, it } from "vitest";
import {
  academicYear, cleanOrgName, coreName, epvoPassportProgs, epvoProgram, epvoRegEntry, excelDate, kgLevel, kgPlanFor, kgProgram, kzCity,
  kzLanguagesText, kzLevel, kzProgramName, nobdRecord, type KgPlan, type KgSpec,
} from "./centralAsia";

describe("названия вузов", () => {
  it("убирает форму собственности, кавычки и ведомство", () => {
    expect(cleanOrgName('НАО "Медицинский университет Астана"')).toBe("Медицинский университет Астана");
    expect(cleanOrgName('Некоммерческое акционерное общество "Евразийский национальный университет имени Л.Н.Гумилева"')).toBe("Евразийский национальный университет имени Л.Н.Гумилева");
    expect(cleanOrgName("Казахский национальный университет искусств Министерства культуры и спорта Республики Казахстан")).toBe("Казахский национальный университет искусств");
    expect(cleanOrgName('"Шәкәрім атындағы университет" КЕ АҚ')).toBe("Шәкәрім атындағы университет");
    expect(cleanOrgName("Narxoz University NPJSC")).toBe("Narxoz University");
    expect(cleanOrgName("Чао университет")).toBe("Чао университет");
  });
  it("ядро названия: без «имени …», «ба номи …», «… атындағы» и слова «государственный»", () => {
    expect(coreName("Донишгоҳи давлатии Хуҷанд ба номи академик Бобоҷон Ғафуров")).toBe(coreName("Донишгоҳи давлатии Хуҷанд ба номи академик Б. Ғафуров"));
    expect(coreName("Западно-Казахстанский государственный медицинский университет имени Марата Оспанова")).toBe("западно казахстанскии медицинскии университет");
    expect(coreName("Әл-Фараби атындағы Қазақ ұлттық университеті")).toBe("қазақ ұлттық университеті");
  });
});

describe("НОБД", () => {
  it("строка набора → вуз", () => {
    const r = nobdRecord({
      EDUCATION_CENTER_ID: "23150", FULLNAME_RU: 'НАО "Кокшетауский университет им. Ш.Уалиханова"', SHORTNAME_RU: 'НАО "КУ им. Ш.Уалиханова"',
      FULLNAME_KZ: "", SHORTNAME_KZ: "", WEB_ADDRESS: "www.Shokan.edu.kz", AREA_NAME: "г.Кокшетау", REGION_NAME: "Акмолинская область",
      ESTABLISH_DATE: "1996-05-07 00:00:00", SDU_LOAD_IN_DT: "45551.74532407407",
    });
    expect(r).toMatchObject({ id: "23150", host: "shokan.edu.kz", city: "Кокшетау", founded: 1996, asOf: "2024-09-16", nameKk: null });
    expect(nobdRecord({ education_center_id: "1", fullname_ru: "" })).toBeNull();
  });
  it("даты и города", () => {
    expect(excelDate("45551.7")).toBe("2024-09-16");
    expect(excelDate("2024-09-16 17:53:16")).toBe("2024-09-16");
    expect(excelDate("abc")).toBeNull();
    expect(kzCity("Медеуский район", "г.Алматы")).toBe("Алматы");
    expect(kzCity("район Сарыарка", "Акмолинская область")).toBeNull();
  });
});

describe("ЕПВО", () => {
  it("код программы, в том числе с кириллическими буквами", () => {
    expect(kzProgramName("6В10103 Общая медицина")).toEqual({ code: "6B10103", name: "Общая медицина" });
    expect(kzProgramName('7R01106 "Кардиология (взрослая, детская)"')).toEqual({ code: "7R01106", name: "Кардиология (взрослая, детская)" });
    expect(kzProgramName("Без кода")).toEqual({ code: null, name: "Без кода" });
    expect(kzLevel("6B06101")).toBe("bachelor");
    expect(kzLevel("7M01104")).toBe("master");
    expect(kzLevel("8D06100")).toBe("phd");
    expect(kzLevel("7R01106")).toBe("other");
    expect(kzLevel(null)).toBeNull();
  });

  const dto = {
    id: 78332, registrationNumber: "6B06100123", universityId: 153, eduProgramNameRu: "6B06101 Информационные системы", eduProgramNameKz: "6B06101 Ақпараттық жүйелер",
    eduProgramNameEn: "6B06101 Information Systems", trainingPeriod: ["4"], creditsCount: 240, academicDegree: 1, hasAccreditation: true, distinctType: "DDOP",
    universityPartner: { nameRu: "Российский университет дружбы народов" }, groupEduProgram: 1883, eduType: "1", appStatus: "UPDATED",
    senderToOperator: { lastName: "Иванов", firstName: "Иван" },
  };

  it("запись реестра → только поля программы", () => {
    const e = epvoRegEntry(dto)!;
    expect(e).toMatchObject({ regNo: "6B06100123", univId: 153, code: "6B06101", nameRu: "Информационные системы", years: 4, distinct: "DDOP", excluded: false });
    expect(JSON.stringify(e)).not.toContain("Иванов");
    expect(epvoRegEntry({ ...dto, appStatus: "EXCLUDED" })!.excluded).toBe(true);
    expect(epvoRegEntry({ ...dto, registrationNumber: "" })).toBeNull();
  });

  it("программа каталога: языки, стоимость из паспорта, ГОП", () => {
    const e = epvoRegEntry(dto)!;
    const pass = epvoPassportProgs({ eduPrograms: [{ name: { ru: "6B06101 Информационные системы" }, cost: 880000, accredited: true }, { name: { ru: "мусор" }, cost: 1 }] });
    expect(pass.size).toBe(1);
    const p = epvoProgram(e, { id: 153, nameRu: "Университет", nameKk: null, nameEn: null }, ["en", "kk", "ru"], pass.get("6B06101"), { code: "B057", nameRu: "Информационные технологии" }, 2026)!;
    expect(p.instKey).toBe("153");
    expect(p.row).toMatchObject({
      external_key: "epvo:6B06100123", degree_level: "bachelor", languages: ["kk", "ru", "en"], duration_months: 48, tuition_min: 880000, currency: "KZT",
      field: "B057 Информационные технологии", academic_year: "2026/27",
    });
    expect(p.row.extra).toMatchObject({ program_type: "двудипломная программа", partner_university: "Российский университет дружбы народов", accredited: true });
    expect(epvoProgram({ ...e, excluded: true }, { id: 153, nameRu: "У", nameKk: null, nameEn: null }, [], undefined, undefined, 2026)).toBeNull();
    expect(epvoProgram({ ...e, code: "7R01106" }, { id: 153, nameRu: "У", nameKk: null, nameEn: null }, [], undefined, undefined, 2026)).toBeNull();
  });

  it("языки обучения вуза", () => {
    expect(kzLanguagesText("казахский, английский, русский, multilingual", null)).toBe("казахский, английский, русский, полиязычное");
    expect(kzLanguagesText(null, { "1": 10, "2": 50, "3": 0 })).toBe("казахский, русский");
    expect(kzLanguagesText(null, null)).toBeNull();
  });
});

describe("EduGate", () => {
  const spec: KgSpec = {
    id_faculty: 399, faculty: "Лечебное дело", id_direction: 2137, direction_cipher: "560001", direction: "Лечебное дело (5 лет)", specialty: "Лечебное дело 5 лет",
    learning: "Очное", control_type: "Тестирование", bk: "Контракт", el: "Английский", plan: 800, smeta_education: 0, smeta_near_abroad: 306100, smeta_far_abroad: 330000, kol: "714",
  };
  const plans: KgPlan[] = [
    { id_plan: 8516, id_university: 47, id_faculty: 399, id_specialty: 7118, specialty: "Лечебное  дело 5 лет", specialty_en: "General medicine 5 year", faculty_en: null, kol_plan: 800, total: 711 },
    { id_plan: 8517, id_university: 47, id_faculty: 399, id_specialty: 7119, specialty: "Лечебное дело 6 лет", specialty_en: null, faculty_en: null, kol_plan: 600, total: 43 },
  ];

  it("уровень и форма обучения", () => {
    expect(kgLevel("Очная бакалавр", "Экономика", "580100")).toEqual({ level: "bachelor", mode: "очная" });
    expect(kgLevel("Заочное магистратура", "Экономика", "580100")).toEqual({ level: "master", mode: "заочная / дистанционная" });
    expect(kgLevel("Ординатура", "Хирургия", "560001")?.level).toBe("other");
    expect(kgLevel("Очное", "Подготовительный факультет", "120000")?.level).toBe("foundation");
    expect(kgLevel("Очное", "Курсы русского языка", "000000")).toBeNull();
    expect(kgLevel("Очное", "Лечебное дело", "560001")).toEqual({ level: "bachelor", mode: "очная" });
  });

  it("план приёма по факультету и названию; программа с суммой для СНГ", () => {
    const plan = kgPlanFor(spec, 47, plans);
    expect(plan?.id_plan).toBe(8516);
    const p = kgProgram(spec, { id: 47, name: "Азиатский международный университет", host: "aiu.kg" }, plan, 2026)!;
    expect(p.row).toMatchObject({
      external_key: "kg_edugate:2026:8516", languages: ["en"], tuition_min: 306100, currency: "KGS", academic_year: "2026/27", study_mode: "очная", degree_level: "bachelor",
    });
    expect(p.row.extra).toMatchObject({ quota_contract: 800, quota_total: 800, applicants: 711, fee_far_abroad: 330000, name_en: "General medicine 5 year" });
    expect(p.row.extra.fee_local).toBeNull();
    const noPlan = kgProgram({ ...spec, smeta_near_abroad: 0 }, { id: 47, name: "У", host: null }, null, 2026)!;
    expect(noPlan.row.tuition_min).toBeNull();
    expect(noPlan.row.external_key.startsWith("kg_edugate:2026:47-399-2137-")).toBe(true);
    expect(noPlan.row.extra.applicants).toBe(714);
  });

  it("год приёма", () => expect(academicYear(2026)).toBe("2026/27"));
});
