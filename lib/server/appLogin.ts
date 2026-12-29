import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { APP_LOGIN_TTL_MS, appLoginStatus, isAppLoginId, type AppLoginStatus } from "@/lib/appLogin";
import { telegramLoginTokenHash } from "./telegramAccount";
import type { TgUser } from "./telegramAuth";

// Запросы входа в приложение через бота (таблица app_login_requests, миграция 0046). Секрет знает только приложение,
// в базе — его SHA-256; ID запроса уходит в ссылку на бота. Вход забирается один раз.

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createAppLogin(db: SupabaseClient): Promise<{ id: string; secret: string; expiresAt: string } | null> {
  const id = randomBytes(16).toString("base64url");
  const secret = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + APP_LOGIN_TTL_MS).toISOString();
  const { error } = await db.from("app_login_requests").insert({ id, secret_hash: sha(secret), expires_at: expiresAt });
  if (error) { console.error("[app login] create", error.message); return null; }
  // Старые запросы не копим.
  await db.from("app_login_requests").delete().lt("created_at", new Date(Date.now() - 86400_000).toISOString());
  return { id, secret, expiresAt };
}

type Row = { id: string; secret_hash: string; status: string; tg_user: TgUser | null; expires_at: string; decided_at: string | null };

/** Приложение спрашивает, подтвердил ли ученик вход; при подтверждении — один раз отдаём ключ входа. */
export async function pollAppLogin(db: SupabaseClient, id: string, secret: string): Promise<{ status: AppLoginStatus | "error"; tokenHash?: string }> {
  if (!isAppLoginId(id)) return { status: "expired" };
  const { data } = await db.from("app_login_requests").select("id,secret_hash,status,tg_user,expires_at,decided_at").eq("id", id).maybeSingle<Row>();
  if (!data) return { status: "expired" };
  const a = Buffer.from(sha(secret), "hex"), b = Buffer.from(data.secret_hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { status: "expired" };
  const status = appLoginStatus(data);
  if (status !== "approved") return { status };
  // Забираем вход атомарно: второй опрос с тем же запросом получит used.
  const { data: taken } = await db.from("app_login_requests").update({ status: "used" }).eq("id", id).eq("status", "approved").select("tg_user").maybeSingle<{ tg_user: TgUser | null }>();
  if (!taken?.tg_user?.id) return { status: "used" };
  const tokenHash = await telegramLoginTokenHash(db, taken.tg_user);
  return tokenHash ? { status: "approved", tokenHash } : { status: "error" };
}

/** Есть ли ещё не решённый и не просроченный запрос. */
export async function appLoginPending(db: SupabaseClient, id: string): Promise<boolean> {
  if (!isAppLoginId(id)) return false;
  const { data } = await db.from("app_login_requests").select("status,expires_at").eq("id", id).maybeSingle<{ status: string; expires_at: string }>();
  return appLoginStatus(data) === "pending";
}

/** Решение ученика в боте. true — запрос был открыт и решение записано. */
export async function decideAppLogin(db: SupabaseClient, id: string, from: TgUser, ok: boolean): Promise<boolean> {
  if (!isAppLoginId(id)) return false;
  const tgUser: TgUser = { id: from.id, first_name: from.first_name, last_name: from.last_name, username: from.username };
  const { data } = await db.from("app_login_requests")
    .update({ status: ok ? "approved" : "denied", telegram_id: from.id, tg_user: tgUser, decided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").gt("expires_at", new Date().toISOString())
    .select("id").maybeSingle();
  return Boolean(data);
}
