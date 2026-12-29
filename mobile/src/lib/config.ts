// Адреса и публичные ключи (EXPO_PUBLIC_* из mobile/.env — те же публичные значения, что у сайта).
export const SITE = (process.env.EXPO_PUBLIC_SITE_URL || "https://unihelper-eight.vercel.app").replace(/\/$/, "");
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const APP_SCHEME = "unihelper";
export const SOCIAL = { telegram: "https://t.me/uniHelper_uz", instagram: "https://www.instagram.com/unihelper_uz/" };
/** Веб-клиент Google, через который входят на сайт (публичный ID). Приложение просит токен для него — Supabase его принимает.
 *  Чтобы Google узнал приложение, в том же проекте Google Cloud нужен OAuth-клиент Android (пакет и отпечаток подписи). */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "1065740796310-j68pe1uqh8jtidt0eb3nd390qmopomls.apps.googleusercontent.com";
