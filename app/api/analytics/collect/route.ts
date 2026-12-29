import { after } from "next/server";
import { MAX_BODY, isBot, makeLimiter, parseBatch } from "@/lib/analyticsBatch";
import { collectEnabled, storeEvents } from "@/lib/server/analytics";
import { SITE_URL } from "@/lib/site";

// Сборщик своей аналитики (сайт, мини-приложение Telegram, приложение для телефона). Пачки событий в формате
// lib/analyticsBatch.ts (batchSchema), запись — после ответа. Не храним ни IP, ни пользователя: IP нужен только
// для лимита частоты в памяти. Ботов, админку и чужие сайты отсеиваем.

const perMinute = makeLimiter(240, 60_000);
const empty = (status = 204) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

const hostOf = (u: string) => {
  try {
    return new URL(u).host.toLowerCase();
  } catch {
    return "";
  }
};

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return empty();
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").toLowerCase();
  const ownHosts = [...new Set([host, hostOf(SITE_URL), "unihelper.net", "unihelper-eight.vercel.app"].filter(Boolean))];
  // Браузер шлёт Origin: принимаем только со своих страниц. У приложения для телефона Origin нет.
  const origin = req.headers.get("origin");
  if (origin && origin !== "null" && !ownHosts.includes(hostOf(origin)) && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hostOf(origin))) return empty(403);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  if (!perMinute(ip, Date.now())) return empty(429);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) return empty(413);
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return empty(text ? 413 : 400);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return empty(400);
  }
  const rows = parseBatch(json, { now: Date.now(), ua, ownHosts });
  if (!rows) return empty(400);
  if (rows.length && collectEnabled()) after(() => storeEvents(rows));
  return empty();
}
