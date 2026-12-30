import { router, type Href } from "expo-router";
import { appRouteFor } from "@/lib/appRoutes";
import type { IconName } from "~/ui/Icon";
import { EXTERNAL_PAY } from "~/lib/platform";

/** Раздел сайта внутри приложения (экран web со своей шапкой). */
export const openSite = (path: string, title: string) => router.push({ pathname: "/web", params: { path, title } });

/** Ссылка сайта (из уведомлений, плана, ответов Юни) → нативный экран; что ещё не переписано — сайт внутри приложения. */
export function openPath(link: string, title = "UniHelper") {
  const native = appRouteFor(link);
  if (native) return router.push(native as Href);
  openSite(link.replace(/^https?:\/\/[^/]+/, "") || "/", title);
}

export type Section = { key: string; title: string; sub: string; icon: IconName; href?: Href; web?: string };

export const go = (s: Section) => (s.href ? router.push(s.href) : s.web ? openSite(s.web, s.title) : undefined);

// Все разделы приложения: нативные экраны (href) и разделы сайта внутри приложения (web) — пока их не переписали нативно.
export const S = {
  mocks: { key: "mocks", title: "Моки", sub: "SAT и IELTS с оценкой", icon: "timer", href: "/mocks" },
  yuni: { key: "yuni", title: "Юни", sub: "ИИ-советник по поступлению", icon: "spark", href: "/yuni" },
  plan: { key: "plan", title: "План", sub: "Шаги до подачи по месяцам", icon: "map", href: "/plan" },
  coins: { key: "coins", title: "UniCoins", sub: "Задания, награды, магазин", icon: "coin", href: "/coins" },
  pro: { key: "pro", title: "Pro", sub: EXTERNAL_PAY ? "30 000 сум в месяц" : "Без лимитов и хард-режим", icon: "star", href: "/pro" },
  quiz: { key: "quiz", title: "Анкета", sub: "Оценки, тесты, цели", icon: "user", href: "/quiz" },
  unis: { key: "unis", title: "Все вузы мира", sub: "Справочник: добавить и оценить", icon: "globe", href: "/unis" },
  compare: { key: "compare", title: "Сравнить программы", sub: "2–4 из «Моего списка»", icon: "list", href: "/compare" },
  programs: { key: "programs", title: "Вузы", sub: "Подбор и мой список", icon: "grad", href: "/programs" },
  career: { key: "career", title: "Профориентация", sub: "Тест интересов, направления и профессии", icon: "compass", href: "/career" },
  events: { key: "events", title: "Ивенты", sub: "Олимпиады, MUN, хакатоны", icon: "calendar", href: "/events" },
  lessons: { key: "lessons", title: "Уроки", sub: "Курсы SAT и IELTS", icon: "book", href: "/lessons" },
  flash: { key: "flash", title: "Флеш-карточки", sub: "Слова и формулы каждый день", icon: "cards", href: "/flashcards" },
  review: { key: "review", title: "Повторение ошибок", sub: "Карточки из твоих ошибок", icon: "refresh", href: "/review" },
  notes: { key: "notes", title: "Заметки", sub: "Конспекты уроков", icon: "pen", href: "/lessons/notes" },
  speaking: { key: "speaking", title: "IELTS Speaking", sub: "Ответы голосом с оценкой", icon: "mic", href: "/mocks/speaking" },
  interview: { key: "interview", title: "Интервью", sub: "Симулятор собеседования", icon: "chat", href: "/interview" },
  report: { key: "report", title: "Мой результат", sub: "Разбор баллов IELTS и SAT", icon: "check", href: "/mocks/report" },
  essays: { key: "essays", title: "Эссе", sub: "Проверка по 6 критериям", icon: "pen", href: "/essays" },
  activities: { key: "activities", title: "Активности", sub: "Как в Common App, с оценкой", icon: "flame", href: "/activities" },
  appReview: { key: "appReview", title: "Разбор заявки", sub: "Глазами приёмной комиссии", icon: "shield", href: "/app-review" },
  portfolio: { key: "portfolio", title: "Портфолио", sub: "Свой сайт-портфолио", icon: "globe", href: "/portfolio" },
  diary: { key: "diary", title: "Дневник", sub: "Оценки, расписание, домашка", icon: "book", href: "/diary" },
  community: { key: "community", title: "Комьюнити", sub: "Команды и проекты", icon: "people", href: "/community" },
  friends: { key: "friends", title: "Друзья", sub: "Одноклассники, чаты, ивенты вместе", icon: "people", href: "/community/friends" },
  notifications: { key: "notifications", title: "Уведомления", sub: "Ответы, заявки, билеты", icon: "bell", href: "/notifications" },
  applications: { key: "applications", title: "Мои заявки", sub: "Статусы и ответы организаторов", icon: "send", href: "/notifications?tab=apps" },
  parent: { key: "parent", title: "Кабинет родителя", sub: "Прогресс ребёнка с его согласия", icon: "people", href: "/parent" },
  profile: { key: "profile", title: "Профиль и оценки", sub: "eMaktab, EMIS, сертификаты, родители", icon: "user", href: "/profile" },
  timer: { key: "timer", title: "Таймер учёбы", sub: "Секундомер и помидоро", icon: "clock", href: "/timer" },
  support: { key: "support", title: "Сообщить о проблеме", sub: "Ошибка, идея, вопрос, оплата", icon: "help", href: "/support" },
} satisfies Record<string, Section>;
