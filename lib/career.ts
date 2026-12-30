// Профориентация: тест интересов по модели RIASEC (Холланд) и навыки из данных, которые уже есть в аккаунте
// (оценки по предметам, олимпиады и награды, активности, моки и экзамены). Утверждения теста — свои, про занятия
// школьников в Узбекистане; структура как у открытого O*NET Interest Profiler (шесть типов, шкала из пяти ответов).
// Код считает профиль интересов, сильные стороны и порядок направлений с причинами, ИИ только объясняет.
// Это ориентир, а не вердикт: ни процентов совпадения, ни «шансов». Чистые функции (клиент, сервер, тесты).

import type { ActivityItem } from "./activities";
import { gradeText, to100, type GradeItem, type GradeScale, type SubjectKey } from "./grades";
import { t } from "./i18n/ru";
import { MAJORS, MAX_MAJORS, profileMajors } from "./profileConst";
import type { Major, Profile } from "./types";

export type Riasec = "R" | "I" | "A" | "S" | "E" | "C";
/** Порядок шестиугольника Холланда — он же порядок при равных баллах. */
export const RIASEC: Riasec[] = ["R", "I", "A", "S", "E", "C"];

export const RIASEC_INFO: Record<Riasec, { name: string; about: string; reason: string }> = {
  R: { name: "Практик", about: "Нравится работать руками, с техникой и природой — и видеть результат, который можно потрогать.", reason: "интерес к технике и работе руками" },
  I: { name: "Исследователь", about: "Нравится разбираться, как всё устроено: задачи, опыты, данные.", reason: "интерес к исследованиям" },
  A: { name: "Творец", about: "Нравится придумывать и создавать: рисовать, писать, снимать, проектировать.", reason: "творческий интерес" },
  S: { name: "Помогающий", about: "Нравится объяснять, поддерживать и заботиться о людях.", reason: "желание помогать людям" },
  E: { name: "Лидер", about: "Нравится вести за собой, убеждать, запускать проекты и договариваться.", reason: "интерес к лидерству и своему делу" },
  C: { name: "Организатор", about: "Нравятся порядок, точность, планы и работа с данными по правилам.", reason: "любовь к порядку и точности" },
};

// ── Утверждения теста: по 7 на тип. Только дописывать в конец списка типа — id ответов не должны сдвигаться. ──
const ITEMS: Record<Riasec, string[]> = {
  R: [
    "Собрать или починить что-то руками: велосипед, розетку, полку",
    "Собрать робота или схему на Arduino",
    "Работать на свежем воздухе: в саду, на ферме, в экспедиции",
    "Разобраться, как устроены двигатель или бытовая техника",
    "Сделать вещь своими руками: из дерева, ткани или на 3D-принтере",
    "Ухаживать за животными или растениями",
    "Работать с инструментами и станками в мастерской",
  ],
  I: [
    "Решать трудные задачи по математике, даже если их не задали",
    "Ставить опыты по химии или физике и смотреть, что получится",
    "Читать или смотреть, как устроены космос, мозг или клетки",
    "Искать причину ошибки в коде или в решении задачи",
    "Разбираться в данных: таблицах, графиках, статистике",
    "Готовиться к олимпиаде по точным или естественным наукам",
    "Провести своё небольшое исследование и проверить гипотезу",
  ],
  A: [
    "Рисовать, делать иллюстрации или дизайн постов",
    "Снимать и монтировать видео или фото",
    "Писать рассказы, стихи или вести блог",
    "Придумывать, как может выглядеть здание, комната или двор",
    "Играть музыку, петь или выступать на сцене",
    "Делать дизайн сайта, приложения или логотипа",
    "Придумывать новое там, где нет одного правильного ответа",
  ],
  S: [
    "Объяснять одноклассникам тему, которую они не поняли",
    "Помогать людям волонтёром: в махалле, приюте, больнице",
    "Выслушать друга и помочь ему разобраться с проблемой",
    "Заботиться о здоровье других: первая помощь, уход за больными",
    "Заниматься с детьми: вести кружок или игры в лагере",
    "Обсуждать, как сделать жизнь людей в городе лучше",
    "Участвовать в социальных проектах и благотворительных акциях",
  ],
  E: [
    "Организовать мероприятие в школе и вести за собой команду",
    "Придумать идею бизнеса и прикинуть, принесёт ли он доход",
    "Продавать что-то или убеждать людей в своей идее",
    "Выступать на дебатах или в Model UN",
    "Быть старостой, капитаном или президентом клуба",
    "Следить за новостями экономики, политики и стартапов",
    "Вести переговоры и договариваться о выгодных условиях",
  ],
  C: [
    "Составлять планы, расписания и списки дел — и следовать им",
    "Вести учёт: бюджет, таблицы в Excel или Google Sheets",
    "Проверять документы и тексты и находить в них ошибки",
    "Наводить порядок в файлах, заметках и данных",
    "Разбираться в правилах и законах: что можно, а что нельзя",
    "Работать по чёткой инструкции, где важна точность",
    "Считать деньги: расходы семьи, цены, скидки",
  ],
};

export interface CareerItem { id: string; type: Riasec; text: string }

/** Утверждения вперемешку по типам (R, I, A, S, E, C, R, …) — тест не идёт блоками одного типа. */
export const CAREER_ITEMS: CareerItem[] = Array.from({ length: Math.max(...RIASEC.map((r) => ITEMS[r].length)) }, (_, k) =>
  RIASEC.filter((r) => ITEMS[r][k]).map((r) => ({ id: `${r.toLowerCase()}${k + 1}`, type: r, text: ITEMS[r][k] })),
).flat();

/** Шкала ответа: насколько нравится занятие. */
export const CAREER_SCALE: { v: number; label: string }[] = [
  { v: 5, label: "Очень нравится" },
  { v: 4, label: "Скорее да" },
  { v: 3, label: "Не знаю" },
  { v: 2, label: "Скорее нет" },
  { v: 1, label: "Совсем не моё" },
];

/** Сохранённое состояние теста (store.career). */
export interface CareerState {
  /** id утверждения → ответ 1–5. */
  answers: Record<string, number>;
  updatedAt: string;
  /** Когда ученик открыл результат; null — тест ещё идёт. */
  finishedAt?: string | null;
  /** Трёхбуквенный код интересов на момент результата (для Юни и подсказок). */
  code?: string | null;
  /** Направления, которые ученик сделал основным или добавил из результата. */
  chosen?: Major[];
  /** Объяснение результата: ИИ или шаблон без ИИ. */
  explanation?: { text: string; source: "ai" | "rules"; code: string; at: string } | null;
  /** Ученик скрыл подсказку на главной. */
  hintOff?: boolean;
}

const validAnswer = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5;

/** Ответы только по известным утверждениям и только 1–5 (данные из другого устройства или старой версии). */
export function cleanAnswers(a: Record<string, unknown> | null | undefined): Record<string, number> {
  const ids = new Set(CAREER_ITEMS.map((i) => i.id));
  return Object.fromEntries(Object.entries(a ?? {}).filter(([k, v]) => ids.has(k) && validAnswer(v))) as Record<string, number>;
}

export function careerProgress(answers: Record<string, number> | null | undefined): { done: number; total: number } {
  const a = cleanAnswers(answers);
  return { done: CAREER_ITEMS.filter((i) => a[i.id] != null).length, total: CAREER_ITEMS.length };
}

/** Номер первого утверждения без ответа (по порядку теста); все отвечены — длина списка. */
export function nextQuestion(answers: Record<string, number> | null | undefined): number {
  const a = cleanAnswers(answers);
  const i = CAREER_ITEMS.findIndex((x) => a[x.id] == null);
  return i < 0 ? CAREER_ITEMS.length : i;
}

/** Интерес к каждому типу 0–100: средний ответ по отвеченным утверждениям, 1 → 0, 5 → 100; нет ответов — null. */
export function interestScores(answers: Record<string, number> | null | undefined): Record<Riasec, number | null> {
  const a = cleanAnswers(answers);
  const out = {} as Record<Riasec, number | null>;
  for (const r of RIASEC) {
    const vals = CAREER_ITEMS.filter((i) => i.type === r && a[i.id] != null).map((i) => a[i.id]);
    out[r] = vals.length ? Math.round(((vals.reduce((x, y) => x + y, 0) / vals.length - 1) / 4) * 100) : null;
  }
  return out;
}

/** Типы по убыванию интереса; при равенстве — порядок RIASEC. */
export function rankTypes(scores: Record<Riasec, number | null>): Riasec[] {
  return [...RIASEC].sort((a, b) => (scores[b] ?? -1) - (scores[a] ?? -1) || RIASEC.indexOf(a) - RIASEC.indexOf(b));
}

/** Код Холланда — три самых сильных интереса: «IRC». */
export const riasecCode = (scores: Record<Riasec, number | null>) => rankTypes(scores).slice(0, 3).join("");

export type InterestLevel = "high" | "mid" | "low";
export const interestLevel = (s: number | null): InterestLevel => (s == null ? "low" : s >= 67 ? "high" : s >= 45 ? "mid" : "low");
export const INTEREST_LEVEL_RU: Record<InterestLevel, string> = { high: "сильный интерес", mid: "средний интерес", low: "слабый интерес" };

/** Ровный профиль: интересы почти не различаются — порядок направлений слабо подсказывает. */
export function isFlat(scores: Record<Riasec, number | null>): boolean {
  const v = RIASEC.map((r) => scores[r] ?? 0);
  return Math.max(...v) - Math.min(...v) < 15;
}

// ── Навыки из данных ──

/** Предметы табеля → группы навыков. Музыку, физкультуру, технологию и воспитание не учитываем. */
const SKILL_OF: Partial<Record<SubjectKey, SkillKey>> = {
  math: "math", physics: "physics", chemistry: "chemistry", biology: "biology", informatics: "informatics",
  english: "english", foreign: "languages", russian: "languages", native: "languages", literature: "languages",
  history: "humanities", law: "humanities", geography: "humanities", economics: "economics", drawing: "drawing", art: "drawing",
};
export type SkillKey = "math" | "physics" | "chemistry" | "biology" | "informatics" | "english" | "languages" | "humanities" | "economics" | "drawing";
export const SKILL_RU: Record<SkillKey, string> = {
  math: "Математика", physics: "Физика", chemistry: "Химия", biology: "Биология", informatics: "Информатика", english: "Английский",
  languages: "Языки и литература", humanities: "История, право, география", economics: "Экономика", drawing: "Рисование и черчение",
};
/** «сильная математика» — для причин. */
const STRONG_RU: Record<SkillKey, string> = {
  math: "сильная математика", physics: "сильная физика", chemistry: "сильная химия", biology: "сильная биология", informatics: "сильная информатика",
  english: "сильный английский", languages: "сильные языки и литература", humanities: "сильные история и право", economics: "сильная экономика", drawing: "сильные рисование и черчение",
};

/** Навыки, важные для направления (профильные предметы и тесты). */
const MAJOR_SKILLS: Record<Major, SkillKey[]> = {
  cs: ["math", "informatics", "physics"],
  engineering: ["math", "physics", "drawing", "informatics"],
  business: ["math", "economics", "english"],
  economics: ["math", "economics", "english"],
  medicine: ["biology", "chemistry"],
  ir: ["humanities", "english", "languages"],
  design: ["drawing"],
  natural_sciences: ["math", "physics", "chemistry", "biology"],
};

/** Насколько каждое направление опирается на типы интересов (сумма весов — 1). */
export const MAJOR_RIASEC: Record<Major, Partial<Record<Riasec, number>>> = {
  cs: { I: 0.45, C: 0.25, R: 0.2, A: 0.1 },
  engineering: { R: 0.45, I: 0.4, C: 0.15 },
  business: { E: 0.55, S: 0.25, C: 0.2 },
  economics: { I: 0.35, C: 0.35, E: 0.3 },
  medicine: { I: 0.45, S: 0.4, R: 0.15 },
  ir: { E: 0.4, S: 0.35, A: 0.15, C: 0.1 },
  design: { A: 0.65, R: 0.2, E: 0.15 },
  natural_sciences: { I: 0.7, R: 0.2, C: 0.1 },
};

export interface Strength {
  skill: SkillKey;
  label: string;
  /** Откуда известно: «4,8 из 5 в табеле», «SAT Math по моку ≈ 700». */
  evidence: string[];
  level: "strong" | "ok" | "weak";
}

type MockLike = { section: string; status: string; scoreLow?: number; scoreHigh?: number; band?: number; part?: string; mode?: string };
type ScoreLike = { exam: string; sat?: { math?: number | null; rw?: number | null } | null; ielts?: { overall?: number | null } | null };

export interface CareerInput {
  answers: Record<string, number> | null | undefined;
  profile: Profile;
  activities?: ActivityItem[] | null;
  mocks?: MockLike[] | null;
  scores?: ScoreLike[] | null;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Средний балл по группе навыков из табеля (0–100) и подпись по шкале оценок. */
function gradeSkills(items: GradeItem[], scale: GradeScale): Map<SkillKey, { g100: number; text: string }> {
  const by = new Map<SkillKey, number[]>();
  for (const i of items) {
    const k = SKILL_OF[i.key];
    if (!k || !Number.isFinite(i.grade) || i.grade <= 0) continue;
    by.set(k, [...(by.get(k) ?? []), i.grade]);
  }
  return new Map([...by].map(([k, gs]) => [k, { g100: to100(avg(gs), scale), text: gradeText(avg(gs), scale) }]));
}

const mid = (m: MockLike) => Math.round(((m.scoreLow ?? 0) + (m.scoreHigh ?? m.scoreLow ?? 0)) / 2 / 10) * 10;
/** Лучшие баллы по секциям SAT (моки целиком, не части) и IELTS (экзамен, мок, анкета). */
function testSignals(input: CareerInput) {
  const full = (input.mocks ?? []).filter((m) => m.status === "completed" && !m.part);
  const best = (xs: number[]) => (xs.length ? Math.max(...xs) : null);
  const satMathMock = best(full.filter((m) => m.section === "math" && m.scoreLow).map(mid));
  const satRwMock = best(full.filter((m) => m.section === "rw" && m.scoreLow).map(mid));
  const satMathExam = best((input.scores ?? []).map((s) => s.sat?.math ?? null).filter((x): x is number => typeof x === "number"));
  const satRwExam = best((input.scores ?? []).map((s) => s.sat?.rw ?? null).filter((x): x is number => typeof x === "number"));
  const ielts = best([
    input.profile.ielts ?? null,
    ...(input.scores ?? []).map((s) => s.ielts?.overall ?? null),
    ...full.filter((m) => m.section === "reading" && m.band != null).map((m) => m.band!),
  ].filter((x): x is number => typeof x === "number"));
  return { satMathMock, satRwMock, satMathExam, satRwExam, ielts };
}

/** Сильные и слабые стороны по табелю, SAT и IELTS. Без оценок — только по тестам. */
export function careerStrengths(input: CareerInput): Strength[] {
  const g = input.profile.grades;
  const fromGrades = g?.items?.length ? gradeSkills(g.items, g.scale) : new Map<SkillKey, { g100: number; text: string }>();
  const ts = testSignals(input);
  const out = new Map<SkillKey, Strength>();
  const add = (skill: SkillKey, evidence: string, level: Strength["level"]) => {
    const cur = out.get(skill);
    const rank = { strong: 2, ok: 1, weak: 0 } as const;
    if (!cur) out.set(skill, { skill, label: SKILL_RU[skill], evidence: [evidence], level });
    else out.set(skill, { ...cur, evidence: [...cur.evidence, evidence], level: rank[level] > rank[cur.level] ? level : cur.level });
  };
  for (const [k, v] of fromGrades) add(k, `${v.text} в табеле`, v.g100 >= 85 ? "strong" : v.g100 >= 70 ? "ok" : "weak");
  const math = ts.satMathExam ?? ts.satMathMock;
  if (math != null) add("math", ts.satMathExam != null ? `SAT Math ${ts.satMathExam}` : `SAT Math по моку ≈ ${ts.satMathMock}`, math >= 650 ? "strong" : math >= 500 ? "ok" : "weak");
  const rw = ts.satRwExam ?? ts.satRwMock;
  if (rw != null) add("english", ts.satRwExam != null ? `SAT Reading and Writing ${ts.satRwExam}` : `SAT Reading and Writing по моку ≈ ${ts.satRwMock}`, rw >= 650 ? "strong" : rw >= 500 ? "ok" : "weak");
  if (ts.ielts != null) add("english", `IELTS ${String(ts.ielts).replace(".", ",")}`, ts.ielts >= 6.5 ? "strong" : ts.ielts >= 5.5 ? "ok" : "weak");
  const order = { strong: 0, ok: 1, weak: 2 } as const;
  return [...out.values()].sort((a, b) => order[a.level] - order[b.level] || SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill));
}
const SKILL_ORDER = Object.keys(SKILL_RU) as SkillKey[];

// ── Опыт: олимпиады, награды и активности по теме направления ──

/** Начала слов (ru/uz/en): слово текста начинается с них. Короткие (до 3 букв) — только целым словом. */
const SIGNALS: Record<Major, string[]> = {
  cs: ["программ", "информат", "python", "java", "хакатон", "hackathon", "codeforces", "робот", "robot", "сайт", "website", "бот", "приложен", "app", "ии", "ai", "ml", "it", "dasturlash", "kod", "код", "coding", "computer", "informatika"],
  engineering: ["инженер", "engineer", "робот", "robot", "arduino", "механ", "электрон", "electron", "конструир", "чертёж", "чертеж", "3d", "muhandis", "физик", "physics", "fizika"],
  business: ["бизнес", "business", "biznes", "стартап", "startup", "предприним", "entrepreneur", "tadbirkor", "маркетинг", "marketing", "продаж", "smm", "магазин"],
  economics: ["эконом", "econom", "iqtisod", "финанс", "financ", "moliya", "инвест", "invest", "бухгалт", "банк", "bank"],
  medicine: ["медиц", "medic", "tibbiy", "биолог", "biolog", "хими", "chemi", "kimyo", "больниц", "hospital", "врач", "doctor", "shifokor", "здоров", "health", "первая помощь", "first aid"],
  ir: ["mun", "model un", "дебат", "debat", "истори", "histor", "tarix", "право", "law", "huquq", "международ", "internation", "xalqaro", "дипломат", "diplomat", "полит", "politic"],
  design: ["дизайн", "design", "dizayn", "рисун", "рисова", "draw", "архитект", "architect", "arxitekt", "фото", "photo", "art", "искусств", "illustr", "figma", "видео", "video", "монтаж"],
  natural_sciences: ["физик", "physic", "fizika", "хими", "chemi", "kimyo", "биолог", "biolog", "математ", "math", "matemat", "исследован", "research", "tadqiqot", "наук", "scien", "астроном", "astronom", "эколог", "ecolog"],
};

const words = (s: string): string[] => s.toLowerCase().replace(/[ʻʼ‘’`´]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
/** Есть ли в тексте признак направления: начало слова для длинных признаков, целое слово — для коротких. */
export function mentions(text: string, major: Major): boolean {
  const low = text.toLowerCase();
  const ws = words(text);
  return SIGNALS[major].some((k) => (k.includes(" ") ? low.includes(k) : k.length <= 3 ? ws.includes(k) : ws.some((w) => w.startsWith(k))));
}

const LEVEL_RANK = { school: 1, city: 2, region: 2, national: 3, international: 4 } as const;
const LEVEL_RU = { school: "школа", city: "город", region: "область", national: "республика", international: "международный уровень" } as const;

/** Опыт по направлению: активности и награды по теме, олимпиады из анкеты. Сила 0–100 и подписи для причин. */
export function experienceFor(input: CareerInput, major: Major): { power: number; notes: string[] } {
  const items = (input.activities ?? []).filter((i) => i.title?.trim() && mentions(`${i.title} ${i.organization ?? ""} ${i.description ?? ""}`, major));
  const honors = items.filter((i) => i.kind === "honor");
  const acts = items.filter((i) => i.kind === "activity");
  const top = honors.map((h) => h.level).filter(Boolean).sort((a, b) => LEVEL_RANK[b!] - LEVEL_RANK[a!])[0];
  const text = input.profile.achievementsText ?? "";
  const fromProfile = text.trim() && mentions(text, major) && input.profile.bestAchievementLevel !== "none";
  const notes: string[] = [];
  if (honors.length) notes.push(top ? `награды по теме (${LEVEL_RU[top]})` : `награды по теме: ${honors.length}`);
  else if (fromProfile) notes.push("достижения по теме из анкеты");
  if (acts.length) notes.push(acts.length === 1 ? "есть активность по теме" : `активностей по теме: ${acts.length}`);
  const power = Math.min(100, acts.length * 25 + honors.length * 20 + (top ? LEVEL_RANK[top] * 10 : 0) + (fromProfile && !honors.length ? 25 : 0));
  return { power, notes };
}

// ── Профессии: RIASEC × направление ──

export interface Profession { name: string; code: string }
/** Профессии по направлениям с кодом Холланда (1–2 главные буквы). Подбираются под код ученика. */
export const PROFESSIONS: Record<Major, Profession[]> = {
  cs: [
    { name: "Разработчик программ", code: "IC" }, { name: "Аналитик данных", code: "IC" }, { name: "Специалист по кибербезопасности", code: "IR" },
    { name: "Разработчик игр", code: "AI" }, { name: "Дизайнер интерфейсов (UX/UI)", code: "AI" }, { name: "Менеджер IT-продукта", code: "EI" },
    { name: "Инженер встроенных систем и роботов", code: "RI" }, { name: "Системный администратор, DevOps", code: "RC" },
    { name: "Исследователь в области ИИ", code: "I" }, { name: "Преподаватель информатики", code: "SI" },
  ],
  engineering: [
    { name: "Инженер-механик", code: "RI" }, { name: "Инженер-электрик, энергетик", code: "RI" }, { name: "Инженер-строитель", code: "RC" },
    { name: "Инженер возобновляемой энергетики", code: "IR" }, { name: "Инженер-технолог на производстве", code: "RC" },
    { name: "Горный инженер, геолог-разведчик", code: "R" }, { name: "Инженер-эколог, водные ресурсы", code: "IR" },
    { name: "Авиа- и автоинженер", code: "RI" }, { name: "Руководитель инженерных проектов", code: "ER" }, { name: "Промышленный дизайнер", code: "AR" },
  ],
  business: [
    { name: "Предприниматель, основатель стартапа", code: "E" }, { name: "Маркетолог", code: "EA" }, { name: "Менеджер проектов", code: "EC" },
    { name: "Специалист по продажам и развитию", code: "ES" }, { name: "HR-специалист", code: "SE" }, { name: "Бизнес-аналитик", code: "CI" },
    { name: "Логист", code: "CE" }, { name: "Менеджер в туризме и гостиничном деле", code: "ES" }, { name: "SMM-специалист", code: "AE" },
  ],
  economics: [
    { name: "Экономист-аналитик", code: "IC" }, { name: "Финансовый аналитик", code: "CI" }, { name: "Бухгалтер, аудитор", code: "C" },
    { name: "Специалист банка", code: "CE" }, { name: "Инвестиционный аналитик", code: "EI" }, { name: "Специалист по рискам, актуарий", code: "IC" },
    { name: "Экономист в госсекторе или международной организации", code: "IS" }, { name: "Аналитик в финтехе", code: "IC" },
  ],
  medicine: [
    { name: "Врач", code: "IS" }, { name: "Стоматолог", code: "IR" }, { name: "Фармацевт", code: "IC" }, { name: "Медсестра, медбрат", code: "SR" },
    { name: "Биотехнолог", code: "IR" }, { name: "Психолог", code: "SI" }, { name: "Специалист общественного здоровья", code: "SE" },
    { name: "Врач лабораторной диагностики", code: "IC" }, { name: "Ветеринар", code: "RI" }, { name: "Реабилитолог, физиотерапевт", code: "SR" },
  ],
  ir: [
    { name: "Дипломат", code: "ES" }, { name: "Юрист", code: "EC" }, { name: "Сотрудник международной организации", code: "SE" },
    { name: "Журналист-международник", code: "AE" }, { name: "Переводчик", code: "CA" }, { name: "Аналитик международной политики", code: "IE" },
    { name: "Специалист по правам человека", code: "SE" }, { name: "Специалист по международной торговле", code: "EC" }, { name: "Госслужащий", code: "CE" },
  ],
  design: [
    { name: "Архитектор", code: "AR" }, { name: "Графический дизайнер", code: "A" }, { name: "Дизайнер интерфейсов (UX/UI)", code: "AI" },
    { name: "Дизайнер интерьеров", code: "AE" }, { name: "Урбанист, ландшафтный архитектор", code: "AI" }, { name: "Моушн-дизайнер, аниматор", code: "A" },
    { name: "Дизайнер одежды", code: "AR" }, { name: "Арт-директор", code: "AE" }, { name: "Промышленный дизайнер", code: "AR" },
  ],
  natural_sciences: [
    { name: "Учёный-исследователь", code: "I" }, { name: "Физик, астрофизик", code: "I" }, { name: "Химик-технолог", code: "IR" },
    { name: "Биолог, генетик", code: "IR" }, { name: "Эколог", code: "IS" }, { name: "Математик, аналитик", code: "IC" },
    { name: "Геолог", code: "RI" }, { name: "Агроном, агротехнолог", code: "RI" }, { name: "Учитель естественных наук", code: "SI" },
  ],
};

/**
 * Профессии направления под код ученика: буква профессии, которая есть в коде, весит 3, 2 или 1 по месту в коде
 * (главная буква профессии — вдвое); при равенстве — порядок списка.
 */
export function professionsFor(major: Major, code: string, n = 4): Profession[] {
  const w = (c: string) => [...c].reduce((s, ch, i) => s + (code.includes(ch) ? (3 - code.indexOf(ch)) * (i === 0 ? 2 : 1) : 0), 0);
  return PROFESSIONS[major].map((p, i) => ({ p, i, s: w(p.code) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((x) => x.p);
}

// ── Что попробовать: олимпиады, курсы и проекты на платформе ──

export interface TryItem { title: string; text: string; href: string }
export const TRIES: Record<Major, TryItem[]> = {
  cs: [
    { title: "Олимпиады и хакатоны", text: "Codeforces, хакатоны и олимпиады по информатике — в ивентах и онлайн-ивентах под твой профиль.", href: "/events" },
    { title: "Свой проект", text: "Сайт, бот или приложение для школы — найди команду в комьюнити и добавь проект в активности.", href: "/community" },
    { title: "SAT Math", text: "Математика нужна почти везде в IT: уроки и моки SAT Math.", href: "/lessons" },
  ],
  engineering: [
    { title: "Робототехника и хакатоны", text: "Командные соревнования и инженерные хакатоны — в ивентах.", href: "/events" },
    { title: "SAT Math", text: "Инженерные программы смотрят на математику: уроки и моки SAT Math с калькулятором.", href: "/mocks" },
    { title: "Проект руками", text: "Собери устройство или модель и опиши его в активностях — так, как его прочтёт приёмная комиссия.", href: "/activities" },
  ],
  business: [
    { title: "Своё маленькое дело", text: "Ярмарка, онлайн-магазин, школьный проект — опиши результат цифрами в активностях.", href: "/activities" },
    { title: "Дебаты и бизнес-кейсы", text: "MUN, дебаты и кейс-чемпионаты — в ивентах.", href: "/events" },
    { title: "Команда для стартапа", text: "Проекты «ищу команду» — в комьюнити.", href: "/community" },
  ],
  economics: [
    { title: "Олимпиада по экономике", text: "Олимпиады и конкурсы по экономике и финансовой грамотности — в ивентах.", href: "/events" },
    { title: "SAT Math", text: "Экономика — это много математики и графиков: уроки и моки SAT Math.", href: "/lessons" },
    { title: "Исследование на данных", text: "Посчитай что-то реальное: цены, бюджет школы, опрос — и опиши это в активностях.", href: "/activities" },
  ],
  medicine: [
    { title: "Олимпиады по биологии и химии", text: "Профильные олимпиады и летние школы — в ивентах.", href: "/events" },
    { title: "Волонтёрство", text: "Больница, дом престарелых, первая помощь — опиши, что ты делал(а), в активностях.", href: "/activities" },
    { title: "Английский для медицины", text: "Медицинские программы за рубежом обычно на английском: тренируй IELTS.", href: "/mocks" },
  ],
  ir: [
    { title: "Model UN и дебаты", text: "MUN, дебаты и конференции — в ивентах.", href: "/events" },
    { title: "IELTS Speaking", text: "Дипломатам и юристам нужна свободная речь: тренируй Speaking голосом.", href: "/mocks/speaking" },
    { title: "Эссе", text: "Пиши и проверяй эссе: аргументы и ясный стиль — основа профессии.", href: "/essays" },
  ],
  design: [
    { title: "Портфолио", text: "Собери работы на своём сайте-портфолио — его можно приложить к заявке.", href: "/portfolio" },
    { title: "Конкурсы и выставки", text: "Творческие конкурсы и летние школы — в ивентах.", href: "/events" },
    { title: "Проект для других", text: "Афиша, логотип или оформление для школьного клуба — найди заказчиков и команду в комьюнити.", href: "/community" },
  ],
  natural_sciences: [
    { title: "Олимпиады", text: "Олимпиады по математике, физике, химии и биологии — в ивентах.", href: "/events" },
    { title: "Своё исследование", text: "Маленький эксперимент или проект с данными — найди наставника и команду в комьюнити.", href: "/community" },
    { title: "Научная лексика", text: "Флеш-карточки со словами и формулами — по 10 минут в день.", href: "/flashcards" },
  ],
};

// ── Направления ──

export type DirectionLevel = "strong" | "possible" | "weak";
export const DIRECTION_LEVEL_RU: Record<DirectionLevel, string> = { strong: "Очень похоже на тебя", possible: "Стоит попробовать", weak: "Пока не похоже" };

export interface Direction {
  major: Major;
  label: string;
  level: DirectionLevel;
  /** Первая строка — главная причина («интерес к исследованиям + сильная математика»), дальше — подробности. */
  reasons: string[];
  /** На что обратить внимание: слабый профильный предмет. */
  cautions: string[];
  professions: Profession[];
  tries: TryItem[];
  /** Только для порядка, на экран не выводится (никаких процентов совпадения). */
  sortKey: number;
}

export interface CareerResult {
  scores: Record<Riasec, number>;
  code: string;
  types: Riasec[];
  flat: boolean;
  strengths: Strength[];
  directions: Direction[];
  /** Каких данных не хватает для точности: оценки, моки. */
  missing: ("grades" | "tests" | "activities")[];
}

/** Интерес к направлению 0–100: взвешенная сумма интересов по типам. */
export function interestFit(scores: Record<Riasec, number | null>, major: Major): number {
  return Math.round(Object.entries(MAJOR_RIASEC[major]).reduce((s, [r, w]) => s + (scores[r as Riasec] ?? 0) * (w ?? 0), 0));
}

/** Результат теста: null, пока ответы не на все утверждения. */
export function careerResult(input: CareerInput): CareerResult | null {
  const { done, total } = careerProgress(input.answers);
  if (done < total) return null;
  const raw = interestScores(input.answers);
  const scores = Object.fromEntries(RIASEC.map((r) => [r, raw[r] ?? 0])) as Record<Riasec, number>;
  const types = rankTypes(raw);
  const code = types.slice(0, 3).join("");
  const strengths = careerStrengths(input);
  const sMap = new Map(strengths.map((s) => [s.skill, s]));
  const g = input.profile.grades;
  const gSkills = g?.items?.length ? gradeSkills(g.items, g.scale) : new Map<SkillKey, { g100: number; text: string }>();
  const ts = testSignals(input);

  const directions = MAJORS.map((major): Direction => {
    const interest = interestFit(scores, major);
    // Учёба: средний по профильным навыкам из табеля; математика без оценок — по SAT Math.
    const keys = MAJOR_SKILLS[major];
    const marks = keys.map((k) => gSkills.get(k)?.g100).filter((x): x is number => x != null);
    const satMath = ts.satMathExam ?? ts.satMathMock;
    if (keys.includes("math") && !gSkills.has("math") && satMath != null) marks.push(Math.max(0, Math.min(100, ((satMath - 200) / 600) * 100)));
    const academic = marks.length ? avg(marks) : null;
    const exp = experienceFor(input, major);
    const acadPart = academic == null ? null : Math.max(0, Math.min(100, (academic - 60) * 2.5));
    const sortKey = acadPart == null ? interest * 0.85 + exp.power * 0.15 : interest * 0.65 + acadPart * 0.25 + exp.power * 0.1;

    // Причины: главный интерес направления, сильный профильный предмет или тест, опыт.
    const mainTypes = Object.entries(MAJOR_RIASEC[major])
      .map(([r, w]) => ({ r: r as Riasec, v: (scores[r as Riasec] ?? 0) * (w ?? 0), s: scores[r as Riasec] ?? 0 }))
      .filter((x) => x.s >= 60)
      .sort((a, b) => b.v - a.v);
    const interestReasons = mainTypes.slice(0, 2).map((x) => RIASEC_INFO[x.r].reason);
    const strongSkills = keys.map((k) => sMap.get(k)).filter((s): s is Strength => Boolean(s && s.level === "strong"));
    // Подробности сильных предметов: «математика: 4,8 из 5 в табеле» (слово «сильная» уже в главной причине).
    const skillReasons = strongSkills.map((s) => `${s.label.toLowerCase()}: ${s.evidence.join(", ")}`);
    const head = [interestReasons[0], strongSkills[0] ? STRONG_RU[strongSkills[0].skill] : exp.notes[0]].filter(Boolean).join(" + ");
    const reasons = [
      head || (interest >= 45 ? "интересы частично совпадают с этим направлением" : "интересы пока не совпадают с этим направлением"),
      ...interestReasons.slice(1),
      ...skillReasons,
      ...exp.notes.filter((n) => !head.includes(n)),
    ];
    const cautions = keys
      .map((k) => sMap.get(k))
      .filter((s): s is Strength => Boolean(s && s.level === "weak"))
      .map((s) => `${s.label}: ${s.evidence[0]} — это профильный предмет, его стоит подтянуть`);
    const level: DirectionLevel = interest >= 65 && (academic == null || academic >= 75) ? "strong" : interest >= 45 ? "possible" : "weak";
    return { major, label: t.majors[major], level, reasons: [...new Set(reasons)], cautions, professions: professionsFor(major, code), tries: TRIES[major], sortKey: Math.round(sortKey * 10) / 10 };
  }).sort((a, b) => b.sortKey - a.sortKey || MAJORS.indexOf(a.major) - MAJORS.indexOf(b.major));

  const missing: CareerResult["missing"] = [];
  if (!g?.items?.length) missing.push("grades");
  if (ts.satMathMock == null && ts.satMathExam == null && ts.ielts == null) missing.push("tests");
  if (!(input.activities ?? []).length) missing.push("activities");
  return { scores, code, types, flat: isFlat(raw), strengths, directions, missing };
}

// ── Направления в профиле: кнопки «Сделать основным» и «Добавить направлением» ──

type Majors = Pick<Profile, "major" | "majors">;

/** Сделать направление основным. Если направлений уже максимум, последнее уходит — его возвращаем, чтобы предупредить. */
export function makeMainMajor(p: Majors, m: Major): { patch: Majors; dropped: Major | null } {
  const chosen = profileMajors(p);
  const next = [m, ...chosen.filter((x) => x !== m)];
  const dropped = next.length > MAX_MAJORS ? next[next.length - 1] : null;
  const list = next.slice(0, MAX_MAJORS);
  return { patch: { major: list[0], majors: list }, dropped };
}

/** Добавить направление (не основным). null — уже выбрано или выбрано максимум направлений. */
export function addMajor(p: Majors, m: Major): Majors | null {
  const chosen = profileMajors(p);
  if (chosen.includes(m) || chosen.length >= MAX_MAJORS) return null;
  const list = [...chosen, m];
  return { major: list[0], majors: list };
}

/** Запомнить выбранное из результата направление (для Юни), без повторов. */
export const withChosen = (c: CareerState, m: Major): CareerState => ({ ...c, chosen: [...new Set([...(c.chosen ?? []), m])], updatedAt: new Date().toISOString() });

/**
 * Подсказка на главной: ученику, который ещё не определился (выбрал 3–4 направления или учится в 8–9 классе),
 * пока тест не пройден и подсказку не скрыли. Начатый тест — «продолжить».
 */
export function careerHint(p: Pick<Profile, "major" | "majors" | "grade">, c: CareerState | null | undefined): "start" | "continue" | null {
  if (c?.finishedAt || c?.hintOff) return null;
  const started = careerProgress(c?.answers).done > 0;
  if (started) return "continue";
  return profileMajors(p).length >= 3 || p.grade <= 9 ? "start" : null;
}

/** Строка для Юни: код интересов и выбранные направления. Только итоги — без ответов на утверждения. */
export function careerLine(c: CareerState | null | undefined): string | null {
  if (!c?.finishedAt || !c.code || !/^[RIASEC]{3}$/.test(c.code)) return null;
  const names = [...c.code].map((r) => RIASEC_INFO[r as Riasec].name.toLowerCase()).join(", ");
  const chosen = (c.chosen ?? []).filter((m) => (MAJORS as readonly string[]).includes(m)).map((m) => t.majors[m]);
  return `ПРОФОРИЕНТАЦИЯ (тест интересов RIASEC — ориентир, не вердикт): код ${c.code} — ${names}${chosen.length ? `; по итогам теста ученик выбрал направления: ${chosen.join(", ")}` : "; направления по итогам теста ещё не выбирал"}.`;
}

/** Объяснение без ИИ: код, два ближайших направления с причинами и напоминание, что это ориентир. */
export function careerTemplate(r: CareerResult): string {
  const names = r.types.slice(0, 3).map((x) => RIASEC_INFO[x].name.toLowerCase()).join(", ");
  const top = r.directions.slice(0, 2);
  const parts = [
    `Твой код интересов — ${r.code}: ${names}.`,
    r.flat
      ? "Интересы пока ровные — ни один тип не выделяется. Так часто бывает: попробуй разные занятия и пройди тест снова через пару месяцев."
      : `${RIASEC_INFO[r.types[0]].about}`,
    top[0] ? `Ближе всего — ${top[0].label}: ${top[0].reasons[0]}.` : "",
    top[1] ? `Дальше — ${top[1].label}${top[1].reasons[0] === top[0]?.reasons[0] ? ", по тем же причинам" : `: ${top[1].reasons[0]}`}.` : "",
    r.missing.includes("grades") ? "Добавь оценки по предметам в профиле — тогда учтём и учёбу." : "",
    "Это ориентир, а не вердикт: проверь интерес делом — олимпиадой, кружком или своим проектом.",
  ];
  return parts.filter(Boolean).join(" ");
}

/** Слияние двух копий теста (браузер и аккаунт): свежее по updatedAt. */
export function mergeCareer(a: CareerState | undefined, b: CareerState | undefined): CareerState | undefined {
  if (!a || !b) return a ?? b;
  return (b.updatedAt ?? "") > (a.updatedAt ?? "") ? b : a;
}

/** Что уходит ИИ для объяснения: итоги кода (код, три направления с причинами, сильные стороны), без ответов теста. */
export interface CareerSummary {
  code: string;
  flat: boolean;
  directions: { major: Major; level: DirectionLevel; reasons: string[] }[];
  strengths: { label: string; level: Strength["level"]; evidence: string[] }[];
  missing: CareerResult["missing"];
}
export function careerSummary(r: CareerResult): CareerSummary {
  return {
    code: r.code,
    flat: r.flat,
    directions: r.directions.slice(0, 3).map((d) => ({ major: d.major, level: d.level, reasons: [...d.reasons.slice(0, 3), ...d.cautions.slice(0, 1)] })),
    strengths: r.strengths.slice(0, 6).map((s) => ({ label: s.label, level: s.level, evidence: s.evidence.slice(0, 3) })),
    missing: r.missing,
  };
}

/** Текст объяснения ИИ: без разметки и без предложений с процентами и «шансами» (их не показываем). */
export function cleanCareerText(text: string): string {
  return text
    .replace(/[*_#`]/g, "")
    .split(/(?<=[.!?…])\s+/)
    .filter((s) => !/%|процент|percent|foiz|шанс|chance|shans/i.test(s))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 900);
}
