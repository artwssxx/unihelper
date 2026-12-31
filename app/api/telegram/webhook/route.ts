import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import type { TgUpdate } from "@/lib/telegram/bot";
import { botEnabled, handleUpdate, webhookSecret } from "@/lib/server/tgBot";
import { handleStaffUpdate } from "@/lib/server/tgStaff";
import { handleApplicationUpdate } from "@/lib/server/tgApplications";
import { handleEventsUpdate } from "@/lib/server/tgEvents";
import { handleFriendsUpdate } from "@/lib/server/tgFriends";
import { handleSchoolUpdate } from "@/lib/server/tgSchool";
import { handleMunsUpdate } from "@/lib/server/tgMuns";
import { handleGroupUpdate } from "@/lib/server/tgGroups";
import { handlePostsUpdate } from "@/lib/server/tgPosts";
import { handleGiveawayUpdate } from "@/lib/server/tgGiveaways";
import { handleAdminUpdate } from "@/lib/server/tgAdmin";
import { handleWishUpdate } from "@/lib/server/tgWishes";
import { handleAppLoginUpdate } from "@/lib/server/tgAppLogin";
import { handleBetaUpdate } from "@/lib/server/tgBeta";
import { handleSupportUpdate } from "@/lib/server/tgSupport";
import { botTick } from "@/lib/server/tgTick";

export const maxDuration = 60;

// Вебхук Telegram. Принимаем только запросы с секретом, который мы передали в setWebhook.
export async function POST(req: Request) {
  if (!botEnabled()) return NextResponse.json({ ok: false }, { status: 503 });
  const got = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const want = Buffer.from(webhookSecret());
  if (got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ ok: false }, { status: 401 });
  const update = (await req.json().catch(() => null)) as TgUpdate | null;
  if (!update || typeof update.update_id !== "number") return NextResponse.json({ ok: true });
  // Отвечаем Telegram сразу (иначе он повторит обновление), а обрабатываем после ответа: ответ ИИ может идти до 30 с.
  // Сначала — заявки на ивенты, затем команда бота (модераторы и админы: ивенты, оплаты, жалобы), иначе обычная логика.
  after(async () => {
    try {
      // Вход в приложение для телефона через бота (/start al_… и кнопки al:…) — раньше всего: черновики мастеров не должны его перехватить.
      if (await handleAppLoginUpdate(update)) return;
      // Поддержка: кнопки карточек обращений (hd:*), ответ команды после «Ответить», /support.
      if (await handleSupportUpdate(update)) return;
      // Заявка на бета-тест приложения (/start beta, /beta, кнопки bt:*, ответы на шагах заявки, /betaapps для команды).
      if (await handleBetaUpdate(update)) return;
      // Подарки-пожелания: нажатие на подарок в посте канала или группы — окошко с пожеланием.
      if (await handleWishUpdate(update)) return;
      // Группы и каналы: актив, анти-спам, вступления, модерация, рейтинги — отдельно от личных чатов.
      if (await handleGroupUpdate(update)) return;
      // Приветствие и сообщения по расписанию (кнопки и ввод админа чата в личке).
      if (await handlePostsUpdate(update)) return;
      // Заявки на ивенты (кнопки решения, ответ ученику, /apps) — раньше остального: ответ владельца — обычный текст.
      if (await handleApplicationUpdate(update)) return;
      // Розыгрыши и админка бота: их мастера берут текст, только если открыты последними.
      if (await handleGiveawayUpdate(update)) return;
      if (await handleAdminUpdate(update)) return;
      if (await handleStaffUpdate(update)) return;
      // uniMUNs: /muns, карточка MUN (/start mun_<id>), напоминания о дедлайне и начале (кнопки mn:*).
      if (await handleMunsUpdate(update)) return;
      // Ивенты для учеников: лента, запись, подписка по направлениям.
      if (await handleEventsUpdate(update)) return;
      // Ссылка «добавь меня в друзья» (/start fr_<код>).
      if (await handleFriendsUpdate(update)) return;
      // Дневник: расписание, домашка, GPA, напоминание об уроках на завтра.
      if (await handleSchoolUpdate(update)) return;
      await handleUpdate(update);
    } catch (e) {
      console.error("[tg webhook]", (e as Error).message);
    } finally {
      // Итоги розыгрышей в срок, капча, рассылки, напоминания о MUNах — не чаще раза в минуту.
      await botTick().catch(() => undefined);
    }
  });
  return NextResponse.json({ ok: true });
}
