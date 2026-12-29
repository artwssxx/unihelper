import type { AnalyzeReply, UploadFile } from "@/lib/certUpload";
import type { ScoreExam } from "@/lib/scores";
import { api } from "~/lib/data";

// Запросы профиля — те же, что у сайта:
// сертификат — POST /api/scores/analyze { exam, text: "", file: { mime, base64 } } (файл не сохраняется, ИИ берёт только баллы и дату);
// Telegram — GET/POST/PATCH /api/telegram/link; удаление аккаунта — DELETE /api/account { confirm: "удалить" }.

export async function analyzeCertificate(exam: ScoreExam, file: UploadFile): Promise<{ ok: true; reply: AnalyzeReply } | { ok: false; message: string }> {
  const r = await api("/api/scores/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ exam, text: "", file }) }).catch(() => null);
  if (!r) return { ok: false, message: "Нет связи с сервером. Проверь интернет и попробуй ещё раз." };
  const j = (await r.json().catch(() => ({}))) as AnalyzeReply;
  if (!r.ok) return { ok: false, message: j.message ?? "Не получилось прочитать сертификат." };
  return { ok: true, reply: j };
}

export type TgStatus = { available: boolean; bot: string | null; linked: boolean; username: string | null; notify: boolean };

export async function telegramStatus(): Promise<TgStatus | null> {
  const r = await api("/api/telegram/link").catch(() => null);
  if (!r?.ok) return null;
  return (await r.json().catch(() => null)) as TgStatus | null;
}

/** Ссылка t.me/<бот>?start=<код> — действует час. */
export async function telegramLinkUrl(): Promise<{ url: string } | { message: string }> {
  const r = await api("/api/telegram/link", { method: "POST" }).catch(() => null);
  const j = r ? ((await r.json().catch(() => ({}))) as { url?: string; message?: string }) : {};
  if (r?.ok && j.url && /^https:\/\/t\.me\//.test(j.url)) return { url: j.url };
  return { message: j.message ?? "Не удалось получить ссылку." };
}

export async function setTelegramNotify(notify: boolean): Promise<boolean> {
  const r = await api("/api/telegram/link", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ notify }) }).catch(() => null);
  return Boolean(r?.ok);
}

/** Удалить аккаунт навсегда (сервер удаляет профиль, прогресс, связи с родителями, сессии дневника, сообщения). */
export async function deleteAccount(): Promise<boolean> {
  const r = await api("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "удалить" }) }).catch(() => null);
  return Boolean(r?.ok);
}
