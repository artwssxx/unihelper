import "server-only";
import { friendCodeFromStart } from "@/lib/friends";
import { SITE_URL } from "@/lib/site";
import { parseCommand, type TgUpdate } from "@/lib/telegram/bot";
import { FRIEND_LINK_GONE, FRIEND_LINK_SELF, friendInviteMessage } from "@/lib/telegram/friends";
import { supabaseAdmin } from "./supabase";
import { send } from "./tgBot";

// Ссылка «добавь меня в друзья» в боте: t.me/<бот>?start=fr_<код> — кто зовёт и кнопка в мини-приложение
// (вход через Telegram → анкета → страница друзей с карточкой «Добавить»). Сама заявка — на сайте (/api/friends).

/** true — обновление обработано здесь. */
export async function handleFriendsUpdate(u: TgUpdate): Promise<boolean> {
  const m = u.message;
  if (!m?.from || m.chat.type !== "private") return false;
  const cmd = parseCommand(m.text);
  const code = cmd?.cmd === "start" ? friendCodeFromStart(cmd.arg) : null;
  if (!code) return false;
  const db = supabaseAdmin();
  if (!db) return false;
  // До миграции 0052 колонки friend_code нет — запрос вернёт ошибку, и ссылка считается неработающей.
  const { data: owner } = await db.from("community_profiles").select("user_id,display_name,hidden_by_admin").eq("friend_code", code).maybeSingle();
  if (!owner) {
    await send(m.chat.id, FRIEND_LINK_GONE);
    return true;
  }
  const { data: me } = await db.from("user_state").select("user_id").eq("telegram_id", m.from.id).maybeSingle();
  if (me?.user_id === owner.user_id) {
    await send(m.chat.id, FRIEND_LINK_SELF);
    return true;
  }
  const msg = friendInviteMessage(owner.hidden_by_admin ? null : (owner.display_name as string), code, SITE_URL);
  await send(m.chat.id, msg.text, msg.keyboard);
  return true;
}
