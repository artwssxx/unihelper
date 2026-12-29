import type { UploadFile } from "@/lib/certUpload";
import { NO_NETWORK, readFileReply, readSchoolReply, type ImportReply, type SchoolSystem } from "@/lib/gradesEdit";
import { api } from "~/lib/data";

// Импорт оценок — те же запросы, что у сайта (components/grades/GradesImport.tsx):
// POST /api/grades/import { source: "emaktab" | "emis", login, password, remember, captcha? } — пароль уходит один раз,
// прямо в теле запроса; приложение его не хранит (ни на диске, ни в отчётах об ошибках) и не держит после ответа.
// POST /api/grades/import { source: "file", file: { mime, base64 } } — фото/PDF табеля, файл нигде не сохраняется.
// GET/DELETE /api/grades/link — сохранённые для автообновления сессии (не пароли) и их отключение.

export type LoginBody = { login: string; password: string; remember: boolean; captcha?: { answer: string; state: string } };

export async function schoolLogin(system: SchoolSystem, b: LoginBody, signal?: AbortSignal): Promise<ImportReply> {
  const body = JSON.stringify({
    source: system,
    login: b.login.trim(),
    password: b.password,
    remember: b.remember,
    ...(system === "emaktab" && b.captcha ? { captcha: { answer: b.captcha.answer.trim(), state: b.captcha.state } } : {}),
  });
  const r = await api("/api/grades/import", { method: "POST", headers: { "content-type": "application/json" }, body, signal }).catch(() => null);
  if (!r) return { kind: "error", message: NO_NETWORK };
  return readSchoolReply(system, await r.json().catch(() => null));
}

export async function fileImport(file: UploadFile, source: "photo" | "emis"): Promise<ImportReply> {
  const r = await api("/api/grades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source: "file", file }) }).catch(() => null);
  if (!r) return { kind: "error", message: NO_NETWORK };
  return readFileReply(source, await r.json().catch(() => null));
}

export type SchoolLink = { source: SchoolSystem; lastSync: string | null; expiresAt: string | null };

/** Подключённые для автообновления дневники. null — не удалось узнать. */
export async function schoolLinks(): Promise<SchoolLink[] | null> {
  const r = await api("/api/grades/link").catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { links?: { source?: string; last_sync?: string | null; expires_at?: string | null }[] } | null;
  return (j?.links ?? [])
    .filter((l): l is { source: SchoolSystem; last_sync?: string | null; expires_at?: string | null } => l.source === "emaktab" || l.source === "emis")
    .map((l) => ({ source: l.source, lastSync: l.last_sync ?? null, expiresAt: l.expires_at ?? null }));
}

/** Отключить автообновление: сервер удаляет сессию (у EMIS — ещё и завершает её). */
export async function unlinkSchool(source: SchoolSystem): Promise<boolean> {
  const r = await api(`/api/grades/link?source=${source}`, { method: "DELETE" }).catch(() => null);
  return Boolean(r?.ok);
}
