import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { AVATAR_REJECT, AVATAR_UPLOAD, AVATAR_UPLOADS_PER_DAY, avatarImageType, photoSource } from "@/lib/avatars";
import { llm } from "./llm";
import type { SupabaseClient } from "@supabase/supabase-js";

// Своё фото в аватаре. Участники — несовершеннолетние, поэтому:
// 1) картинку пересобираем: 320×320 WebP, без EXIF/геолокации и прочих метаданных (sharp их не переносит);
// 2) публикуем только после проверки ИИ (откровенное, насилие, оружие, алкоголь, символы ненависти, контакты, документы);
//    ИИ недоступен — фото не принимаем (запасной вариант — готовые рисунки и фото из Telegram), без проверки ничего не публикуется;
// 3) не больше AVATAR_UPLOADS_PER_DAY загрузок в сутки; прошлое фото удаляется.
const BUCKET = "avatars";

const verdictSchema = z.object({
  allowed: z.boolean(),
  reason: z.enum(["ok", "nudity", "violence", "drugs", "hate", "contacts", "document", "other"]),
});

const SYSTEM = `Ты проверяешь картинку, которую подросток (школьник 13–18 лет) хочет поставить аватаром на образовательной платформе, где общаются несовершеннолетние.
Разрешено: портрет или селфи, фото с друзьями без лишнего, животные, природа, рисунки, мемы и картинки без запрещённого.
Запрещено (allowed=false и причина):
- nudity — обнажённое тело, бельё, откровенные позы или сексуальный подтекст;
- violence — насилие, кровь, раны, оружие (в том числе игрушечное в угрожающей позе);
- drugs — алкоголь, сигареты, вейпы, наркотики;
- hate — символы ненависти, экстремизм, оскорбительные жесты;
- contacts — читаемые номер телефона, адрес, ник в соцсетях, почта, QR-код;
- document — паспорт, ID-карта, аттестат, свидетельство, банковская карта или другой документ;
- other — иное явно неподходящее (шок-контент, реклама).
Если сомневаешься — запрещай. Разрешённое — allowed=true и reason="ok".`;

export type UploadResult = { ok: true; url: string } | { ok: false; status: number; error: string; message: string };

async function todayCount(db: SupabaseClient, userId: string): Promise<number> {
  const { data } = await db.storage.from(BUCKET).list(userId, { limit: 100 });
  const since = Date.now() - 24 * 3600_000;
  return (data ?? []).filter((f) => f.created_at && Date.parse(f.created_at) > since).length;
}

/** Удалить загруженные фото ученика (все или кроме keep). */
export async function removeUploads(db: SupabaseClient, userId: string, keep?: string): Promise<void> {
  const { data } = await db.storage.from(BUCKET).list(userId, { limit: 100 });
  const paths = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (paths.length) await db.storage.from(BUCKET).remove(paths);
}

export async function uploadAvatar(db: SupabaseClient, userId: string, bytes: Uint8Array): Promise<UploadResult> {
  if (!avatarImageType(bytes)) return { ok: false, status: 400, error: "type", message: "Нужна картинка JPG, PNG или WEBP." };
  if ((await todayCount(db, userId)) >= AVATAR_UPLOADS_PER_DAY) return { ok: false, status: 429, error: "limit", message: "Сегодня фото меняли уже много раз — попробуй завтра." };

  let webp: Buffer, check: Buffer;
  try {
    const img = sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 }).rotate();
    webp = await img.clone().resize(320, 320, { fit: "cover", position: "attention" }).webp({ quality: 82 }).toBuffer();
    check = await sharp(webp).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return { ok: false, status: 400, error: "broken", message: "Не получилось открыть картинку — попробуй другую." };
  }

  const m = llm();
  if (!m) return { ok: false, status: 503, error: "no_check", message: "Проверка фото сейчас недоступна — выбери рисунок или попробуй позже." };
  let verdict: z.infer<typeof verdictSchema>;
  try {
    verdict = await m.json({
      system: SYSTEM,
      user: "Проверь эту картинку для аватара. Ответь allowed и reason.",
      schema: verdictSchema,
      tier: "fast",
      maxTokens: 200,
      timeoutMs: 25_000,
      images: [{ mime: "image/jpeg", data: check.toString("base64") }],
    });
  } catch {
    return { ok: false, status: 503, error: "no_check", message: "Не получилось проверить фото — попробуй через минуту." };
  }
  if (!verdict.allowed || verdict.reason !== "ok") {
    const reason = verdict.reason === "ok" ? "other" : verdict.reason;
    return { ok: false, status: 422, error: `rejected_${reason}`, message: `${AVATAR_REJECT[reason]} Выбери другое фото или рисунок.` };
  }

  const path = `${userId}/${randomBytes(9).toString("hex")}.webp`;
  const up = await db.storage.from(BUCKET).upload(path, webp, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (up.error) return { ok: false, status: 500, error: "storage", message: "Не получилось сохранить фото. Попробуй ещё раз." };
  const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  if (photoSource(url) !== "upload") {
    await db.storage.from(BUCKET).remove([path]);
    return { ok: false, status: 500, error: "url", message: "Не получилось сохранить фото." };
  }
  const { error } = await db.from("user_state").update({ avatar: AVATAR_UPLOAD, avatar_upload: url }).eq("user_id", userId);
  if (error) {
    await db.storage.from(BUCKET).remove([path]);
    return { ok: false, status: 503, error: "not_ready", message: "Загрузка фото заработает совсем скоро." };
  }
  await removeUploads(db, userId, path);
  return { ok: true, url };
}
