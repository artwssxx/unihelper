import { countryName } from "./countries";
import { PROGRAMS } from "@/data/programs";
import { DEFAULT_LOCAL_MIN, hasEnglishTrack, LANG_NAME, langCertificates, langExamNeed } from "./languages";
import { scoreProfile } from "./scoring/strength";
import type { CountryCode, Profile } from "./types";
import { NO_APOSTILLE, routeSteps } from "./entryRoutes";
import { englishLevel } from "./englishTests";
import { nextSatDates, SAT_FEE, satDatesText } from "./examDates";

// Дорожная карта: шаблоны от эксперта (не фантазия ИИ), даты от класса ученика и целевых стран.
// Проверенных дедлайнов в базе пока нет, поэтому все сроки заявок — «ориентировочно, по прошлому году».

export type Track = "tests" | "activities" | "documents" | "applications";
export const TRACKS: { id: Track; label: string }[] = [
  { id: "tests", label: "Тесты" },
  { id: "activities", label: "Активности" },
  { id: "documents", label: "Документы" },
  { id: "applications", label: "Заявки" },
];

export interface RoadmapItem {
  id: string;
  title: string;
  track: Track;
  /** Первый день месяца, YYYY-MM-DD. */
  due: string;
  estimated: boolean;
  link?: string;
  source: "auto" | "manual";
}

/** Месяц подачи относительно сентября учебного года выпуска (0 = сентябрь). Ориентировочно. */
const DEADLINE_OFFSET: Partial<Record<CountryCode, { offset: number; label: string }>> = {
  US: { offset: 4, label: "вузы США (Regular Decision)" },
  AE: { offset: 4, label: "NYU Abu Dhabi" },
  // Официальные окна цикла 2027 (исследование UniHelper, декабрь 2026; факты с источниками — data/knowledge).
  GB: { offset: 4, label: "UCAS — до 13 января, 18:00 по UK (Оксфорд, Кембридж, медицина — до 15 октября)" },
  HU: { offset: 5, label: "Stipendium Hungaricum (на 2027/28 — до 1 февраля)" },
  TR: { offset: 5, label: "Türkiye Bursları (10 января – 20 февраля)" },
  // GKS-U: школу нужно окончить до 31 декабря года подачи — подают в сентябре после выпуска.
  KR: { offset: 12, label: "GKS-U (подача в сентябре после окончания школы)" },
  JP: { offset: 8, label: "MEXT (через посольство)" },
  IT: { offset: 6, label: "вузы Италии и стипендия DSU" },
  DE: { offset: 10, label: "вузы Германии" },
  FR: { offset: 4, label: "Études en France / DAP (на 2027 — до 15 января)" },
  FI: { offset: 4, label: "совместный приём Финляндии (на 2027 — 7–21 января)" },
  NL: { offset: 8, label: "Studielink — до 1 мая (numerus fixus — до 15 января)" },
  UZ: { offset: 9, label: "вузы Узбекистана (регистрация 5–25 июня, тесты в июле–августе)" },
};

const pad = (n: number) => String(n).padStart(2, "0");
function monthDate(year: number, month0: number): string {
  const y = year + Math.floor(month0 / 12);
  const m = ((month0 % 12) + 12) % 12;
  return `${y}-${pad(m + 1)}-01`;
}

/** Год, в сентябре которого начинается сезон подачи для ученика этого класса. */
export function cycleStartYear(grade: number, now: Date): number {
  const schoolYearEnd = now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
  const gradYear = schoolYearEnd + Math.max(0, 11 - Math.min(grade, 11));
  return gradYear - 1;
}

export function buildRoadmap(profile: Profile, myPrograms: string[] = [], now = new Date(), programs = PROGRAMS): RoadmapItem[] {
  const y = cycleStartYear(profile.grade, now);
  const at = (offset: number) => monthDate(y, 8 + offset); // 8 = сентябрь
  const items: RoadmapItem[] = [];
  const nowIso = monthDate(now.getFullYear(), now.getMonth());
  // Подготовительный шаг, чей расчётный месяц уже прошёл, переносим на текущий: его всё ещё нужно сделать.
  const add = (id: string, title: string, track: Track, due: string, estimated: boolean, link?: string) => {
    if (!items.some((i) => i.id === id)) items.push({ id, title, track, due: due < nowIso ? nowIso : due, estimated, link, source: "auto" });
  };

  const countries = new Set<CountryCode>([...profile.targetCountries, "UZ"]);
  for (const pid of myPrograms) {
    const p = programs.find((x) => x.id === pid);
    if (p) countries.add(p.country as CountryCode);
  }
  // Страны без шаблона сроков: ориентир — январь (типичный срок для иностранцев), с пометкой «уточни».
  const deadlines = [...countries]
    .map((c) => ({ c, d: DEADLINE_OFFSET[c] ?? { offset: 4, label: `${countryName(c)} — уточни сроки на сайтах вузов` } }))
    .filter((x): x is { c: CountryCode; d: { offset: number; label: string } } => Boolean(x.d))
    .sort((a, b) => a.d.offset - b.d.offset);
  const nowOffset = (now.getFullYear() - y) * 12 + now.getMonth() - 8;
  // Ближайший ещё не прошедший срок подачи (прошедшие переносятся на следующий набор).
  const upcoming = deadlines.map((x) => (x.d.offset < nowOffset ? x.d.offset + 12 : x.d.offset)).sort((a, b) => a - b);
  const earliest = upcoming[0] ?? 4;

  // Заявки и документы — от дедлайнов.
  for (const { c, d } of deadlines) {
    // Срок этого набора уже прошёл → целимся в следующий набор.
    const next = at(d.offset) < nowIso;
    const off = next ? d.offset + 12 : d.offset;
    add(`apply-${c}`, `Подать заявку: ${d.label}${next ? " (следующий набор)" : ""}`, "applications", at(off), true, "/programs");
    add(`docs-${c}`, `Собрать документы: ${d.label}`, "documents", at(off - 1), true, "/programs");
  }
  // Путь поступления из Узбекистана по странам (foundation, Studienkolleg, NAWA, UCAS…) и документы для визы.
  for (const { c, d } of deadlines) {
    const off = at(d.offset) < nowIso ? d.offset + 12 : d.offset;
    for (const st of routeSteps(c, profile)) add(st.id, st.title, st.monthsBefore < 0 ? "documents" : "applications", at(off - st.monthsBefore), true, "/programs");
  }
  const abroad = [...countries].filter((c) => c !== "UZ");
  if (abroad.some((c) => !NO_APOSTILLE.has(c))) add("apostille", "Апостиль на аттестат: my.gov.uz или центр госуслуг, до 10 рабочих дней", "documents", at(earliest - 2), true);
  if (abroad.some((c) => NO_APOSTILLE.has(c)))
    add("no-apostille", "Германия/Австрия: апостиль Узбекистана там не действует — заверенные копии и переводы по требованиям вуза и uni-assist", "documents", at(earliest - 3), true);
  const visa = (c: CountryCode, id: string, title: string, after: number) => {
    const d = deadlines.find((x) => x.c === c);
    if (d) add(id, title, "documents", at((at(d.d.offset) < nowIso ? d.d.offset + 12 : d.d.offset) + after), true);
  };
  visa("DE", "visa-de", "Германия, виза: блокированный счёт 11 904 € (992 € в месяц), запись в TLScontact", 1);
  visa("GB", "visa-gb", "Великобритания, виза: деньги на счёте 28 дней подряд (£1 203–1 570 в месяц × 9) и тест на туберкулёз", 4);
  visa("US", "visa-us", "США, виза: I-20 → сбор SEVIS $350 → DS-160 → собеседование в Ташкенте", 3);
  visa("TR", "visa-tr", "Турция: въезд без визы, в первые 90 дней — вид на жительство студента (e-ikamet)", 7);
  if (countries.has("US")) add("aid-us", "США: подать на финансовую помощь вместе с заявкой (позже у need-aware вузов нельзя)", "applications", at(deadlines.find((x) => x.c === "US")!.d.offset), true, "/programs");
  add("recs", "Попросить рекомендации у учителей (минимум за 3 недели до срока)", "documents", at(earliest - 2), true, "/essays");
  add("essay-draft", "Черновик личного эссе", "documents", at(earliest - 3), true, "/essays");
  add("transcript", "Перевести и заверить табель / транскрипт (не своими силами — переводчик или учитель английского, по правилам вуза)", "documents", at(earliest - 2), true);
  add("passport", "Проверить загранпаспорт (срок действия)", "documents", at(earliest - 4), true);

  // Тесты. IELTS — если в списке ученика есть программа на английском (или список пуст);
  // для программ только на местном языке — экзамен этого языка (TestDaF, TOPIK, JLPT…), а не IELTS.
  const needsSat = countries.has("US") || countries.has("AE");
  const nowMonth = monthDate(now.getFullYear(), now.getMonth());
  const chosen = myPrograms.map((id) => programs.find((x) => x.id === id)).filter((x): x is (typeof programs)[number] => Boolean(x));
  const needsEnglish = !chosen.length || chosen.some(hasEnglishTrack);
  if (needsEnglish && englishLevel(profile) == null) {
    add("ielts-mock", "IELTS Reading мок в хард-режиме", "tests", nowMonth, false, "/mocks");
    add("ielts-exam", "Сдать IELTS (цель 6.5+)", "tests", at(earliest - 4), true, "/mocks");
  }
  for (const p of chosen) {
    const t = langExamNeed(p, profile.languages);
    if (!t) continue;
    const certs = langCertificates(t.lang).slice(0, 3).join(", ");
    const level = t.minLevel ? `нужен ${t.minLevel}` : `обычно нужен ${DEFAULT_LOCAL_MIN}–C1`;
    add(`lang-exam-${t.lang}`, `Сдать экзамен по языку: ${LANG_NAME[t.lang]}${certs ? ` (${certs})` : ""} — ${level}`, "tests", at(earliest - 4), true, "/profile");
  }
  if (needsSat && profile.sat == null) {
    add("sat-mock", "SAT-мок в хард-режиме", "tests", nowMonth, false, "/mocks");
    // Официальные даты College Board до срока подачи (баллы выходят через 2–4 недели — берём даты не позже чем за месяц).
    const dates = nextSatDates(now.toISOString().slice(0, 10), at(earliest - 1));
    add("sat-exam", dates.length ? `Сдать SAT — даты: ${satDatesText(dates)}; ${SAT_FEE}` : "Сдать SAT", "tests", dates.length ? `${dates[0].date.slice(0, 7)}-01` : at(earliest - 3), !dates.length, "/mocks");
    add("sat-scores", "SAT: выбрать 4 бесплатных получателя баллов — до 9 дней после экзамена (потом $15 за отчёт)", "tests", dates.length ? `${dates[0].date.slice(0, 7)}-01` : at(earliest - 3), !dates.length);
  }
  // IELTS ниже цели в одной секции — пересдать одну секцию в течение 60 дней (One Skill Retake, если вуз его принимает).
  if (needsEnglish && profile.ielts != null && profile.ielts < 6.5)
    add("ielts-osr", "IELTS: пересдать одну слабую секцию (One Skill Retake) в течение 60 дней — проверь, принимает ли вуз OSR", "tests", nowMonth, false, "/mocks");
  // Чек-листы документов по официальным формам.
  if (countries.has("US"))
    add("commonapp-forms", "Common App: школьные формы — School Report и рекомендация консультанта (нет консультанта — любой сотрудник школы с доступом к оценкам), позже Mid-year report", "documents", at(earliest - 2), true);
  if (countries.has("KR"))
    add("gks-docs", "GKS-U: формы 1–6 на английском или корейском, аттестат и транскрипт, рекомендация (запечатанное письмо — после первого тура), подготовка к интервью", "documents", at((DEADLINE_OFFSET.KR?.offset ?? 12) - 1), true);
  // Виза несовершеннолетнему: согласие родителей (Германия — нотариальное, всех опекунов, не старше 3 месяцев, с переводом).
  const intake = y + 1;
  const minor = profile.birthYear != null && profile.birthYear >= 1985 ? intake - profile.birthYear < 18 : profile.grade <= 11;
  if (minor && countries.has("DE"))
    add("visa-de-minor", "Германия, виза до 18 лет: нотариальное согласие всех законных представителей (не старше 3 месяцев) с нотариальным переводом на немецкий", "documents", at((DEADLINE_OFFSET.DE?.offset ?? 10) + 1), true);
  if (minor && countries.has("GB"))
    add("visa-gb-minor", "Великобритания, виза в 16–17 лет: согласие родителей", "documents", at((DEADLINE_OFFSET.GB?.offset ?? 4) + 4), true);
  if (needsEnglish) add("writing-mock", "IELTS Writing: Task 2 с ИИ-оценкой", "tests", monthDate(now.getFullYear(), now.getMonth() + 1), false, "/mocks");

  // Активности — по слабым осям Profile Strength.
  const s = scoreProfile(profile);
  const lvl = (axis: string) => s.axes.find((a) => a.axis === axis)?.level ?? 0;
  if ((lvl("activities") ?? 0) < 2) {
    add("event-major", "Найти олимпиаду или проект по специальности", "activities", nowMonth, false, "/events");
    add("event-result", "Довести активность до результата уровня города+", "activities", at(Math.min(earliest - 5, -1)), true, "/events");
  }
  if ((lvl("leadership") ?? 0) < 2) add("lead", "Запустить свою инициативу (клуб, проект)", "activities", monthDate(now.getFullYear(), now.getMonth() + 2), false, "/events");
  add("volunteer", "Волонтёрство: 2–3 часа в неделю", "activities", monthDate(now.getFullYear(), now.getMonth() + 1), false, "/events");
  add("lesson-essay", "Урок: личное эссе без клише", "documents", nowMonth, false, "/lessons/l-essay");
  add("portfolio", "Собрать сайт-портфолио", "documents", at(earliest - 2), true, "/portfolio");

  return items.sort((a, b) => a.due.localeCompare(b.due) || a.track.localeCompare(b.track));
}

export type StepStatus = "todo" | "doing" | "done" | "overdue";

export function effectiveStatus(item: RoadmapItem, stored: "todo" | "doing" | "done" | undefined, now = new Date()): StepStatus {
  const st = stored ?? "todo";
  if (st === "done") return "done";
  const end = new Date(item.due);
  end.setMonth(end.getMonth() + 1);
  return end < now ? "overdue" : st;
}

export function monthLabel(iso: string): string {
  const s = new Date(iso).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
