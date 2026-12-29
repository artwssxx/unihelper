import { portfolioLines, type ActivityItem } from "./activities";
import type { PortfolioBlock, PortfolioState, PortfolioTemplate } from "./clientStore";
import { majorsLabel } from "./majorsLabel";
import { LIMITS } from "./plans";
import { TEMPLATES, buildSnapshot, normalizePortfolio, type PortfolioSnapshot } from "./portfolio";
import type { Profile } from "./types";

// Сайт-портфолио: общие правила редактора сайта (app/(app)/portfolio) и приложения (mobile/src/features/portfolio).
// Чистые функции без пакетов — их берёт и приложение. С тестами (lib/portfolioKit.test.ts).

/** Адрес страницы — как проверяет сервер (app/api/portfolio/route.ts). */
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,30}$/;
/** Занятые адреса — те же, что на сервере. */
export const RESERVED_SLUGS = ["admin", "api", "login", "demo", "unihelper", "support", "help", "blog", "tg"];

/** Пределы публичного снимка — как схема сервера: длиннее он не примет. */
export const PF_MAX = { headline: 140, about: 2000, blockTitle: 80, blockText: 2000, projectTitle: 120, projectText: 600, projects: 12, skill: 60, skills: 30, links: 12, linkLabel: 60, linkUrl: 300, blocks: 14 } as const;

const TRANSLIT: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ы: "y", э: "e", ю: "yu", я: "ya" };

/** Адрес из имени: «Азиз Каримов» → «aziz-karimov»; короткое — student-xxxx. */
export function slugify(name?: string, rnd: () => number = Math.random): string {
  const s = (name ?? "student").toLowerCase().split("").map((c) => TRANSLIT[c] ?? c).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return (s.length >= 3 ? s : `student-${rnd().toString(36).slice(2, 6)}`).slice(0, 24);
}

/** Ввод адреса: только латиница в нижнем регистре, цифры и дефис, до 31 символа. */
export const cleanSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 31);

/** Что не так с адресом (null — всё хорошо). */
export function slugProblem(slug: string): string | null {
  if (slug.length < 3) return "Минимум 3 символа: латиница, цифры и дефис.";
  if (slug.startsWith("-")) return "Адрес начинается с буквы или цифры.";
  if (!SLUG_RE.test(slug)) return "Только латиница, цифры и дефис, от 3 до 31 символа.";
  if (RESERVED_SLUGS.includes(slug)) return "Этот адрес занят — выбери другой.";
  return null;
}

/** Новое портфолио — как на сайте: шаблон «Креатив», черновик, контакты и баллы скрыты. */
export function defaultPortfolio(fullName?: string, rnd?: () => number): PortfolioState {
  return {
    slug: slugify(fullName, rnd),
    template: "creative",
    visibility: "draft",
    about: "",
    sections: { about: true, projects: true, achievements: true, activities: true, tests: true, contact: true },
    showFields: { phone: false, email: false, city: true, scores: false },
    projects: [],
  };
}

/** До 18 лет (школа, 8–11 класс) публикация — только с согласия родителя. */
export const isMinor = (p: Pick<Profile, "grade">) => p.grade <= 11;

/** Что открыто: Pro-шаблоны и свой цвет, скрыть значок. Pro или покупка «Pro-шаблоны портфолио» за UniCoins. */
export function portfolioAccess(plan: "pro" | "free" | null | undefined, unlocked: boolean) {
  const l = LIMITS[plan === "pro" ? "pro" : "free"];
  return { templates: l.portfolioTemplates === "all" || unlocked, hideBadge: l.portfolioHideBadge || unlocked };
}

export const templateLocked = (id: PortfolioTemplate, allTemplates: boolean) => Boolean(TEMPLATES.find((x) => x.id === id)?.pro) && !allTemplates;

/** Ивенты в портфолио — только с подтверждённым участием (билет со статусом attended), по порядку билетов. */
export function attendedLines(ids: string[], events: { id: string; title: string }[]): string[] {
  return ids
    .map((id) => events.find((e) => e.id === id)?.title)
    .filter((x): x is string => Boolean(x))
    .map((t) => `${t} (участие подтверждено организатором)`);
}

export function testsLine(p: Pick<Profile, "ielts" | "sat">): string | null {
  return [p.ielts ? `IELTS ${p.ielts}` : null, p.sat ? `SAT ${p.sat}` : null].filter(Boolean).join(" · ") || null;
}

export type PortfolioContact = { fullName?: string; phone?: string; email?: string } | null | undefined;

/** Публичный снимок из данных ученика — то же, что собирает страница /portfolio сайта. */
export function snapshotFor(args: {
  pf: PortfolioState;
  profile: Profile;
  contact: PortfolioContact;
  userName?: string | null;
  activities: ActivityItem[] | null | undefined;
  attended: string[];
  canHideBadge: boolean;
}): PortfolioSnapshot {
  const { profile } = args;
  const lines = portfolioLines(Array.isArray(args.activities) ? args.activities : []);
  return buildSnapshot({
    pf: args.pf,
    name: args.contact?.fullName || args.userName || "Ученик",
    majorLabel: majorsLabel(profile),
    city: profile.city,
    // Список «Активности и награды» точнее анкеты: награды — в достижения, активности — перед ивентами.
    achievementsText: [...lines.honors, profile.achievementsText ?? ""].filter(Boolean).join("\n"),
    activities: [...lines.activities, ...args.attended].slice(0, 16),
    tests: testsLine(profile),
    contact: args.contact ? { phone: args.contact.phone || undefined, email: args.contact.email || undefined } : null,
    canHideBadge: args.canHideBadge,
  });
}

/** Раздел выше/ниже на один шаг; null — двигать некуда. */
export function moveBy(order: string[], id: string, dir: -1 | 1): string[] | null {
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return null;
  const o = [...order];
  [o[i], o[j]] = [o[j], o[i]];
  return o;
}

/** Перетащили раздел на место `to` (остальные сдвигаются). */
export function moveTo(order: string[], id: string, to: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) return order;
  const o = order.filter((x) => x !== id);
  o.splice(Math.max(0, Math.min(o.length, to)), 0, id);
  return o;
}

/** Ссылка в блоке попадёт на сайт: http(s) с доменом (как safeUrl в lib/portfolio.ts). */
export const linkOk = (u: string) => /^https?:\/\/[^\s/]+\.[^\s]+/i.test(u.trim());

/** Свой цвет — #RRGGBB. */
export const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);

/** Навыки из строки через запятую. */
export const splitSkills = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, PF_MAX.skills);

/** Что в своём блоке — подпись в списке разделов. */
export function blockSummary(b: PortfolioBlock): { text: string; empty: boolean } {
  if (b.type === "text") {
    const words = (b.text ?? "").trim().split(/\s+/).filter(Boolean).length;
    return words ? { text: `текст · ${words} ${plural(words, "слово", "слова", "слов")}`, empty: false } : { text: "текст · пусто", empty: true };
  }
  if (b.type === "skills") {
    const n = (b.items ?? []).length;
    return n ? { text: `навыки · ${n}`, empty: false } : { text: "навыки · пусто", empty: true };
  }
  const n = (b.links ?? []).filter((l) => linkOk(l.url)).length;
  return n ? { text: `ссылки · ${n}`, empty: false } : { text: "ссылки · нет рабочих", empty: true };
}

/** Почему встроенного раздела нет на странице (null — он на странице). */
export function hiddenReason(id: string, pf: PortfolioState, snap: PortfolioSnapshot): string | null {
  if (snap.sections.some((s) => s.id === id)) return null;
  if (pf.sections[id] === false) return "выключен";
  if (id === "about") return "пусто — напиши пару предложений";
  if (id === "projects") return "нет проектов";
  if (id === "achievements") return "нет наград и достижений в анкете";
  if (id === "activities") return "нет активностей и подтверждённых ивентов";
  if (id === "tests") return pf.showFields.scores ? "нет баллов IELTS и SAT" : "баллы скрыты в приватности";
  if (id === "contact") return "включи телефон или email в приватности";
  return "пусто";
}

/** Текст ошибки публикации — как на сайте. status 0 — нет связи. */
export function publishError(status: number, message?: string | null): string {
  if (message) return message;
  if (status === 0) return "Нет связи. Проверь интернет.";
  if (status === 401) return "Войди, чтобы опубликовать.";
  if (status === 409) return "Этот адрес уже занят — выбери другой.";
  if (status === 429) return "Слишком часто. Подожди минуту и попробуй снова.";
  return "Не удалось опубликовать. Проверь адрес страницы.";
}

/** Опубликованная страница по записи с сервера (GET /api/portfolio): для всех — /p/<адрес>, по ссылке — с ключом. */
export function siteUrl(origin: string, site: { slug: string; visibility: string; link_token?: string | null }): string {
  const base = `${origin.replace(/\/$/, "")}/p/${site.slug}`;
  return site.visibility === "public" || !site.link_token ? base : `${base}?k=${site.link_token}`;
}

/** Отпечаток снимка: сравнить, есть ли правки после публикации. */
export function snapshotKey(s: PortfolioSnapshot, slug = ""): string {
  const str = `${slug}|${JSON.stringify(s)}`;
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return `${str.length.toString(36)}-${(h >>> 0).toString(36)}`;
}

/** Инициалы для круга в шапке: две первые буквы имени. */
export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "U";

/** Черновик ИИ (POST /api/ai/portfolio) → правка портфолио, как на сайте: «О себе» заменяется, проекты — если пришли. */
export function applyDraft(pf: PortfolioState, j: unknown): Partial<PortfolioState> | null {
  if (!j || typeof j !== "object") return null;
  const r = j as { about?: unknown; projects?: unknown };
  const about = typeof r.about === "string" && r.about.trim() ? r.about.slice(0, PF_MAX.about) : null;
  const projects = Array.isArray(r.projects)
    ? r.projects
        .filter((x): x is { title: string; text?: string } => Boolean(x) && typeof (x as { title?: unknown }).title === "string")
        .map((x) => ({ title: x.title.slice(0, PF_MAX.projectTitle), text: typeof x.text === "string" ? x.text.slice(0, PF_MAX.projectText) : "" }))
        .slice(0, PF_MAX.projects)
    : [];
  if (!about && !projects.length) return null;
  return { about: about ?? pf.about, projects: projects.length ? projects : pf.projects };
}

export { normalizePortfolio };

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
