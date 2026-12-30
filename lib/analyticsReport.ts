// Метрика в админке: периоды, ряды по дням/часам, функции продукта, источники, воронка, удержание — чистые расчёты
// поверх сырых сумм из базы (lib/server/analytics.ts → функции analytics_* в миграции 0048). С тестами.

export type Period = "today" | "7d" | "30d" | "90d";
export const PERIODS: { id: Period; label: string; days: number }[] = [
  { id: "today", label: "Сегодня", days: 1 },
  { id: "7d", label: "7 дней", days: 7 },
  { id: "30d", label: "30 дней", days: 30 },
  { id: "90d", label: "90 дней", days: 90 },
];
export const isPeriod = (v: unknown): v is Period => PERIODS.some((p) => p.id === v);

/** Ташкент — UTC+5 круглый год (без перехода на летнее время). */
export const TZ = "Asia/Tashkent";
const TZ_MS = 5 * 3600_000;
const DAY = 86400_000;
const HOUR = 3600_000;

export type Bucket = "hour" | "day";
export type Range = { from: number; to: number; prevFrom: number; prevTo: number; bucket: Bucket; keys: string[]; prevKeys: string[] };

/** Ключ корзины в местном времени Ташкента: «2026-12-29T14» (у дней час — 00), как to_char в SQL. */
export function bucketKey(t: number, bucket: Bucket): string {
  const local = new Date(Math.floor((t + TZ_MS) / (bucket === "hour" ? HOUR : DAY)) * (bucket === "hour" ? HOUR : DAY));
  return local.toISOString().slice(0, 13);
}

/** Полночь по Ташкенту для момента t (UTC, мс). */
export const tashkentMidnight = (t: number) => Math.floor((t + TZ_MS) / DAY) * DAY - TZ_MS;

/**
 * Период и прошлый период той же длины. «Сегодня» — с полуночи до сейчас по часам, прошлый — вчера за те же часы;
 * N дней — N календарных дней, включая сегодня, прошлый — N дней до них (тоже до того же часа).
 */
export function periodRange(period: Period, now: number): Range {
  const days = PERIODS.find((p) => p.id === period)?.days ?? 7;
  const bucket: Bucket = period === "today" ? "hour" : "day";
  const from = tashkentMidnight(now) - (days - 1) * DAY;
  const shift = days * DAY;
  const step = bucket === "hour" ? HOUR : DAY;
  const keys: string[] = [];
  const prevKeys: string[] = [];
  for (let t = from; t < now; t += step) {
    keys.push(bucketKey(t, bucket));
    prevKeys.push(bucketKey(t - shift, bucket));
  }
  return { from, to: now, prevFrom: from - shift, prevTo: now - shift, bucket, keys, prevKeys };
}

export type SeriesRow = { b: string; visitors: number; sessions: number; pageviews: number; new_users: number; errors: number };
export type SeriesMetric = "visitors" | "sessions" | "pageviews" | "new_users" | "errors";
export type SeriesPoint = { key: string; prevKey: string } & Record<SeriesMetric, number> & { prev: Record<SeriesMetric, number> };

const zero = (): Record<SeriesMetric, number> => ({ visitors: 0, sessions: 0, pageviews: 0, new_users: 0, errors: 0 });

/** Ряды текущего и прошлого периода в одну сетку корзин: пустые корзины — нули, лишние — отбрасываются. */
export function alignSeries(range: Pick<Range, "keys" | "prevKeys">, cur: SeriesRow[], prev: SeriesRow[]): SeriesPoint[] {
  const pick = (rows: SeriesRow[]) => new Map(rows.map((r) => [r.b.slice(0, 13), r]));
  const c = pick(cur);
  const p = pick(prev);
  const take = (r: SeriesRow | undefined) => {
    const z = zero();
    if (!r) return z;
    for (const k of Object.keys(z) as SeriesMetric[]) z[k] = Number(r[k]) || 0;
    return z;
  };
  return range.keys.map((key, i) => ({ key, prevKey: range.prevKeys[i], ...take(c.get(key)), prev: take(p.get(range.prevKeys[i])) }));
}

// ——— Показатели ———

export type Kpis = {
  visitors: number;
  known_visitors: number;
  sessions: number;
  pageviews: number;
  duration_ms: number;
  bounces: number;
  events: number;
  platforms: Partial<Record<"web" | "app" | "tg", number>>;
  new_users: number;
  questionnaires: number;
  active_accounts: number;
  trials: number;
  payments: number;
  payments_approved: number;
  tickets: number;
  applications: number;
  mock_attempts: number;
  app_errors: number;
};

export const EMPTY_KPIS: Kpis = {
  visitors: 0, known_visitors: 0, sessions: 0, pageviews: 0, duration_ms: 0, bounces: 0, events: 0, platforms: {},
  new_users: 0, questionnaires: 0, active_accounts: 0, trials: 0, payments: 0, payments_approved: 0, tickets: 0,
  applications: 0, mock_attempts: 0, app_errors: 0,
};

export function normKpis(raw: unknown): Kpis {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...EMPTY_KPIS, platforms: {} } as Kpis;
  for (const k of Object.keys(EMPTY_KPIS) as (keyof Kpis)[]) {
    if (k === "platforms") continue;
    (out[k] as number) = Number(r[k]) || 0;
  }
  const pf = r.platforms && typeof r.platforms === "object" ? (r.platforms as Record<string, unknown>) : {};
  for (const k of ["web", "app", "tg"] as const) if (pf[k] != null) out.platforms[k] = Number(pf[k]) || 0;
  return out;
}

/** Производные: среднее время сеанса, страниц за сеанс, доля отказов, доля приложения. */
export function derived(k: Kpis) {
  const s = k.sessions;
  const app = (k.platforms.app ?? 0) + (k.platforms.tg ?? 0);
  return {
    avgSessionMs: s ? k.duration_ms / s : 0,
    pagesPerSession: s ? k.pageviews / s : 0,
    bounceRate: s ? k.bounces / s : 0,
    appShare: s ? (k.platforms.app ?? 0) / s : 0,
    tgShare: s ? (k.platforms.tg ?? 0) / s : 0,
    nonWebShare: s ? app / s : 0,
    questionnaireRate: k.new_users ? k.questionnaires / k.new_users : 0,
  };
}

export type Delta = { kind: "pct"; value: number } | { kind: "pp"; value: number } | { kind: "new" } | { kind: "none" };

/** Изменение к прошлому периоду: в процентах (для количеств) или в процентных пунктах (для долей). */
export function delta(cur: number, prev: number, share = false): Delta {
  if (share) return cur === 0 && prev === 0 ? { kind: "none" } : { kind: "pp", value: Math.round((cur - prev) * 1000) / 10 };
  if (prev === 0) return cur === 0 ? { kind: "none" } : { kind: "new" };
  return { kind: "pct", value: Math.round(((cur - prev) / prev) * 1000) / 10 };
}

export function deltaText(d: Delta): string {
  if (d.kind === "none") return "без изменений";
  if (d.kind === "new") return "новое";
  const v = d.value;
  const sign = v > 0 ? "+" : v < 0 ? "−" : "±";
  const abs = Math.abs(v).toLocaleString("ru-RU", { maximumFractionDigits: 1 });
  return `${sign}${abs}${d.kind === "pct" ? "%" : " п. п."}`;
}

/** Хорошо ли изменение: для отказов и ошибок рост — плохо. */
export function deltaTone(d: Delta, lowerIsBetter = false): "up" | "down" | "flat" {
  if (d.kind === "none") return "flat";
  if (d.kind === "new") return lowerIsBetter ? "down" : "up";
  if (Math.abs(d.value) < 0.5) return "flat";
  return d.value > 0 !== lowerIsBetter ? "up" : "down";
}

/** «2 мин 14 с», «45 с», «1 ч 05 мин». */
export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} с`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин ${String(s % 60).padStart(2, "0")} с`;
  return `${Math.floor(m / 60)} ч ${String(m % 60).padStart(2, "0")} мин`;
}

export const fmtInt = (n: number) => Math.round(n).toLocaleString("ru-RU");
export const fmtPct = (x: number, digits = 1) => `${(x * 100).toLocaleString("ru-RU", { maximumFractionDigits: digits })}%`;

/** Подпись корзины: «29 дек» или «14:00». */
export function bucketLabel(key: string, bucket: Bucket): string {
  if (bucket === "hour") return `${key.slice(11, 13)}:00`;
  const months = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  return `${Number(key.slice(8, 10))} ${months[Number(key.slice(5, 7)) - 1] ?? ""}`;
}

// ——— Функции продукта ———

export type Feature = { key: string; label: string; prefixes: string[]; events?: string[]; product?: boolean };

/** Разделы сайта и приложения: адрес → функция (берётся самый длинный совпавший префикс), события → функция. */
export const FEATURES: Feature[] = [
  { key: "landing", label: "Главная (лендинг)", prefixes: ["/"] },
  { key: "quiz", label: "Анкета", prefixes: ["/quiz"], events: ["profile_complete"] },
  { key: "login", label: "Вход и регистрация", prefixes: ["/login", "/app-login"], events: ["login"] },
  { key: "dashboard", label: "Главная кабинета", prefixes: ["/dashboard"], product: true },
  { key: "mocks", label: "Моки SAT и IELTS", prefixes: ["/mocks"], events: ["mock_start", "mock_complete", "score_analyze"], product: true },
  { key: "speaking", label: "IELTS Speaking", prefixes: ["/mocks/speaking"], events: ["speaking_start", "speaking_done"], product: true },
  { key: "interview", label: "Симулятор интервью", prefixes: ["/interview"], events: ["interview_start", "interview_done"], product: true },
  { key: "calculator", label: "Калькулятор Desmos", prefixes: ["/mocks/calculator"], product: true },
  { key: "advisor", label: "Юни (AI Advisor)", prefixes: ["/assistant", "/chat"], events: ["ai_question"], product: true },
  { key: "programs", label: "Подбор вузов", prefixes: ["/programs"], events: ["lead_submit", "program_add"], product: true },
  { key: "roadmap", label: "Дорожная карта", prefixes: ["/roadmap"], product: true },
  { key: "essays", label: "Эссе", prefixes: ["/essays"], events: ["essay_create", "essay_review", "essay_practice"], product: true },
  { key: "activities", label: "Активности и награды", prefixes: ["/activities"], events: ["activity_add", "activity_grade"], product: true },
  { key: "review", label: "Разбор заявки", prefixes: ["/review"], events: ["app_review"], product: true },
  { key: "career", label: "Профориентация", prefixes: ["/career"], events: ["career_test"], product: true },
  { key: "diary", label: "Дневник", prefixes: ["/diary"], events: ["school_connect_open", "school_connect_done"], product: true },
  { key: "events", label: "Ивенты", prefixes: ["/events", "/e"], events: ["online_event_plan", "online_event_open", "event_join", "event_invite"], product: true },
  { key: "lessons", label: "Уроки", prefixes: ["/lessons"], events: ["lesson_quiz"], product: true },
  { key: "mistakes", label: "Повторение ошибок", prefixes: ["/lessons/review"], events: ["review_start"], product: true },
  { key: "notes", label: "Заметки к урокам", prefixes: ["/lessons/notes"], product: true },
  { key: "flashcards", label: "Флеш-карточки", prefixes: ["/flashcards"], events: ["flash_deck_create", "flash_day"], product: true },
  { key: "portfolio", label: "Портфолио", prefixes: ["/portfolio"], events: ["portfolio_publish"], product: true },
  { key: "community", label: "Комьюнити", prefixes: ["/community", "/f"], events: ["community_post", "community_message", "community_org_create", "friend_request", "friend_accept"], product: true },
  { key: "coins", label: "UniCoins", prefixes: ["/coins"], product: true },
  { key: "pricing", label: "Тарифы и Pro", prefixes: ["/pricing"], events: ["pro_payment"], product: true },
  { key: "profile", label: "Профиль", prefixes: ["/profile"], events: ["telegram_link_start", "avatar_set"], product: true },
  { key: "notifications", label: "Уведомления", prefixes: ["/notifications"], product: true },
  { key: "timer", label: "Таймер учёбы", prefixes: ["/timer"], product: true },
  { key: "support", label: "Поддержка", prefixes: ["/support"], product: true },
  { key: "parent", label: "Кабинет родителя", prefixes: ["/parent", "/join"], product: true },
  { key: "blog", label: "Блог", prefixes: ["/blog"] },
  { key: "courses", label: "Бесплатные курсы", prefixes: ["/courses"] },
  { key: "demo", label: "Демо", prefixes: ["/demo"], events: ["demo_start"] },
  { key: "team", label: "Команда", prefixes: ["/team"] },
  { key: "privacy", label: "Конфиденциальность", prefixes: ["/privacy"] },
  { key: "publicPortfolio", label: "Опубликованные портфолио", prefixes: ["/p"] },
  { key: "cert", label: "Проверка сертификата", prefixes: ["/cert"] },
  { key: "tg", label: "Вход в мини-приложение Telegram", prefixes: ["/tg"] },
];

/** Пары «функция — префикс» для SQL (analytics_report сам выбирает самый длинный префикс). */
export const featurePrefixes = () => FEATURES.flatMap((f) => f.prefixes.map((prefix) => ({ key: f.key, prefix })));

const pathMatches = (path: string, prefix: string) => path === prefix || (prefix !== "/" && path.startsWith(`${prefix}/`));

/** Функция по адресу (как в SQL): самый длинный подходящий префикс. */
export function featureOf(path: string): Feature | null {
  let best: { f: Feature; len: number } | null = null;
  for (const f of FEATURES) for (const p of f.prefixes) if (pathMatches(path, p) && (!best || p.length > best.len)) best = { f, len: p.length };
  return best?.f ?? null;
}

export function featureOfEvent(name: string): Feature | null {
  return FEATURES.find((f) => f.events?.includes(name)) ?? null;
}

/** Подпись страницы: функция + адрес, если это не корень функции. */
export function pageLabel(path: string): string {
  const f = featureOf(path);
  if (!f) return path;
  return f.prefixes.includes(path) ? f.label : `${f.label} · ${path}`;
}

export type FeatureRaw = { key: string; views: number; sessions: number; dur: number };
export type EventRaw = { name: string; n: number; sessions: number };
export type FeatureRow = { key: string; label: string; sessions: number; views: number; avgMs: number; actions: number };

/** Популярные функции: сеансы, просмотры, среднее время на просмотр и действия (события продукта, только с согласия). */
export function featureRows(raw: FeatureRaw[], events: EventRaw[], onlyProduct = true): FeatureRow[] {
  const byKey = new Map(raw.map((r) => [r.key, r]));
  const actions = new Map<string, number>();
  for (const e of events) {
    const f = featureOfEvent(e.name);
    if (f) actions.set(f.key, (actions.get(f.key) ?? 0) + (Number(e.n) || 0));
  }
  return FEATURES.filter((f) => !onlyProduct || f.product)
    .map((f) => {
      const r = byKey.get(f.key);
      const views = Number(r?.views) || 0;
      return { key: f.key, label: f.label, sessions: Number(r?.sessions) || 0, views, avgMs: views ? (Number(r?.dur) || 0) / views : 0, actions: actions.get(f.key) ?? 0 };
    })
    .filter((r) => r.sessions > 0 || r.actions > 0)
    .sort((a, b) => b.sessions - a.sessions || b.actions - a.actions || b.views - a.views);
}

export const EVENT_LABELS: Record<string, string> = {
  login: "Вход в аккаунт",
  profile_complete: "Анкета заполнена",
  demo_start: "Открыто демо",
  mock_start: "Начат мок",
  mock_complete: "Мок завершён",
  score_analyze: "Разбор результата IELTS/SAT",
  speaking_start: "Начат Speaking",
  speaking_done: "Speaking оценён",
  interview_start: "Начато интервью",
  interview_done: "Интервью оценено",
  ai_question: "Вопрос Юни",
  lead_submit: "Заявка в вуз",
  program_add: "Вуз добавлен в список",
  essay_create: "Создано эссе",
  essay_review: "Проверка эссе",
  essay_practice: "Практика письма",
  activity_add: "Добавлена активность",
  activity_grade: "Оценка активности",
  app_review: "Разбор заявки",
  career_test: "Профориентация",
  review_start: "Повторение ошибок",
  lesson_quiz: "Тест урока",
  flash_deck_create: "Создана колода",
  flash_day: "День с карточками",
  school_connect_open: "Открыт вход eMaktab/EMIS",
  school_connect_done: "Подключён eMaktab/EMIS",
  online_event_plan: "Онлайн-ивент в план",
  online_event_open: "Открыт онлайн-ивент",
  event_join: "Запись на ивент",
  community_post: "Пост в комьюнити",
  community_message: "Сообщение в комьюнити",
  community_org_create: "Создана организация",
  friend_request: "Заявка в друзья",
  friend_accept: "Новые друзья",
  event_invite: "Друзья позваны на ивент",
  avatar_set: "Выбран аватар",
  portfolio_publish: "Опубликовано портфолио",
  telegram_link_start: "Привязка Telegram",
  pro_payment: "Отправлен чек Pro",
};
export const eventLabel = (name: string) => EVENT_LABELS[name] ?? name;

// ——— Источники, устройства, языки ———

const SOURCE_NAMES: [RegExp, string][] = [
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$/, "Telegram"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(google\.[a-z.]+|googleusercontent\.com)$/, "Google"],
  [/(^|\.)(yandex\.[a-z.]+|ya\.ru)$/, "Яндекс"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "Facebook"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(bing\.com)$/, "Bing"],
  [/(^|\.)(vk\.com)$/, "ВКонтакте"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(tiktok\.com)$/, "TikTok"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "X (Twitter)"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"],
];

export function sourceName(host: string): string {
  if (!host) return "Прямые заходы";
  for (const [re, name] of SOURCE_NAMES) if (re.test(host)) return name;
  return host;
}

export type CountRow = { key: string; n: number };
export type Labeled = { key: string; label: string; n: number };

/** Источники по названию: домены одного сервиса складываются (t.me + web.telegram.org = Telegram). */
export function groupSources(rows: CountRow[]): Labeled[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const name = sourceName(r.key);
    m.set(name, (m.get(name) ?? 0) + (Number(r.n) || 0));
  }
  return [...m].map(([label, n]) => ({ key: label, label, n })).sort((a, b) => b.n - a.n);
}

export const DEVICE_LABELS: Record<string, string> = { mobile: "Телефон", tablet: "Планшет", desktop: "Компьютер" };
export const PLATFORM_LABELS: Record<string, string> = { web: "Сайт", app: "Приложение", tg: "Telegram Mini App" };
export const LANG_LABELS: Record<string, string> = { ru: "Русский", uz: "Oʻzbekcha", en: "English" };
export const THEME_LABELS: Record<string, string> = { light: "Светлая", dark: "Тёмная", "": "Не указана" };

/** Подписи и постоянный порядок частей целого (устройства, платформы, языки): цвет закреплён за значением, не за местом. */
export function labeled(rows: CountRow[], labels: Record<string, string>): Labeled[] {
  const order = Object.keys(labels);
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  return rows
    .map((r) => ({ key: r.key, label: labels[r.key] ?? r.key, n: Number(r.n) || 0 }))
    .filter((r) => r.n > 0)
    .sort((a, b) => rank(a.key) - rank(b.key) || b.n - a.n);
}

// ——— Воронка ———

export type FunnelRaw = { landing: number; landing_quiz: number; signups: number; profiles: number; activated: number; first_mock: number; first_program: number };
export type FunnelStep = { key: string; label: string; hint: string; n: number; ofFirst: number | null; ofPrev: number | null };

/**
 * Лендинг → анкета → регистрация → анкета заполнена → первый мок или вуз в списке. Первые два шага — сеансы на сайте,
 * дальше — аккаунты, созданные за период (единицы разные, поэтому переход к регистрации — ориентир, не точная конверсия).
 */
export function funnelSteps(f: Partial<FunnelRaw>): FunnelStep[] {
  const n = (v: unknown) => Number(v) || 0;
  const raw: Omit<FunnelStep, "ofFirst" | "ofPrev">[] = [
    { key: "landing", label: "Открыли главную", hint: "сеансы с лендингом", n: n(f.landing) },
    { key: "quiz", label: "Перешли к анкете", hint: "из них открыли анкету", n: n(f.landing_quiz) },
    { key: "signup", label: "Зарегистрировались", hint: "новые аккаунты", n: n(f.signups) },
    { key: "profile", label: "Заполнили анкету", hint: "из новых аккаунтов", n: n(f.profiles) },
    { key: "activated", label: "Первый мок или вуз в списке", hint: `мок — ${n(f.first_mock)}, вуз — ${n(f.first_program)}`, n: n(f.activated) },
  ];
  return raw.map((s, i) => ({
    ...s,
    ofFirst: i === 0 || !raw[0].n ? null : s.n / raw[0].n,
    ofPrev: i === 0 || !raw[i - 1].n ? null : s.n / raw[i - 1].n,
  }));
}

// ——— Удержание ———

export type RetentionRaw = { cohorts: { week: string; size: number }[]; cells: { week: string; offset: number; users: number }[] };
export type RetentionRow = { week: string; size: number; cells: (number | null)[] };

/**
 * Удержание по неделе регистрации: доля аккаунтов когорты, активных на неделе N после регистрации (0 — неделя регистрации).
 * Недели, которые ещё не наступили, — null. `nowWeek` — понедельник текущей недели (YYYY-MM-DD).
 */
export function retentionRows(raw: RetentionRaw | null | undefined, nowWeek: string, weeks = 8): RetentionRow[] {
  if (!raw?.cohorts?.length) return [];
  const cells = new Map<string, number>();
  for (const c of raw.cells ?? []) cells.set(`${c.week}|${c.offset}`, Number(c.users) || 0);
  const weeksBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / (7 * DAY));
  return raw.cohorts
    .filter((c) => Number(c.size) > 0)
    .sort((a, b) => a.week.localeCompare(b.week))
    .map((c) => {
      const size = Number(c.size);
      const elapsed = weeksBetween(c.week, nowWeek);
      return {
        week: c.week,
        size,
        cells: Array.from({ length: weeks }, (_, k) => (k > elapsed ? null : Math.min(1, (cells.get(`${c.week}|${k}`) ?? 0) / size))),
      };
    });
}

/** Понедельник недели (по Ташкенту) для момента t — YYYY-MM-DD. */
export function weekStart(t: number): string {
  const local = new Date(tashkentMidnight(t) + TZ_MS);
  const dow = (local.getUTCDay() + 6) % 7;
  return new Date(local.getTime() - dow * DAY).toISOString().slice(0, 10);
}

// ——— Ответ API ———

export type PageRow = { path: string; views: number; sessions: number; dur: number };
export type ErrorTop = { message: string; n: number; fatal: number; last: string; version: string };

export type AnalyticsView = {
  period: Period;
  bucket: Bucket;
  generatedAt: string;
  since: string | null;
  database: boolean;
  kpis: Kpis;
  prevKpis: Kpis;
  series: SeriesPoint[];
  features: FeatureRow[];
  pages: (PageRow & { label: string; avgMs: number })[];
  events: (EventRaw & { label: string })[];
  sources: Labeled[];
  utm: { key: string; label: string; n: number }[];
  devices: Labeled[];
  platforms: Labeled[];
  langs: Labeled[];
  themes: Labeled[];
  funnel: FunnelStep[];
  retention: RetentionRow[];
  errorsTop: ErrorTop[];
  proNow: Record<string, number>;
};

/** Деления оси: 0 и «круглые» шаги до максимума (для количеств — только целые). */
export function niceTicks(max: number, count = 4, integer = true): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const mults = integer && mag < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = mults.map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  if (integer) step = Math.max(1, Math.round(step));
  const ticks: number[] = [];
  for (let i = 0; ticks.length === 0 || ticks[ticks.length - 1] < max; i++) ticks.push(Math.round(i * step * 1e6) / 1e6);
  return ticks;
}

/** Сжатая запись для осей: 1 200 → «1,2 тыс.», 15 000 → «15 тыс.». */
export function fmtCompact(n: number): string {
  if (Math.abs(n) < 10_000) return fmtInt(n);
  if (Math.abs(n) < 1e6) return `${(n / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} тыс.`;
  return `${(n / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} млн`;
}
