import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { CHAIR_CODE_ALPHABET, CHAIR_LIMITS, isChairCode, publicView, sanitizeSession, type ChairSession } from "@/lib/munChair";
import { supabaseAdmin } from "@/lib/server/supabase";

// Заседания инструмента чеира uniMUNs (таблица mun_chair_sessions, миграция 0060, только service role).
// Читать по коду может любой (экран проектора) — без оценок и заметок чеира; с ключом — всё.
// Сохранение — с ключом и версией: на сервере новее → 409 и свежее состояние (пульт переигрывает свои действия).

const TABLE = "mun_chair_sessions";
/** Заседания без изменений дольше стольких дней удаляются при создании новых. */
const KEEP_DAYS = 60;

const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");
const newKey = () => randomBytes(18).toString("base64url");
const newCode = (len = 6) => Array.from({ length: len }, () => CHAIR_CODE_ALPHABET[randomInt(CHAIR_CODE_ALPHABET.length)]).join("");
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export type ChairResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string; data?: ChairSession; version?: number };

/** Привести и проверить заседание из запроса. */
export function readSession(raw: unknown): ChairSession | null {
  const s = sanitizeSession(raw);
  if (!s) return null;
  return JSON.stringify(s).length <= CHAIR_LIMITS.bytes ? s : null;
}

async function pruneOld() {
  const db = supabaseAdmin();
  if (!db) return;
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
  const { data } = await db.from(TABLE).select("code").lt("updated_at", cutoff).limit(5);
  const codes = (data ?? []).map((r) => r.code as string);
  if (codes.length) await db.from(TABLE).delete().in("code", codes);
}

export async function createChairSession(data: ChairSession): Promise<ChairResult<{ code: string; editKey: string; version: number }>> {
  const db = supabaseAdmin();
  if (!db) return { ok: false, status: 503, error: "no_db" };
  const editKey = newKey();
  for (let i = 0; i < 6; i++) {
    const code = newCode(i < 4 ? 6 : 7);
    const { error } = await db.from(TABLE).insert({ code, edit_hash: hashKey(editKey), data, version: 1 });
    if (!error) {
      await pruneOld().catch(() => {});
      return { ok: true, value: { code, editKey, version: 1 } };
    }
    if (error.code !== "23505") return { ok: false, status: 500, error: "db" };
  }
  return { ok: false, status: 500, error: "code" };
}

export async function getChairSession(code: string, key: string | null): Promise<ChairResult<{ data: ChairSession; version: number; canEdit: boolean }>> {
  if (!isChairCode(code)) return { ok: false, status: 404, error: "not_found" };
  const db = supabaseAdmin();
  if (!db) return { ok: false, status: 503, error: "no_db" };
  const { data: row, error } = await db.from(TABLE).select("data,version,edit_hash").eq("code", code).maybeSingle();
  if (error) return { ok: false, status: 500, error: "db" };
  if (!row) return { ok: false, status: 404, error: "not_found" };
  const s = sanitizeSession(row.data);
  if (!s) return { ok: false, status: 500, error: "corrupt" };
  const canEdit = Boolean(key) && sameHash(hashKey(key!), row.edit_hash as string);
  return { ok: true, value: { data: canEdit ? s : publicView(s), version: row.version as number, canEdit } };
}

/** Только версия — для опроса «изменилось ли». */
export async function chairVersion(code: string): Promise<number | null> {
  if (!isChairCode(code)) return null;
  const db = supabaseAdmin();
  if (!db) return null;
  const { data } = await db.from(TABLE).select("version").eq("code", code).maybeSingle();
  return data ? (data.version as number) : null;
}

export async function saveChairSession(code: string, key: string, data: ChairSession, baseVersion: number): Promise<ChairResult<{ version: number }>> {
  if (!isChairCode(code)) return { ok: false, status: 404, error: "not_found" };
  const db = supabaseAdmin();
  if (!db) return { ok: false, status: 503, error: "no_db" };
  const { data: row, error } = await db.from(TABLE).select("data,version,edit_hash").eq("code", code).maybeSingle();
  if (error) return { ok: false, status: 500, error: "db" };
  if (!row) return { ok: false, status: 404, error: "not_found" };
  if (!sameHash(hashKey(key), row.edit_hash as string)) return { ok: false, status: 403, error: "forbidden" };
  const conflict = (): ChairResult<{ version: number }> => ({ ok: false, status: 409, error: "conflict", data: sanitizeSession(row.data) ?? undefined, version: row.version as number });
  if ((row.version as number) !== baseVersion) return conflict();
  const version = baseVersion + 1;
  const { data: upd, error: e2 } = await db
    .from(TABLE)
    .update({ data, version, updated_at: new Date().toISOString() })
    .eq("code", code)
    .eq("version", baseVersion)
    .select("version");
  if (e2) return { ok: false, status: 500, error: "db" };
  if (!upd?.length) {
    // кто-то сохранил между чтением и записью
    const fresh = await db.from(TABLE).select("data,version").eq("code", code).maybeSingle();
    return { ok: false, status: 409, error: "conflict", data: sanitizeSession(fresh.data?.data) ?? undefined, version: (fresh.data?.version as number) ?? baseVersion };
  }
  return { ok: true, value: { version } };
}

/** Удалить заседание (только с ключом) — для уборки тестовых и по кнопке «Удалить с сервера». */
export async function deleteChairSession(code: string, key: string): Promise<ChairResult<null>> {
  if (!isChairCode(code)) return { ok: false, status: 404, error: "not_found" };
  const db = supabaseAdmin();
  if (!db) return { ok: false, status: 503, error: "no_db" };
  const { data: row } = await db.from(TABLE).select("edit_hash").eq("code", code).maybeSingle();
  if (!row) return { ok: false, status: 404, error: "not_found" };
  if (!sameHash(hashKey(key), row.edit_hash as string)) return { ok: false, status: 403, error: "forbidden" };
  const { error } = await db.from(TABLE).delete().eq("code", code);
  return error ? { ok: false, status: 500, error: "db" } : { ok: true, value: null };
}
