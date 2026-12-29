// Родители вне сайта (приложение): анкета ребёнка от родителя, код ребёнка, ссылка-приглашение, роль «родитель» —
// те же правила, что у сайта (components/family/ChildForm.tsx, app/(app)/parent, app/(site)/join/[code]).
// Сводку прогресса ребёнка считает сервер (lib/family.ts → /api/family/children), здесь — только формы и ссылки.
// Чистые функции без сети, с тестами.

import type { Profile } from "./types";

/** Пустая анкета ребёнка — как EMPTY в ChildForm сайта. */
export const CHILD_EMPTY: Profile = {
  grade: 10, city: "", gpa: null, gpaScale: 5, ielts: null, sat: null, achievementsText: "", bestAchievementLevel: "none",
  activitiesCount: 0, ledSomething: false, targetCountries: [], major: "cs", budgetUsd: 3000, essays: "not_assessed", recommendations: "not_assessed",
};

/** Что не так с анкетой ребёнка (null — можно отправлять): имя, город, средний балл и хотя бы одна страна. */
export function childFormError(name: string, p: Profile): string | null {
  if (!name.trim()) return "Укажите имя ребёнка.";
  if (name.trim().length > 60) return "Имя — до 60 символов.";
  if (!p.city.trim()) return "Укажите город.";
  if (p.city.trim().length > 60) return "Город — до 60 символов.";
  if (p.gpa == null || !(p.gpa > 0) || p.gpa > p.gpaScale) return `Средний балл — от 1 до ${p.gpaScale}.`;
  if (p.ielts != null && (p.ielts < 1 || p.ielts > 9)) return "IELTS — от 1 до 9.";
  if (p.sat != null && (!Number.isInteger(p.sat) || p.sat < 400 || p.sat > 1600)) return "SAT — от 400 до 1600.";
  if (!p.targetCountries.length) return "Выберите хотя бы одну страну.";
  return null;
}

/** Анкета ребёнка для отправки: без лишних пробелов; достижения есть — хотя бы одна активность (как у сайта). */
export function childProfile(p: Profile): Profile {
  const text = p.achievementsText.trim().slice(0, 2000);
  return { ...p, city: p.city.trim(), achievementsText: text, activitiesCount: text ? Math.max(p.activitiesCount, 1) : 0 };
}

/** Код ребёнка (6 символов из профиля): только латиница и цифры, верхний регистр. */
export const normChildCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
export const childCodeReady = (s: string) => normChildCode(s).length >= 6;

const INVITE = /^[A-Z0-9]{10}$/;
/** Код приглашения из ссылки …/join/<код> или сам код (10 символов). */
export function inviteCodeFrom(link: string | null | undefined): string | null {
  const s = (link ?? "").trim();
  const m = /\/join\/([A-Za-z0-9]{10})(?:[/?#]|$)/.exec(s);
  const code = (m ? m[1] : s).toUpperCase();
  return INVITE.test(code) ? code : null;
}

/** Текст и ссылка «Отправить в Telegram» — как у сайта. */
export const INVITE_TEXT = "Я зарегистрировал(а) тебя в UniHelper — открой ссылку и войди, чтобы видеть свой план поступления";
export const telegramShareUrl = (url: string) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(INVITE_TEXT)}`;

/** Доля пройденных шагов дорожной карты, 0–100. */
export const roadmapPct = (r: { done: number; total: number } | null | undefined) => (r && r.total > 0 ? Math.round((Math.min(r.done, r.total) / r.total) * 100) : 0);

/** Аккаунт родителя: роль выбрана и своей анкеты ученика нет (с анкетой — это ученик, как решает сайт). */
export const isParentAccount = (data: { role?: unknown; profile?: unknown } | null | undefined) => Boolean(data && data.role === "parent" && !data.profile);
