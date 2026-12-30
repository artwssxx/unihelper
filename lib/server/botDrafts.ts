import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Черновики мастеров бота (таблица bot_drafts, ключ — человек + вид): ивент, розыгрыш, ввод в админке,
// текст напоминания о розыгрыше (gwnote), ответ на обращение в поддержку (support).
// Текст от человека получает тот мастер, чей черновик обновлялся последним.

export type DraftKind = "event" | "giveaway" | "admin" | "gwnote" | "welcome" | "post" | "support";

export async function loadDraft<T>(db: SupabaseClient, tgId: number, kind: DraftKind): Promise<T | null> {
  const { data } = await db.from("bot_drafts").select("data").eq("telegram_id", tgId).eq("kind", kind).maybeSingle();
  return (data?.data as T) ?? null;
}

export async function saveDraft(db: SupabaseClient, tgId: number, kind: DraftKind, data: unknown): Promise<void> {
  await db.from("bot_drafts").upsert({ telegram_id: tgId, kind, data, updated_at: new Date().toISOString() }, { onConflict: "telegram_id,kind" });
}

export async function dropDraft(db: SupabaseClient, tgId: number, kind: DraftKind): Promise<void> {
  await db.from("bot_drafts").delete().eq("telegram_id", tgId).eq("kind", kind);
}

/** Какой мастер сейчас ждёт текст: самый свежий черновик (или никакой). */
export async function activeDraftKind(db: SupabaseClient, tgId: number): Promise<DraftKind | null> {
  const { data } = await db.from("bot_drafts").select("kind").eq("telegram_id", tgId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  return (data?.kind as DraftKind) ?? null;
}
