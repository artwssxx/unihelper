// Рендеры Blender для страницы ивентов и блока ивентов на главной (эмаль и золото, прозрачный фон):
// public/landing/events/*.webp, размеры — из public/landing/events/sizes.json.
// Старые объекты главной (лис, монета, ключ, письмо) здесь не используются — у ивентов свои.

export type EvRender = { src: string; w: number; h: number };

export const EV = {
  /** Билет на ивент с QR и золотыми краями — первый экран. */
  ticket: { src: "/landing/events/ticket.webp", w: 1200, h: 1200 },
  /** Золотая медаль на сине-оранжевой ленте — олимпиады и достижения. */
  medal: { src: "/landing/events/medal.webp", w: 1200, h: 1200 },
  /** Календарь с золотыми кольцами и галочкой — даты и напоминания. */
  calendar: { src: "/landing/events/calendar.webp", w: 1200, h: 1200 },
  /** Мегафон — анонсы, первый экран для организаторов. */
  megaphone: { src: "/landing/events/megaphone.webp", w: 1200, h: 1200 },
  /** Бейдж на ленте с QR — отметка присутствия. */
  badge: { src: "/landing/events/badge.webp", w: 1200, h: 1200 },
  /** Тёмно-синяя папка с золотой звездой — подтверждённое участие в портфолио. */
  portfolio: { src: "/landing/events/portfolio.webp", w: 1200, h: 1200 },
} as const satisfies Record<string, EvRender>;
