// Публичный адрес сайта: для ссылок в sitemap, Open Graph и Telegram-боте.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://unihelper-eight.vercel.app").replace(/\/$/, "");

/** Наши соцсети: канал в Telegram и Instagram (кнопки в меню главной, в подвале). */
export const SOCIAL_LINKS = { telegram: "https://t.me/uniHelper_uz", instagram: "https://www.instagram.com/unihelper_uz/" } as const;
