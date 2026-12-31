import "server-only";
import { supabaseAdmin } from "./supabase";
import { runBroadcasts } from "./tgAdmin";
import { finishDueGiveaways } from "./tgGiveaways";
import { kickExpiredCaptchas } from "./tgGroups";
import { runScheduledPosts } from "./tgPosts";
import { deliverUndelivered } from "./eventApplications";
import { runMunReminders } from "./tgMuns";

// Отложенные дела бота без частого cron (на бесплатном Vercel cron — раз в сутки): итоги розыгрышей в срок,
// удаление не прошедших капчу, продолжение рассылок, сообщения в чаты по расписанию, досылка заявок на ивенты организаторам,
// напоминания о MUNах (uniMUNs). Запускается после обработки обновлений бота (не чаще раза
// в минуту на экземпляр) и из ежедневного cron. Повторный запуск безопасен: розыгрыш захватывается статусом.

/**
 * Только для локальной проверки с поддельным Telegram: TG_TICK_ONLY_CHATS="-100…,-100…" — тик трогает только эти
 * чаты, рассылки не продолжает. База общая с рабочим ботом: без этого локальный сервер «отправлял» бы настоящие
 * сообщения по расписанию и итоги розыгрышей в подделку. В рабочем окружении не задаётся.
 */
function tickScope(): number[] | null {
  const raw = process.env.TG_TICK_ONLY_CHATS;
  if (raw == null) return null;
  return raw.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n !== 0);
}

let last = 0;
export async function botTick(force = false): Promise<void> {
  if (!force && Date.now() - last < 60_000) return;
  last = Date.now();
  const db = supabaseAdmin();
  if (!db) return;
  const scope = tickScope();
  const r = await Promise.allSettled([
    kickExpiredCaptchas(db, scope),
    finishDueGiveaways(scope),
    scope ? Promise.resolve(0) : runBroadcasts(force ? 40_000 : 15_000),
    runScheduledPosts(scope),
    // Заявки на ивенты, не дошедшие до организатора (локально с TG_TICK_ONLY_CHATS не трогаем — база общая).
    scope ? Promise.resolve(0) : deliverUndelivered(),
    // Напоминания о дедлайнах и начале MUNов — раз в 30 минут, днём по Ташкенту (с scope — только тестовым ID).
    runMunReminders(scope, force),
  ]);
  for (const x of r) if (x.status === "rejected") console.error("[tg tick]", String(x.reason).slice(0, 200));
}
