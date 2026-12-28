// Адреса и публичные ключи (EXPO_PUBLIC_* из mobile/.env — те же публичные значения, что у сайта).
export const SITE = (process.env.EXPO_PUBLIC_SITE_URL || "https://unihelper-eight.vercel.app").replace(/\/$/, "");
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const APP_SCHEME = "unihelper";
export const SOCIAL = { telegram: "https://t.me/uniHelper_uz", instagram: "https://www.instagram.com/unihelper_uz/" };
