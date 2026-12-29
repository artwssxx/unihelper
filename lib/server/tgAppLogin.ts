import "server-only";
import { APP_LOGIN_DENIED, APP_LOGIN_DONE, APP_LOGIN_STALE, appLoginKeyboard, appLoginPrompt, parseAppLoginCallback, parseAppLoginStart } from "@/lib/appLogin";
import { parseCommand, type TgUpdate } from "@/lib/telegram/bot";
import { SITE_URL } from "@/lib/site";
import { appLoginPending, decideAppLogin } from "./appLogin";
import { supabaseAdmin } from "./supabase";
import { tg } from "./tgBot";

// Бот: подтверждение входа в приложение для телефона (/start al_<id> и кнопки al:ok|no:<id>). Обрабатывается первым в вебхуке.
export async function handleAppLoginUpdate(u: TgUpdate): Promise<boolean> {
  const db = supabaseAdmin();
  const cq = u.callback_query;
  if (cq) {
    const c = parseAppLoginCallback(cq.data);
    if (!c) return false;
    const done = db ? await decideAppLogin(db, c.id, cq.from, c.ok) : false;
    await tg("answerCallbackQuery", { callback_query_id: cq.id, text: done ? (c.ok ? "Вход подтверждён" : "Вход отменён") : "Запрос устарел" });
    if (cq.message) {
      await tg("editMessageText", {
        chat_id: cq.message.chat.id, message_id: cq.message.message_id,
        text: done ? (c.ok ? APP_LOGIN_DONE : APP_LOGIN_DENIED) : APP_LOGIN_STALE,
        ...(done && c.ok ? { reply_markup: { inline_keyboard: [[{ text: "Вернуться в приложение", url: `${SITE_URL}/app-return` }]] } } : {}),
      });
    }
    return true;
  }
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  if (cmd?.cmd !== "start") return false;
  const id = parseAppLoginStart(cmd.arg);
  if (!id) return false;
  if (!db || !(await appLoginPending(db, id))) {
    await tg("sendMessage", { chat_id: m.chat.id, text: APP_LOGIN_STALE });
    return true;
  }
  // Если Telegram привязан к аккаунту с почтой — покажем, в какой аккаунт будет вход.
  const { data: owner } = await db.from("user_state").select("user_id").eq("telegram_id", m.from.id).maybeSingle();
  let account: string | null = null;
  if (owner?.user_id) {
    const { data } = await db.auth.admin.getUserById(owner.user_id);
    const mail = data?.user?.email;
    if (mail && !mail.endsWith("@telegram.unihelper.app")) account = mail;
  }
  const name = [m.from.first_name, m.from.last_name].filter(Boolean).join(" ") || m.from.username || "Telegram";
  await tg("sendMessage", { chat_id: m.chat.id, text: appLoginPrompt(name, account), parse_mode: "HTML", reply_markup: appLoginKeyboard(id) });
  return true;
}
