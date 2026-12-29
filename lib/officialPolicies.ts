// Официальные правила конкретных вузов и грантов, которые меняют подбор (исследование декабря 2026, data/knowledge):
// финпомощь иностранцам в США (need-blind / need-aware), обязательность SAT/ACT на 2027, возрастные условия грантов,
// «Эл-юрт умиди» как источник денег. Только то, что прямо написано на официальных страницах; у каждого правила — источник.
import { uniKey } from "./uniName";

// ── Вузы США ──
export interface UsPolicy {
  /** need-blind — запрос помощи не влияет на приём; need-aware — влияет. */
  aid?: { policy: "need-blind" | "need-aware"; fullNeed: boolean; source: string };
  /** SAT/ACT для поступающих в 2027: обязательны или по желанию. */
  tests?: { required: boolean; note: string; source: string };
}

const US: Record<string, UsPolicy & { names: string[] }> = {
  mit: { names: ["Massachusetts Institute of Technology", "MIT"], aid: { policy: "need-blind", fullNeed: true, source: "https://mitadmissions.org/afford/cost-aid-basics/access-affordability/" }, tests: { required: true, note: "SAT или ACT обязательны", source: "https://mitadmissions.org/apply/firstyear/tests-scores/" } },
  harvard: { names: ["Harvard University", "Harvard College"], aid: { policy: "need-blind", fullNeed: true, source: "https://college.harvard.edu/admissions/apply/international-applicants" }, tests: { required: true, note: "SAT или ACT обязательны", source: "https://college.harvard.edu/admissions/apply/international-applicants" } },
  yale: { names: ["Yale University"], aid: { policy: "need-blind", fullNeed: true, source: "https://admissions.yale.edu/international" }, tests: { required: true, note: "SAT или ACT обязательны и для иностранцев", source: "https://admissions.yale.edu/international" } },
  princeton: { names: ["Princeton University"], aid: { policy: "need-blind", fullNeed: true, source: "https://admission.princeton.edu/apply/international-students" }, tests: { required: false, note: "на осень 2027 — по желанию (test-optional), с осени 2028 снова обязательны", source: "https://admission.princeton.edu/apply/standardized-testing" } },
  brown: { names: ["Brown University"], aid: { policy: "need-blind", fullNeed: true, source: "https://admission.brown.edu/international/financial-aid" }, tests: { required: true, note: "SAT или ACT обязательны", source: "https://admission.brown.edu/first-year/standardized-tests" } },
  stanford: { names: ["Stanford University"], aid: { policy: "need-aware", fullNeed: true, source: "https://admission.stanford.edu/apply/international/index.html" }, tests: { required: true, note: "SAT или ACT обязательны", source: "https://admission.stanford.edu/apply/first-year/testing.html" } },
  dartmouth: { names: ["Dartmouth College"], aid: { policy: "need-blind", fullNeed: true, source: "https://financialaid.dartmouth.edu/apply-aid/international-students" } },
  amherst: { names: ["Amherst College"], aid: { policy: "need-blind", fullNeed: true, source: "https://www.amherst.edu/admission/apply/international" } },
  bowdoin: { names: ["Bowdoin College"], aid: { policy: "need-blind", fullNeed: true, source: "https://www.bowdoin.edu/admissions/apply/international-students/index.html" } },
  columbia: { names: ["Columbia University", "Columbia University in the City of New York"], aid: { policy: "need-aware", fullNeed: true, source: "https://cc-seas.financialaid.columbia.edu/how/aid/works" } },
  penn: { names: ["University of Pennsylvania", "UPenn"], aid: { policy: "need-aware", fullNeed: true, source: "https://srfs.upenn.edu/financial-aid/international" } },
  cornell: { names: ["Cornell University"], aid: { policy: "need-aware", fullNeed: false, source: "https://finaid.cornell.edu/frequently-asked-questions-about-international-financial-aid" } },
};

const US_BY_KEY = new Map<string, UsPolicy>();
for (const p of Object.values(US)) for (const n of p.names) US_BY_KEY.set(uniKey(n), p);

/** Официальные правила вуза США по названию (любое написание, которое понимает uniKey). */
export function usPolicy(university: string, country: string): UsPolicy | null {
  if (String(country).toUpperCase() !== "US") return null;
  return US_BY_KEY.get(uniKey(university)) ?? null;
}

// ── Гранты: возраст ──
export interface AgeRule {
  id: string;
  name: string;
  /** По какому тексту программы узнаём грант (название, вуз, описание финансирования). */
  match: RegExp;
  /** Год рождения → можно / уточнить (пограничный год) / нельзя, для набора с началом учёбы в intakeYear. */
  check: (birthYear: number, intakeYear: number) => "ok" | "check" | "no";
  rule: (intakeYear: number) => string;
  source: string;
}

// «Не младше N лет к дате X года набора»: родившиеся в год (intake − N) — пограничные, уточнить по дате.
const minAge = (n: number) => (y: number, intake: number) => (y < intake - n ? "ok" : y === intake - n ? "check" : "no");
// «Моложе N лет»: в год (intake − N) — пограничный.
const maxAge = (n: number) => (y: number, intake: number) => (y > intake - n ? "ok" : y === intake - n ? "check" : "no");

export const AGE_RULES: AgeRule[] = [
  {
    id: "sh", name: "Stipendium Hungaricum", match: /stipendium\s+hungaricum/i, check: minAge(18),
    rule: (i) => `к 31 августа ${i} должно исполниться 18 лет (родившиеся после 31.08.${i - 18} не подают)`,
    source: "https://apply.stipendiumhungaricum.hu/contents/content/18-call-applications---babsc-mamsc",
  },
  {
    id: "tb", name: "Türkiye Bursları", match: /t[üu]rkiye\s+burslar|turkiye-burslari/i, check: maxAge(21),
    rule: () => "на бакалавриат — до 21 года", source: "https://www.turkiyeburslari.gov.tr/",
  },
  {
    id: "gks", name: "GKS", match: /\bGKS\b|global\s+korea\s+scholarship|грант правительства Кореи/i, check: maxAge(25),
    rule: (i) => `до 25 лет (на ${i} — родившиеся 1 марта ${i - 25} года или позже)`,
    source: "https://www.studyinkorea.go.kr/ko/notice/scholarshipsRead.do?nttId=4522&bbsId=BBSMSTR_000000000461&boardSort=3",
  },
  {
    id: "mext", name: "MEXT", match: /\bMEXT\b|monbukagakusho|посольство Японии/i, check: maxAge(25),
    rule: (i) => `на ${i} — родившиеся 2 апреля ${i - 25} года или позже`,
    source: "https://www.studyinjapan.go.jp/en/_mt/2026/04/2027_Guidelines_Undergraduate_E.pdf",
  },
  {
    id: "cgs", name: "Стипендия правительства Китая (CGS)", match: /chinese\s+government\s+scholarship|\bCSC\b|\bCGS\b/i, check: maxAge(25),
    rule: () => "на бакалавриат — младше 25 лет", source: "https://id.china-embassy.gov.cn/eng/whjy/lxxx/202610/t20261027_12047772.htm",
  },
];

export interface AgeVerdict {
  rule: AgeRule;
  result: "ok" | "check" | "no" | "unknown";
  text: string;
}

/** Возрастное условие гранта программы для ученика (birthYear null → «укажи год рождения»). */
export function ageVerdict(programText: string, birthYear: number | null | undefined, intakeYear: number): AgeVerdict | null {
  const rule = AGE_RULES.find((r) => r.match.test(programText));
  if (!rule) return null;
  if (birthYear != null && (birthYear < 1985 || birthYear > intakeYear - 10)) birthYear = null; // недописанный или неверный год
  if (birthYear == null) return { rule, result: "unknown", text: `возраст для ${rule.name}: ${rule.rule(intakeYear)} — укажи год рождения в профиле` };
  const result = rule.check(birthYear, intakeYear);
  const text =
    result === "ok" ? `по возрасту подходишь к ${rule.name} (${rule.rule(intakeYear)})`
      : result === "check" ? `${rule.name}: ${rule.rule(intakeYear)} — проверь по дате рождения`
        : `${rule.name}: ${rule.rule(intakeYear)} — по году рождения в набор ${intakeYear} не проходишь`;
  return { rule, result, text };
}

// ── «Эл-юрт умиди» ──
/**
 * Государственная стипендия Узбекистана на бакалавриат за рубежом (указ ПФ-77, lex.uz): до 30 лет, IELTS Academic от 6,
 * вуз из рейтинга QS; не совмещается с полным внешним грантом; после учёбы — 5 лет работы в Узбекистане.
 */
export function elYurtNote(o: { ielts: number | null | undefined; birthYear?: number | null; intakeYear: number; fullExternalGrant: boolean }): string | null {
  if (o.fullExternalGrant) return null;
  if (o.birthYear != null && o.birthYear >= 1985 && o.intakeYear - o.birthYear > 30) return null;
  const lang = o.ielts != null && o.ielts >= 6 ? "IELTS Academic от 6 у тебя есть" : "нужен IELTS Academic от 6";
  return `возможный источник денег — стипендия «Эл-юрт умиди» (если вуз в рейтинге QS; ${lang}); после учёбы — 5 лет работы в Узбекистане, иначе двойной возврат расходов`;
}
export const EL_YURT_SOURCE = "https://lex.uz/docs/-7520218";
