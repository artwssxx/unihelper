// Словарь полей catalog_facts (миграция 0027): адаптеры импорта пишут только эти поля, интерфейс показывает их по-русски.
// Значение (value, jsonb): число, строка, { min, max } или true/false. Доли — 0..1 (kind "share"). Деньги — число, валюта в unit.

export type FactKind = "int" | "money" | "share" | "text" | "year" | "bool" | "range_money";

export const FACT_FIELDS = {
  // Вуз
  students_total: { label: "Студентов всего", kind: "int" },
  students_undergrad: { label: "Студентов бакалавриата", kind: "int" },
  students_intl: { label: "Иностранных студентов", kind: "int" },
  intl_share: { label: "Доля иностранных студентов", kind: "share" },
  staff_academic: { label: "Преподавателей", kind: "int" },
  students_per_staff: { label: "Студентов на преподавателя", kind: "int" },
  tuition_avg: { label: "Средняя плата за обучение в год", kind: "money" },
  tuition_intl: { label: "Обучение для иностранцев в год", kind: "range_money" },
  scholarship_per_student: { label: "Стипендий в среднем на студента в год", kind: "money" },
  scholarship_share: { label: "Доля студентов со стипендией", kind: "share" },
  employment_rate: { label: "Трудоустройство выпускников", kind: "share" },
  dorm_share: { label: "Мест в общежитии на студента", kind: "share" },
  dropout_rate: { label: "Отчисляются за первый год", kind: "share" },
  graduation_rate: { label: "Заканчивают вовремя", kind: "share" },
  publications: { label: "Научных публикаций (период источника)", kind: "int" },
  recognized_by: { label: "Признан государством (орган)", kind: "text" },
  license_status: { label: "Лицензия / аккредитация", kind: "text" },
  institution_type: { label: "Тип вуза", kind: "text" },
  founded: { label: "Основан", kind: "year" },
  application_platform: { label: "Как подавать", kind: "text" },
  application_fee: { label: "Сбор за заявку", kind: "money" },
  language_of_instruction: { label: "Язык обучения", kind: "text" },
  admission_by_income: { label: "Приём по доходу семьи", kind: "text" },
  qa_result: { label: "Внешняя оценка качества (аккредитация)", kind: "text" },
  admission_quota: { label: "План приёма (мест)", kind: "int" },
  admission_quota_grant: { label: "Грантовых / бюджетных мест", kind: "int" },
  admission_quota_contract: { label: "Контрактных мест", kind: "int" },
  applicants_total: { label: "Заявлений от абитуриентов", kind: "int" },
  passing_score_min: { label: "Проходной балл (самый низкий по вузу)", kind: "text" },
  contract_fee: { label: "Контракт (плата за год)", kind: "range_money" },
  programs_count: { label: "Программ (направлений)", kind: "int" },
  students_first_year: { label: "Студентов первого курса", kind: "int" },
  graduates_year: { label: "Выпускников за год", kind: "int" },
  dropout_rate_annual: { label: "Отчисляются за год (все курсы)", kind: "share" },
  // Страна
  tuition_public_bachelor: { label: "Обучение в государственных вузах (бакалавриат), в год", kind: "range_money" },
  tuition_public_master: { label: "Обучение в государственных вузах (магистратура), в год", kind: "range_money" },
  tuition_note: { label: "Плата за обучение", kind: "text" },
  living_cost_month: { label: "Расходы на жизнь в месяц (ориентир)", kind: "range_money" },
  language_requirement: { label: "Требования к языку", kind: "text" },
  entrance_exam: { label: "Вступительные экзамены", kind: "text" },
  school_certificate: { label: "Признание школьного аттестата", kind: "text" },
  foundation_required: { label: "Нужен подготовительный год", kind: "text" },
  intake_months: { label: "Начало учёбы", kind: "text" },
  work_rights: { label: "Работа во время учёбы", kind: "text" },
  visa_note: { label: "Виза", kind: "text" },
  proof_of_funds: { label: "Подтверждение средств для визы", kind: "money" },
  tuition_public_semester: { label: "Плата в государственных вузах за семестр", kind: "range_money" },
  application_deadline: { label: "Сроки подачи", kind: "text" },
  post_study_work: { label: "Остаться после выпуска (поиск работы)", kind: "text" },
  tertiary_attainment: { label: "Взрослых с высшим образованием", kind: "share" },
} as const satisfies Record<string, { label: string; kind: FactKind }>;

export type FactField = keyof typeof FACT_FIELDS;
export const isFactField = (f: string): f is FactField => f in FACT_FIELDS;

export interface CatalogFact {
  field: string;
  value: unknown;
  unit: string | null;
  as_of: string | null;
  source_id: string;
  source_url: string | null;
  note: string | null;
}

const money = (v: number, unit: string | null) => `${Math.round(v).toLocaleString("ru-RU")}${unit ? ` ${unit}` : ""}`;

/** Значение факта для показа; null — не показываем (неизвестное поле или пустое значение). */
export function formatFact(f: Pick<CatalogFact, "field" | "value" | "unit">): string | null {
  if (!isFactField(f.field)) return null;
  const kind = FACT_FIELDS[f.field].kind as FactKind;
  const v = f.value as unknown;
  if (v == null || v === "") return null;
  if (kind === "text") return typeof v === "string" ? v : null;
  if (kind === "bool") return v === true ? "да" : v === false ? "нет" : null;
  if (kind === "year") return typeof v === "number" ? String(v) : null;
  if (kind === "int") return typeof v === "number" ? Math.round(v).toLocaleString("ru-RU") : null;
  if (kind === "share") return typeof v === "number" && v >= 0 && v <= 1 ? `${Math.round(v * 1000) / 10}%`.replace(".", ",") : null;
  if (kind === "money") return typeof v === "number" ? money(v, f.unit) : null;
  if (typeof v === "number") return money(v, f.unit);
  if (typeof v === "object" && v) {
    const { min, max } = v as { min?: number | null; max?: number | null };
    if (typeof min === "number" && typeof max === "number") return min === max ? money(min, f.unit) : `${Math.round(min).toLocaleString("ru-RU")}–${money(max, f.unit)}`;
    if (typeof min === "number") return `от ${money(min, f.unit)}`;
    if (typeof max === "number") return `до ${money(max, f.unit)}`;
  }
  return typeof v === "string" ? v : null;
}
