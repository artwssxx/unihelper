// Тарифы и что в них входит. Единый источник для интерфейса и проверок на сервере.

export type Plan = "free" | "pro";

/** Pro — один вариант: 30 000 сум за месяц (перевод на карту с чеком). Сумма совпадает с pro_launch_payments.amount. */
export const PRO_PRICE = 30_000;
export const PRO_PRICE_LABEL = "30 000 сум";
/** Новым пользователям — пробный Pro на столько дней, один раз (аккаунты, созданные с TRIAL_SINCE). */
export const TRIAL_DAYS = 3;
export const TRIAL_SINCE = Date.parse("2026-12-25T00:00:00+05:00");
/** Положен ли пробный Pro аккаунту, созданному в это время. */
export const trialEligible = (createdAt: string | null | undefined) => Boolean(createdAt) && Date.parse(createdAt!) >= TRIAL_SINCE;

export interface PlanLimits {
  myPrograms: number;
  fitReasons: boolean;
  satMocksPerMonth: number;
  ieltsReadingPerMonth: number;
  ieltsListeningPerMonth: number;
  hardMode: boolean;
  writingAi: boolean;
  essayAiPerMonth: number;
  chatPerDay: number;
  proLessons: boolean;
  customUniversities: number;
  portfolioTemplates: "basic" | "all";
  portfolioHideBadge: boolean;
  communityOpenPosts: number;
  communityOrgs: number;
}

export const LIMITS: Record<Plan, PlanLimits> = {
  free: {
    myPrograms: 3, fitReasons: false, satMocksPerMonth: 1, ieltsReadingPerMonth: 1, ieltsListeningPerMonth: 1, hardMode: false, writingAi: false,
    essayAiPerMonth: 3, chatPerDay: 20, proLessons: false, customUniversities: 5,
    portfolioTemplates: "basic", portfolioHideBadge: false, communityOpenPosts: 3, communityOrgs: 1,
  },
  pro: {
    myPrograms: 100, fitReasons: true, satMocksPerMonth: 1000, ieltsReadingPerMonth: 1000, ieltsListeningPerMonth: 1000, hardMode: true, writingAi: true,
    essayAiPerMonth: 30, chatPerDay: 100, proLessons: true, customUniversities: 50,
    portfolioTemplates: "all", portfolioHideBadge: true, communityOpenPosts: 20, communityOrgs: 5,
  },
};

/** Строки для сравнения тарифов на странице /pricing. */
export const FEATURE_ROWS: { label: string; free: string; pro: string }[] = [
  { label: "Сила профиля и подборка программ", free: "есть", pro: "есть" },
  { label: "Программ в моём списке", free: "до 3", pro: "без лимита" },
  { label: "Причины оценок и что усилить", free: "только метка", pro: "причины и советы, что усилить" },
  { label: "Свои вузы в подборке (данные собираются автоматически)", free: "до 5", pro: "до 50" },
  { label: "SAT-моки", free: "1 в месяц, лёгкий режим", pro: "без лимита, хард-режим" },
  { label: "IELTS Listening", free: "1 в месяц, лёгкий режим", pro: "без лимита, хард-режим" },
  { label: "IELTS Reading", free: "1 в месяц, лёгкий режим", pro: "без лимита, хард-режим" },
  { label: "IELTS Writing", free: "тренировка и разбор по правилам", pro: "оценка ИИ по 4 критериям" },
  { label: "ИИ-проверка эссе", free: "3 в месяц", pro: "30 в месяц" },
  { label: "AI Advisor", free: "20 сообщений в день", pro: "100 сообщений в день" },
  { label: "IELTS Speaking голосом с оценкой ИИ", free: "5 оценок в день", pro: "5 оценок в день" },
  { label: "Симулятор интервью с оценкой ИИ", free: "5 оценок в день", pro: "5 оценок в день" },
  { label: "Активности и награды с оценкой A–E", free: "есть", pro: "есть" },
  { label: "Разбор всей заявки", free: "3 в день", pro: "3 в день" },
  { label: "Флеш-карточки и повторение ошибок", free: "есть, колоды из текста — 5 в день", pro: "есть, колоды из текста — 5 в день" },
  { label: "Дневник: eMaktab и EMIS", free: "есть", pro: "есть" },
  { label: "Уроки", free: "вводные", pro: "все курсы" },
  { label: "Сайт-портфолио", free: "2 шаблона, значок UniHelper", pro: "все шаблоны, свои цвета, без значка" },
  { label: "Комьюнити: люди, проекты, чаты", free: "есть, до 3 открытых проектов", pro: "есть, до 20 открытых проектов" },
  { label: "Свои организации и клубы", free: "1", pro: "до 5" },
];
