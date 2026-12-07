import "server-only";
import { supabaseAdmin } from "./supabase";
import { runBroadcasts } from "./tgAdmin";
import { finishDueGiveaways } from "./tgGiveaways";
import { kickExpiredCaptchas } from "./tgGroups";
import { runScheduledPosts } from "./tgPosts";

// Отложенные дела бота без частого cron (на бесплатном Vercel cron — раз в сутки): итоги розыгрышей в срок,
// удаление не прошедших капчу, продолжение рассылок, сообщения в чаты по расписанию. Запускается после обработки обновлений бота (не чаще раза
// в минуту на экземпляр) и из ежедневного cron. Повторный запуск безопасен: розыгрыш захватывается статусом.

let last = 0;
export async function botTick(force = false): Promise<void> {
  if (!force && Date.now() - last < 60_000) return;
  last = Date.now();
  const db = supabaseAdmin();
  if (!db) return;
  const r = await Promise.allSettled([kickExpiredCaptchas(db), finishDueGiveaways(), runBroadcasts(force ? 40_000 : 15_000), runScheduledPosts()]);
  for (const x of r) if (x.status === "rejected") console.error("[tg tick]", String(x.reason).slice(0, 200));
}
