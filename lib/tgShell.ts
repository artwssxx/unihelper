// Кабинет в Telegram Mini App — как приложение для телефона (mobile/): нижняя панель-капсула
// «Главная · Вузы · [Учиться] · Ивенты · Ещё», лист «Учиться», экран «Ещё» и кнопка «Назад» Telegram.
// Чистые функции и списки разделов (иконки — ключами, рисует components/tg/*), с тестами.

export type TgTab = "home" | "programs" | "learn" | "events" | "more";

/** Вкладки панели по порядку слотов; «Учиться» — центральная кнопка с листом, своей страницы у неё нет. */
export const TG_TABS: { tab: TgTab; href: string | null; label: string }[] = [
  { tab: "home", href: "/dashboard", label: "Главная" },
  { tab: "programs", href: "/programs", label: "Вузы" },
  { tab: "learn", href: null, label: "Учиться" },
  { tab: "events", href: "/events", label: "Ивенты" },
  { tab: "more", href: "/more", label: "Ещё" },
];

export type TgIcon =
  | "timer" | "spark" | "book" | "cards" | "mic" | "pen" | "refresh" | "note" | "map" | "grad" | "target" | "chart" | "globe"
  | "check" | "calendar" | "users" | "bell" | "user" | "coin" | "card" | "family" | "compass"
  | "chat" | "friends" | "clock" | "help";

export type TgSection = { key: string; title: string; sub: string; icon: TgIcon; href: string };

// Те же разделы, что в приложении (mobile/src/lib/nav.ts), но адресами сайта.
export const TG_S = {
  mocks: { key: "mocks", title: "Моки", sub: "SAT и IELTS с оценкой", icon: "timer", href: "/mocks" },
  yuni: { key: "yuni", title: "Юни", sub: "ИИ-советник по поступлению", icon: "spark", href: "/assistant" },
  lessons: { key: "lessons", title: "Уроки", sub: "Курсы SAT и IELTS", icon: "book", href: "/lessons" },
  flash: { key: "flash", title: "Флеш-карточки", sub: "Слова и формулы каждый день", icon: "cards", href: "/flashcards" },
  speaking: { key: "speaking", title: "IELTS Speaking", sub: "Ответы голосом с оценкой", icon: "mic", href: "/mocks/speaking" },
  interview: { key: "interview", title: "Интервью", sub: "Симулятор собеседования", icon: "chat", href: "/interview" },
  essays: { key: "essays", title: "Эссе", sub: "Проверка по 6 критериям", icon: "pen", href: "/essays" },
  review: { key: "review", title: "Повторение ошибок", sub: "Карточки из твоих ошибок", icon: "refresh", href: "/lessons/review" },
  notes: { key: "notes", title: "Заметки", sub: "Конспекты уроков", icon: "note", href: "/lessons/notes" },
  report: { key: "report", title: "Мой результат", sub: "Разбор баллов IELTS и SAT", icon: "check", href: "/mocks/report" },
  plan: { key: "plan", title: "Дорожная карта", sub: "Шаги до подачи по месяцам", icon: "map", href: "/roadmap" },
  programs: { key: "programs", title: "Вузы", sub: "Подбор, мой список, все вузы мира", icon: "grad", href: "/programs" },
  career: { key: "career", title: "Профориентация", sub: "Тест интересов, направления и профессии", icon: "compass", href: "/career" },
  activities: { key: "activities", title: "Активности", sub: "Как в Common App, с оценкой", icon: "target", href: "/activities" },
  appReview: { key: "appReview", title: "Разбор заявки", sub: "Глазами приёмной комиссии", icon: "chart", href: "/review" },
  portfolio: { key: "portfolio", title: "Сайт-портфолио", sub: "Свой сайт для заявки", icon: "globe", href: "/portfolio" },
  diary: { key: "diary", title: "Дневник", sub: "Оценки, расписание, домашка", icon: "book", href: "/diary" },
  events: { key: "events", title: "Ивенты", sub: "Олимпиады, MUN, хакатоны", icon: "calendar", href: "/events" },
  community: { key: "community", title: "Комьюнити", sub: "Команды и проекты", icon: "users", href: "/community" },
  friends: { key: "friends", title: "Друзья", sub: "Одноклассники, чаты, ивенты вместе", icon: "friends", href: "/community/friends" },
  notifications: { key: "notifications", title: "Уведомления", sub: "Ответы, заявки, билеты", icon: "bell", href: "/notifications" },
  profile: { key: "profile", title: "Профиль и оценки", sub: "eMaktab, EMIS, сертификаты, родители", icon: "user", href: "/profile" },
  coins: { key: "coins", title: "UniCoins", sub: "Задания, награды, магазин", icon: "coin", href: "/coins" },
  pricing: { key: "pricing", title: "Тарифы", sub: "Pro — 30 000 сум в месяц", icon: "card", href: "/pricing" },
  parent: { key: "parent", title: "Кабинет родителя", sub: "Прогресс ребёнка с его согласия", icon: "family", href: "/parent" },
  timer: { key: "timer", title: "Таймер учёбы", sub: "Секундомер и помидоро", icon: "clock", href: "/timer" },
  support: { key: "support", title: "Сообщить о проблеме", sub: "Ошибка, идея, вопрос, оплата", icon: "help", href: "/support" },
} satisfies Record<string, TgSection>;

/** Лист «Учиться» — как в приложении (mobile/src/ui/LearnSheet.tsx): две большие плитки и маленькие под ними. */
export const TG_LEARN_BIG: TgSection[] = [TG_S.mocks, TG_S.yuni];
export const TG_LEARN_SMALL: TgSection[] = [TG_S.lessons, TG_S.flash, TG_S.speaking, TG_S.interview, TG_S.essays, TG_S.review, TG_S.notes, TG_S.timer];

/** Экран «Ещё» — группы как в приложении (mobile/src/app/(tabs)/more.tsx). «Кабинет родителя» — только родителю. */
export function tgMoreGroups(parent = false): { title: string; items: TgSection[] }[] {
  return [
    { title: "Поступление", items: [TG_S.plan, TG_S.programs, TG_S.career, TG_S.essays, TG_S.activities, TG_S.appReview, TG_S.portfolio] },
    { title: "Учёба", items: [TG_S.mocks, TG_S.yuni, TG_S.lessons, TG_S.flash, TG_S.review, TG_S.notes, TG_S.speaking, TG_S.interview, TG_S.report, TG_S.timer] },
    { title: "Школа и сообщество", items: [TG_S.diary, TG_S.events, TG_S.community, TG_S.friends, TG_S.notifications] },
    { title: "Аккаунт", items: parent ? [TG_S.parent, TG_S.profile, TG_S.coins, TG_S.pricing] : [TG_S.profile, TG_S.coins, TG_S.pricing] },
    { title: "Помощь", items: [TG_S.support] },
  ];
}

/** Путь без запроса, якоря и последней косой черты. */
export function cleanPath(path: string): string {
  const p = (path.split(/[?#]/, 1)[0] || "/").replace(/\/+$/, "");
  return p || "/";
}

const under = (p: string, base: string) => p === base || p.startsWith(base + "/");
const LEARN_BASES = [...TG_LEARN_BIG, ...TG_LEARN_SMALL].map((s) => cleanPath(s.href));

/** Какая вкладка подсвечена на странице: свои разделы у Главной, Вузов и Ивентов, учёба — у «Учиться», остальное — «Ещё». */
export function tgTabFor(path: string): TgTab {
  const p = cleanPath(path);
  if (p === "/dashboard" || p === "/") return "home";
  if (under(p, "/programs")) return "programs";
  if (under(p, "/events")) return "events";
  if (LEARN_BASES.some((b) => under(p, b))) return "learn";
  return "more";
}

/** Корни вкладок (и вход /tg): там кнопки «Назад» нет — как на вкладках приложения. */
export const TG_ROOTS: readonly string[] = ["/", "/tg", ...TG_TABS.flatMap((t) => (t.href ? [t.href] : []))];

/** Показывать ли кнопку «Назад» Telegram: на корнях вкладок — нет, на остальных страницах и при открытом листе — да. */
export function tgShowBack(path: string, sheetOpen = false): boolean {
  return sheetOpen || !TG_ROOTS.includes(cleanPath(path));
}

/** Куда вернуться, если истории нет (мини-приложение открыли сразу на разделе): на раздел выше, иначе на корень вкладки. */
export function tgBackFallback(path: string): string {
  const p = cleanPath(path);
  const parts = p.split("/").filter(Boolean);
  if (parts.length > 1) return `/${parts[0]}`;
  const tab = tgTabFor(p);
  if (tab === "more") return "/more";
  return TG_TABS.find((t) => t.tab === tab)?.href ?? "/dashboard";
}

/** Можно ли «Назад» на предыдущую запись истории: только своя страница и не вход /tg (иначе — выход из приложения или повторный вход). */
export function tgBackInApp(prevUrl: string | null | undefined, origin: string): boolean {
  if (!prevUrl) return false;
  try {
    const u = new URL(prevUrl);
    return u.origin === origin && !/^\/tg(\/|$)/.test(u.pathname);
  } catch {
    return false;
  }
}

export type TgThemeMode = "auto" | "light" | "dark";

/** Тема в мини-приложении: «Как в Telegram» — по теме Telegram, иначе — выбор ученика. */
export function tgTheme(mode: TgThemeMode | string | null | undefined, telegramScheme: string | null | undefined): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  return telegramScheme === "dark" ? "dark" : "light";
}

/** Сравнение версий Bot API («7.10» > «7.7»): старые клиенты Telegram не знают новых методов. */
export function tgVersionAtLeast(version: string | null | undefined, need: string): boolean {
  const a = String(version ?? "0").split(".").map((n) => parseInt(n, 10) || 0);
  const b = need.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return true;
}
