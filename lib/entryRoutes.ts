// Путь на бакалавриат из Узбекистана по странам: что даёт аттестат за 11 классов, что нужно добрать
// (foundation, Studienkolleg, год вуза), какие шаги и сроки. Только из официальных источников
// (исследование UniHelper, декабрь 2026; факты с цитатами — data/knowledge). Метку подбора ставит lib/scoring/fit.ts,
// здесь — правило, причина и шаги. Изменение правил — с тестом (lib/entryRoutes.test.ts).

export type EntryNeed = "direct" | "foundation" | "uni_year" | "check";

export interface RouteStep {
  id: string;
  title: string;
  /** Только пока у ученика нет нужного года вуза (путь «после 11 классов»). */
  forSchool?: boolean;
  /** За сколько месяцев до срока подачи страны (отрицательное — после подачи). */
  monthsBefore: number;
}

/** Кто поступает: класс/курс, школьный документ, законченные курсы вуза (из анкеты). */
export interface Applicant {
  grade: number;
  schoolDoc?: "attestat" | "lyceum" | "college";
  uniYearsDone?: number;
}

export interface EntryRoute {
  country: string;
  /** Что нужно выпускнику школы (0 лет вуза). */
  need: EntryNeed;
  /** Одной строкой — для карточки программы и Юни. */
  summary: string;
  /** Потолок метки Admission Fit, пока нет нужного года вуза (null — без потолка). */
  cap: "ambitious" | "not_eligible" | null;
  capReason?: string;
  /** Сколько лет вуза снимает потолок (Германия, Норвегия — 1; Великобритания — 1–2, берём 1). */
  uniYearsToLift?: number;
  steps: RouteStep[];
  sources: string[];
  /** Отдельные правила для диплома колледжа (kasb-hunar): первое подходящее по числу курсов вуза. */
  college?: { maxYears: number; cap: "ambitious" | "not_eligible"; reason: string }[];
  collegeStep?: RouteStep;
}

const R: Record<string, EntryRoute> = {
  DE: {
    country: "DE",
    need: "foundation",
    summary:
      "Германия: два пути. 1) Аттестат или диплом лицея → Studienkolleg (≈2 семестра, на немецком; в государственных платишь только семестровый взнос 100–400 €, частные — от 3 500 € за семестр) и экзамен Feststellungsprüfung; для допуска нужен немецкий от B1 (Гамбург, TU Berlin, LMU и Саксония требуют B2) и вступительный тест по немецкому и математике в Германии; подача через вуз или uni-assist, окна у колледжей разные (KIT и LMU — до 15 июля и 15 января). 2) Успешный 1 курс вуза в Узбекистане по той же специальности → прямое поступление по профилю (решение KMK 2021). APS гражданам Узбекистана не нужен.",
    cap: "ambitious",
    capReason: "после 11 классов — только через Studienkolleg (на немецком) или 1 курс вуза по той же специальности",
    uniYearsToLift: 1,
    steps: [
      { id: "route-de-path", forSchool: true, title: "Германия: выбрать путь — Studienkolleg (нужен немецкий) или 1 курс вуза в Узбекистане по той же специальности", monthsBefore: 12 },
      { id: "route-de-german-b2", forSchool: true, title: "Германия: немецкий до B2 — минимум для Studienkolleg B1, но Гамбург, TU Berlin, LMU и Саксония требуют B2", monthsBefore: 12 },
      { id: "route-de-stk-apply", forSchool: true, title: "Германия: подать в Studienkolleg через вуз или uni-assist (обработка 4–6 недель; окна у колледжей разные — KIT и LMU до 15 июля и 15 января)", monthsBefore: 4 },
      { id: "route-de-aufnahmetest", forSchool: true, title: "Германия: подготовиться к вступительному тесту Studienkolleg — немецкий и школьная математика, сдаётся очно в Германии (нужна виза)", monthsBefore: 2 },
      { id: "route-de-notary", title: "Германия: перевод документов у узбекского нотариуса для uni-assist (подать за 8 недель до срока)", monthsBefore: 3 },
    ],
    sources: ["https://anabin2.kmk.org/filter/news/newsdetails/artikel//usbekistan.html", "https://www.uni-assist.de/en/tools/info-country-by-country/details-country/country/uz/", "https://studienkollegs.de/Bewerbungsablauf.html"],
    college: [
      { maxYears: 0, cap: "not_eligible", reason: "с дипломом колледжа в Германию — только после 1 курса вуза (тогда Studienkolleg по профилю колледжа), напрямую — после 2 курсов" },
      { maxYears: 1, cap: "ambitious", reason: "с дипломом колледжа и 1 курсом вуза — Studienkolleg только по профилю колледжа; напрямую — после 2 курсов" },
    ],
    collegeStep: { id: "route-de-college", title: "Германия (диплом колледжа): 1–2 курса вуза в Узбекистане по профилю колледжа — без них немецкий вуз недоступен", monthsBefore: 18 },
  },
  GB: {
    country: "GB",
    need: "foundation",
    summary:
      "Великобритания: с аттестатом Узбекистана вузы обычно требуют foundation year, A-level/IB или 1–2 курса вуза (Edinburgh, Birmingham, Nottingham, Exeter, QMUL); LSE аттестат не принимает, Liverpool — напрямую с SAT. Подача через UCAS: Оксфорд, Кембридж, медицина — до 15 октября, остальные — до 13 января (18:00 по UK).",
    cap: "ambitious",
    capReason: "после 11 классов вузы Великобритании обычно требуют foundation year, A-level/IB или 1–2 курса вуза",
    uniYearsToLift: 1,
    steps: [
      { id: "route-gb-foundation", forSchool: true, title: "Великобритания: выбрать foundation year, A-level/IB или путь через 1–2 курса вуза", monthsBefore: 12 },
      { id: "route-gb-tb", title: "Великобритания: тест на туберкулёз для визы (обязателен для граждан Узбекистана)", monthsBefore: -4 },
    ],
    sources: ["https://www.ed.ac.uk/studying/international/country/asia/central-west-asia/uzbekistan", "https://www.ucas.com/applying/applying-to-university/dates-and-deadlines-for-uni-applications"],
  },
  IT: {
    country: "IT",
    need: "foundation",
    summary:
      "Италия: нужно 12 лет обучения; 11-й год добирают foundation-курсом самого вуза (может быть короче года), сданным 1-м курсом вуза или годичным курсом после школы. Заявление на визу на 2027/28 — до 31 октября 2027.",
    cap: "ambitious",
    capReason: "в Италии нужно 12 лет обучения — добрать foundation вуза или 1 курс",
    uniYearsToLift: 1,
    steps: [{ id: "route-it-12", forSchool: true, title: "Италия: добрать 12-й год — foundation вуза, 1 курс или годичный курс после школы", monthsBefore: 10 }],
    sources: ["https://universitaly-private.cineca.it/uploads/universitaly-pubblico/Allegato_1-Circolare_2026_2027.pdf", "https://www.universitaly.it/en/studenti-stranieri"],
  },
  NO: {
    country: "NO",
    need: "uni_year",
    summary: "Норвегия: по официальному списку GSU (HK-dir) любой документ Узбекистана подходит только вместе с 1 годом университета.",
    cap: "not_eligible",
    capReason: "в Норвегии с документами Узбекистана нужен 1 год университета",
    uniYearsToLift: 1,
    steps: [{ id: "route-no-year", forSchool: true, title: "Норвегия: сначала 1 год университета (без него документы не подходят)", monthsBefore: 12 }],
    sources: ["https://hkdir.no/en/foreign-education/lists-and-databases/higher-education-entrance-qualification-gsu"],
  },
  MY: {
    country: "MY",
    need: "foundation",
    summary: "Малайзия: для программ диплома и степени официально нужно не меньше 12 лет обучения — после 11 классов нужен foundation или pre-university.",
    cap: "ambitious",
    capReason: "в Малайзии нужно 12 лет обучения — foundation или pre-university",
    uniYearsToLift: 1,
    steps: [{ id: "route-my-foundation", forSchool: true, title: "Малайзия: foundation / pre-university (нужно 12 лет обучения)", monthsBefore: 10 }],
    sources: ["https://educationmalaysia.gov.my/get-in-touch/faq"],
  },
  NL: {
    country: "NL",
    need: "check",
    summary:
      "Нидерланды: прямой допуск с аттестатом маловероятен (Twente не принимает напрямую, Maastricht оценивает индивидуально и foundation не засчитывает) — уточнять у вуза. Studielink: до 15 января (numerus fixus), до 1 мая (остальные).",
    cap: null,
    steps: [{ id: "route-nl-check", title: "Нидерланды: письмом уточнить в приёмной вуза, примут ли аттестат за 11 классов", monthsBefore: 10 }],
    sources: ["https://www.utwente.nl/en/education/bachelor/application-admission/admission/", "https://www.studyinnl.org/plan-your-stay/how-to-apply"],
  },
  LV: {
    country: "LV",
    need: "check",
    summary: "Латвия: аттестат должен соответствовать 12 годам обучения — AIC может потребовать добрать; оценка документов около месяца.",
    cap: null,
    steps: [{ id: "route-lv-aic", title: "Латвия: оценка аттестата в AIC (около месяца, может потребоваться 12-й год)", monthsBefore: 6 }],
    sources: ["https://www.studyinlatvia.lv/admission/entrance-requirements/attested-certificate-or-qualification"],
  },
  SE: {
    country: "SE",
    need: "direct",
    summary: "Швеция: аттестат, диплом лицея или колледжа подходят без доучивания; английский — только тестом (школьный не засчитывается), плюс требования по математике программы.",
    cap: null,
    steps: [{ id: "route-se-english", title: "Швеция: сдать тест по английскому (школьные оценки не засчитывают)", monthsBefore: 5 }],
    sources: ["https://www.universityadmissions.se/en/apply-to-bachelors/provide-application-documents-bachelors/country-instructions/uzbekistan/"],
  },
  PL: {
    country: "PL",
    need: "direct",
    summary: "Польша: с документами Узбекистана поступают после индивидуального заключения директора NAWA — его нужно получить заранее.",
    cap: null,
    steps: [{ id: "route-pl-nawa", title: "Польша: запросить заключение директора NAWA о документах", monthsBefore: 5 }],
    sources: ["https://nawa.gov.pl/images/OPRACOWANIA-2025/Uzbekistan_1.pdf"],
  },
  ES: {
    country: "ES",
    need: "direct",
    summary: "Испания: омологация аттестата как Bachillerato, затем UNEDasiss и экзамены PCE (весенняя сессия), потом запись в вуз.",
    cap: null,
    steps: [
      { id: "route-es-homolog", title: "Испания: подать на омологацию аттестата", monthsBefore: 8 },
      { id: "route-es-pce", title: "Испания: UNEDasiss и экзамены PCE", monthsBefore: 2 },
    ],
    sources: ["https://unedasiss.uned.es/publico_destino"],
  },
  FR: {
    country: "FR",
    need: "direct",
    summary: "Франция: на 1-й курс государственного университета — запрос DAP через Campus France Узбекистан (на 2027 — до 15 января); нужен французский B2.",
    cap: null,
    steps: [],
    sources: ["https://www.ouzbekistan.campusfrance.org/dossier-d-admission-prealable-dap"],
  },
  FI: {
    country: "FI",
    need: "direct",
    summary: "Финляндия: совместный приём на англоязычные программы — 7–21 января 2027 (сбор 100 евро); в Хельсинки без IB/Abitur отбирают по SAT/ACT.",
    cap: null,
    steps: [],
    sources: ["https://www.studyinfinland.fi/news-events/joint-application-autumn-2026", "https://www.helsinki.fi/en/admissions-and-education/apply-bachelors-and-masters-programmes/apply-bachelors-programmes"],
  },
  HU: {
    country: "HU",
    need: "direct",
    summary: "Венгрия (Stipendium Hungaricum 2027/28): подача до 1 февраля 2027, 14:00 CET; на 31 августа 2027 должно исполниться 18 лет (рождённые после 31.08.2009 не подают).",
    cap: null,
    steps: [],
    sources: ["https://apply.stipendiumhungaricum.hu/news/new/142-application-deadline-extended-1-february-2027-important-updates-applicants", "https://apply.stipendiumhungaricum.hu/contents/content/18-call-applications---babsc-mamsc"],
  },
  RU: {
    country: "RU",
    need: "direct",
    summary: "Россия: бюджет по общему конкурсу гражданам Узбекистана доступен только с видом на жительство в РФ; бесплатно — по квоте правительства РФ или через олимпиады для иностранцев («Содружество»).",
    cap: null,
    steps: [{ id: "route-ru-quota", title: "Россия: следить за набором по квоте и олимпиадами для иностранцев", monthsBefore: 6 }],
    sources: ["https://studyinrussia.ru/education"],
  },
  KZ: {
    country: "KZ",
    need: "direct",
    summary: "Казахстан (Назарбаев Университет): IELTS 6.0 и SAT 1240 или средний балл 4.0 из 5; иначе подготовительный год NUFYP (IELTS 5.5).",
    cap: null,
    steps: [],
    sources: ["https://apply.nu.edu.kz/en/admissions"],
  },
  KG: {
    country: "KG",
    need: "direct",
    summary: "Кыргызстан (АУЦА): аттестат за 11 лет подходит; нужны SAT или ACT, тест английского и регистрация на портале министерства.",
    cap: null,
    steps: [],
    sources: ["https://auca.kg/en/apply_international/"],
  },
  US: {
    country: "US",
    need: "direct",
    summary: "США: требования «12 лет школы» нет — вузы смотрят транскрипт старших классов без пересчёта оценок; SAT/ACT на 2027 обязательны в MIT, Harvard, Yale, Brown и Stanford.",
    cap: null,
    steps: [{ id: "route-us-educationusa", title: "США: бесплатная консультация EducationUSA (Ташкент и регионы)", monthsBefore: 10 }],
    sources: ["https://mitadmissions.org/apply/firstyear/international/"],
  },
  CA: {
    country: "CA",
    need: "direct",
    summary: "Канада: аттестат или диплом лицея принимают напрямую (Waterloo, Queen's, Memorial); для study permit нужно письмо провинции PAL/TAL.",
    cap: null,
    steps: [],
    sources: ["https://uwaterloo.ca/future-students/admissions/admission-requirements/computer-science/high-school/international/uzbekistan"],
  },
  HK: {
    country: "HK",
    need: "direct",
    summary: "Гонконг: HKUST принимает аттестат или диплом лицея напрямую (ориентир — средний балл 4,5 из 5); HKU — по IB, A-level или SAT/ACT/AP.",
    cap: null,
    steps: [],
    sources: ["https://join.hkust.edu.hk/admissions/international-qualifications?general_requirement=46761"],
  },
  SG: {
    country: "SG",
    need: "check",
    summary: "Сингапур: NTU берёт аттестат только с дополнительной квалификацией (3 экзамена AP на 4–5 или A-level); NUS — SAT от 1450 и 3 AP (или 5 AP, обязателен Calculus BC).",
    cap: null,
    steps: [{ id: "route-sg-ap", title: "Сингапур: экзамены AP в мае (нужны для NTU и NUS)", monthsBefore: 8 }],
    sources: ["https://www.ntu.edu.sg/admissions/undergraduate/admissions/general-admission-requirements/international-qualifications/other-international-qualifications", "https://nus.edu.sg/oam/docs/default-source/nus-publications/intlprospectus.pdf"],
  },
  JP: {
    country: "JP",
    need: "check",
    summary: "Япония: в японский вуз напрямую — только с 12 годами обучения, иначе через подготовительный курс, одобренный MEXT; стипендия MEXT допускает 11 лет с подготовительным годом.",
    cap: null,
    steps: [],
    sources: ["https://www.studyinjapan.go.jp/en/_mt/2026/04/2027_Guidelines_Undergraduate_E.pdf"],
  },
  KR: {
    country: "KR",
    need: "direct",
    summary: "Корея (GKS-U): окончить школу нужно до 31 декабря года подачи — выпускники 2027 года подают в следующем цикле (осенью после выпуска).",
    cap: null,
    steps: [],
    sources: ["https://cdn.studyinkorea.go.kr/public/v3/download/gks_undergraduate_user_guide.pdf"],
  },
  CN: {
    country: "CN",
    need: "direct",
    summary: "Китай (стипендия правительства, CGS 2027/28): на бакалавриат — до 25 лет, обязателен экзамен CSCA и предварительное согласие вуза.",
    cap: null,
    steps: [{ id: "route-cn-csca", title: "Китай: экзамен CSCA и предварительное согласие вуза (pre-admission)", monthsBefore: 4 }],
    sources: ["https://id.china-embassy.gov.cn/eng/whjy/lxxx/202610/t20261027_12047772.htm"],
  },
  TR: {
    country: "TR",
    need: "direct",
    summary: "Турция (Türkiye Bursları): подача 10 января – 20 февраля; для бакалавриата — успеваемость от 70% (медицина — 90%), до 21 года; в день интервью тест из 30 вопросов по математике, геометрии и логике.",
    cap: null,
    steps: [{ id: "route-tr-test", title: "Türkiye Bursları: подготовиться к тесту (30 вопросов: математика, геометрия, логика за 60 минут)", monthsBefore: -2 }],
    sources: ["https://www.turkiyeburslari.gov.tr/calendar", "https://www.turkiyeburslari.gov.tr/evaluationandselectionprocess"],
  },
};

export const ROUTE_COUNTRIES = Object.keys(R);

/**
 * Сколько лет вуза будет у ученика к началу учёбы за рубежом: из анкеты (законченные курсы) или по классу —
 * студент 1 курса (grade 12) успеет закончить год.
 */
export function uniYearsAtEntry(who: number | Applicant): number {
  const a = typeof who === "number" ? { grade: who } : who;
  return Math.max(Math.max(0, a.grade - 11), a.uniYearsDone ?? 0);
}

export function entryRoute(country: string): EntryRoute | null {
  return R[String(country).toUpperCase()] ?? null;
}

/** Потолок метки для этого ученика: null — ограничения нет (страна без правила или нужный год вуза уже будет). */
export function routeCap(country: string, who: number | Applicant): { cap: "ambitious" | "not_eligible"; reason: string } | null {
  const r = entryRoute(country);
  if (!r) return null;
  const a = typeof who === "number" ? { grade: who } : who;
  const years = uniYearsAtEntry(a);
  if (a.schoolDoc === "college" && r.college) {
    const rule = r.college.find((x) => years <= x.maxYears);
    return rule ? { cap: rule.cap, reason: rule.reason } : null;
  }
  if (!r.cap) return null;
  if (years >= (r.uniYearsToLift ?? 1)) return null;
  return { cap: r.cap, reason: r.capReason ?? r.summary };
}

/** Строки для Юни: пути по странам ученика. */
export function routeLines(countries: string[]): string[] {
  return [...new Set(countries.map((c) => c.toUpperCase()))]
    .map(entryRoute)
    .filter((r): r is EntryRoute => Boolean(r))
    .map((r) => `- ${r.summary} (источники: ${r.sources.join(", ")})`);
}

/** Шаги пути для ученика: «после 11 классов» — только школьникам без нужного года вуза; у колледжа — свой шаг. */
export function routeSteps(country: string, who: number | Applicant): RouteStep[] {
  const r = entryRoute(country);
  if (!r) return [];
  const a = typeof who === "number" ? { grade: who } : who;
  const school = uniYearsAtEntry(a) < (r.uniYearsToLift ?? 1);
  if (a.schoolDoc === "college" && r.collegeStep && routeCap(country, a)) return [r.collegeStep, ...r.steps.filter((s) => !s.forSchool)];
  return r.steps.filter((s) => !s.forSchool || school);
}

/** Страны, где апостиль Узбекистана не действует (возражения по Гаагской конвенции не отозваны, hcch.net). */
export const NO_APOSTILLE = new Set(["DE", "AT"]);
