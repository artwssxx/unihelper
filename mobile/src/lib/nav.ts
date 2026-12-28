import { router, type Href } from "expo-router";
import type { IconName } from "~/ui/Icon";

/** Раздел сайта внутри приложения (экран web со своей шапкой). */
export const openSite = (path: string, title: string) => router.push({ pathname: "/web", params: { path, title } });

export type Section = { key: string; title: string; sub: string; icon: IconName; href?: Href; web?: string };

export const go = (s: Section) => (s.href ? router.push(s.href) : s.web ? openSite(s.web, s.title) : undefined);

// Все разделы приложения: нативные экраны (href) и разделы сайта внутри приложения (web) — пока их не переписали нативно.
export const S = {
  mocks: { key: "mocks", title: "Моки", sub: "SAT и IELTS с оценкой", icon: "timer", href: "/mocks" },
  yuni: { key: "yuni", title: "Юни", sub: "ИИ-советник по поступлению", icon: "spark", href: "/yuni" },
  plan: { key: "plan", title: "План", sub: "Шаги до подачи по месяцам", icon: "map", href: "/plan" },
  coins: { key: "coins", title: "UniCoins", sub: "Задания, награды, магазин", icon: "coin", href: "/coins" },
  pro: { key: "pro", title: "Pro", sub: "30 000 сум в месяц", icon: "star", href: "/pro" },
  quiz: { key: "quiz", title: "Анкета", sub: "Оценки, тесты, цели", icon: "user", href: "/quiz" },
  programs: { key: "programs", title: "Вузы", sub: "Подбор и мой список", icon: "grad", href: "/programs" },
  events: { key: "events", title: "Ивенты", sub: "Олимпиады, MUN, хакатоны", icon: "calendar", href: "/events" },
  lessons: { key: "lessons", title: "Уроки", sub: "Курсы SAT и IELTS", icon: "book", web: "/lessons" },
  flash: { key: "flash", title: "Флеш-карточки", sub: "Слова и формулы каждый день", icon: "cards", web: "/flashcards" },
  review: { key: "review", title: "Повторение ошибок", sub: "Карточки из твоих ошибок", icon: "refresh", web: "/lessons/review" },
  notes: { key: "notes", title: "Заметки", sub: "Конспекты уроков", icon: "pen", web: "/lessons/notes" },
  speaking: { key: "speaking", title: "IELTS Speaking", sub: "Ответы голосом с оценкой", icon: "mic", web: "/mocks/speaking" },
  report: { key: "report", title: "Мой результат", sub: "Разбор баллов IELTS и SAT", icon: "check", web: "/mocks/report" },
  essays: { key: "essays", title: "Эссе", sub: "Проверка по 6 критериям", icon: "pen", web: "/essays" },
  activities: { key: "activities", title: "Активности", sub: "Как в Common App, с оценкой", icon: "flame", web: "/activities" },
  appReview: { key: "appReview", title: "Разбор заявки", sub: "Глазами приёмной комиссии", icon: "shield", web: "/review" },
  portfolio: { key: "portfolio", title: "Портфолио", sub: "Свой сайт-портфолио", icon: "globe", web: "/portfolio" },
  diary: { key: "diary", title: "Дневник", sub: "Оценки, расписание, домашка", icon: "book", web: "/diary" },
  community: { key: "community", title: "Комьюнити", sub: "Команды и проекты", icon: "people", web: "/community" },
  notifications: { key: "notifications", title: "Уведомления", sub: "Ответы, заявки, билеты", icon: "bell", web: "/notifications" },
  profile: { key: "profile", title: "Профиль и оценки", sub: "eMaktab, EMIS, сертификаты, родители", icon: "user", web: "/profile" },
} satisfies Record<string, Section>;
