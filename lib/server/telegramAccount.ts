import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { safePhotoUrl } from "@/lib/avatars";
import type { TgUser } from "./telegramAuth";

/**
 * Одноразовый ключ входа (token_hash магической ссылки) для проверенного пользователя Telegram.
 * Telegram привязан через бота к основному аккаунту (почта, Google) — входим в него, а не в отдельный «телеграмный»:
 * telegram_id в user_state уникален, привязка (lib/server/tgBot.ts) переносит его на аккаунт, выдавший подписанную ссылку.
 * Иначе — аккаунт tg<id>@telegram.unihelper.app (создаётся при первом входе).
 * Общий для входа на сайте (/api/auth/telegram) и в приложении через бота (/api/auth/app-tg).
 */
export async function telegramLoginTokenHash(db: SupabaseClient, tg: TgUser): Promise<string | null> {
  const { data: owner } = await db.from("user_state").select("user_id").eq("telegram_id", tg.id).maybeSingle();
  if (owner?.user_id) {
    const { data: u } = await db.auth.admin.getUserById(owner.user_id);
    const mail = u?.user?.email;
    if (mail && !mail.endsWith("@telegram.unihelper.app")) {
      const link = await db.auth.admin.generateLink({ type: "magiclink", email: mail });
      if (!link.error && link.data.properties?.hashed_token) {
        // Фото профиля Telegram — для аватара «фото из Telegram» (показывается, только если ученик сам его выберет).
        const photo = safePhotoUrl(tg.photo_url);
        await db.from("user_state").update({ telegram_username: tg.username ?? null, ...(photo ? { avatar_url: photo } : {}) }).eq("user_id", owner.user_id);
        return link.data.properties.hashed_token;
      }
      console.error("[tg login] linked", link.error?.message);
    }
  }

  const email = `tg${tg.id}@telegram.unihelper.app`;
  const name = [tg.first_name, tg.last_name].filter(Boolean).join(" ") || tg.username || "Telegram";
  // Фото есть только у входа через виджет/мини-приложение; из бота его нет — тогда прежнее фото не трогаем.
  const photoUrl = safePhotoUrl(tg.photo_url);
  const photo = photoUrl ? { avatar_url: photoUrl } : {};
  const meta = { full_name: name, telegram_id: tg.id, telegram_username: tg.username ?? null, provider: "telegram", ...photo };
  const created = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { avatar_url: null, ...meta } });
  if (created.error && !/already|registered|exists/i.test(created.error.message)) {
    console.error("[tg login] create", created.error.message);
    return null;
  }
  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error || !link.data.properties?.hashed_token) {
    console.error("[tg login] link", link.error?.message);
    return null;
  }
  const userId = link.data.user?.id;
  if (userId) {
    const prev = (link.data.user?.user_metadata ?? {}) as Record<string, unknown>;
    await db.auth.admin.updateUserById(userId, { user_metadata: { ...prev, ...meta } });
    await db.from("user_state").upsert({ user_id: userId, telegram_id: tg.id, telegram_username: tg.username ?? null, display_name: name, ...photo }, { onConflict: "user_id" });
  }
  return link.data.properties.hashed_token;
}
