// Рендеры Blender для страницы ивентов и блока ивентов на главной (эмаль и золото, прозрачный фон):
// public/landing/events/*.webp, размеры — из public/landing/events/sizes.json.
// Старые объекты главной (лис, монета, ключ, письмо) здесь не используются — у ивентов свои.

export type EvRender = { src: string; w: number; h: number };

export const EV = {
  /** Билет на ивент с QR и золотыми краями — первый экран. */
  ticket: { src: "/landing/events/ticket.webp", w: 900, h: 442 },
  /** Золотая медаль на сине-оранжевой ленте — олимпиады и достижения. */
  medal: { src: "/landing/events/medal.webp", w: 654, h: 1157 },
  /** Календарь с золотыми кольцами и галочкой — даты и напоминания. */
  calendar: { src: "/landing/events/calendar.webp", w: 744, h: 787 },
  /** Мегафон — анонсы, первый экран для организаторов. */
  megaphone: { src: "/landing/events/megaphone.webp", w: 900, h: 705 },
  /** Бейдж на ленте с QR — отметка присутствия. */
  badge: { src: "/landing/events/badge.webp", w: 443, h: 1246 },
  /** Тёмно-синяя папка с золотой звездой — подтверждённое участие в портфолио. */
  portfolio: { src: "/landing/events/portfolio.webp", w: 711, h: 674 },
} as const satisfies Record<string, EvRender>;
