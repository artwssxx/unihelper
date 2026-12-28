import "server-only";
import { DEFAULT_SEASON, SEASON_KEY, parseSeason, type Season } from "@/lib/season";
import { supabaseAdmin } from "./supabase";

// Сезонное оформление сайта — одна строка в bot_settings (общая таблица настроек, только service role).

export async function getSeason(): Promise<Season> {
  const db = supabaseAdmin();
  if (!db) return DEFAULT_SEASON;
  const { data, error } = await db.from("bot_settings").select("value").eq("key", SEASON_KEY).maybeSingle();
  if (error) {
    console.error("[season] read", error.message);
    return DEFAULT_SEASON;
  }
  return parseSeason(data?.value);
}

export async function saveSeason(s: Season): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const { error } = await db.from("bot_settings").upsert({ key: SEASON_KEY, value: s, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) console.error("[season] save", error.message);
  return !error;
}
