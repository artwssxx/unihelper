import { NextResponse } from "next/server";
import { z } from "zod";
import { AVATAR_PHOTO, AVATAR_UPLOAD, isAvatarChoice, photoSource, resolveAvatar, safePhotoUrl } from "@/lib/avatars";
import { getUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

// Мой аватар: выбор (готовый рисунок, фото профиля Telegram/Google, своё фото после проверки ИИ или буквы имени) —
// в user_state.avatar, чтобы его видели другие участники (карточки, чаты, друзья).
// Фото профиля — то, что отдал Telegram (вход через виджет или мини-приложение) или Google при входе;
// своё фото — user_state.avatar_upload (загрузка и проверка — /api/me/avatar/upload).
// До миграции 0052 колонки avatar нет: GET отвечает ready: false, PUT — 503.

type Row = { avatar?: string | null; avatar_url: string | null; avatar_upload?: string | null };

async function readRow(db: SupabaseClient, userId: string): Promise<{ row: Row | null; ready: boolean }> {
  const all = await db.from("user_state").select("avatar,avatar_url,avatar_upload").eq("user_id", userId).maybeSingle();
  if (!all.error) return { row: (all.data as Row | null) ?? null, ready: true };
  const full = await db.from("user_state").select("avatar,avatar_url").eq("user_id", userId).maybeSingle();
  if (!full.error) return { row: (full.data as Row | null) ?? null, ready: true };
  const old = await db.from("user_state").select("avatar_url").eq("user_id", userId).maybeSingle();
  return { row: (old.data as Row | null) ?? null, ready: false };
}

/** Фото профиля: сохранённое при входе через Telegram или из данных входа Google. */
async function photoOf(db: SupabaseClient, userId: string, row: Row | null): Promise<string | null> {
  const saved = photoSource(row?.avatar_url) === "upload" ? null : safePhotoUrl(row?.avatar_url);
  if (saved) return saved;
  const { data } = await db.auth.admin.getUserById(userId);
  const m = (data?.user?.user_metadata ?? {}) as Record<string, unknown>;
  return safePhotoUrl((m.avatar_url as string) || (m.picture as string) || null);
}

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ ready: false, choice: null, avatar: null, photo: null, photoSource: null });
  const { row, ready } = await readRow(db, user.id);
  const photo = await photoOf(db, user.id, row);
  const choice = ready && isAvatarChoice(row?.avatar ?? null) ? (row?.avatar ?? null) : null;
  const upload = photoSource(row?.avatar_upload) === "upload" ? safePhotoUrl(row?.avatar_upload) : null;
  return NextResponse.json(
    { ready, choice, avatar: resolveAvatar(choice, photo, upload), photo, photoSource: photoSource(photo), upload, uploadReady: ready && row != null && "avatar_upload" in row },
    { headers: { "cache-control": "private, no-store" } },
  );
}

const body = z.object({ avatar: z.string().max(40).nullable() });

export async function PUT(req: Request) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "no_database" }, { status: 503 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isAvatarChoice(parsed.data.avatar)) return NextResponse.json({ error: "invalid", message: "Такого аватара нет." }, { status: 400 });
  const choice = parsed.data.avatar;
  const { row, ready } = await readRow(db, user.id);
  if (!ready) return NextResponse.json({ error: "not_ready", message: "Выбор аватара заработает совсем скоро." }, { status: 503 });
  const upload = photoSource(row?.avatar_upload) === "upload" ? safePhotoUrl(row?.avatar_upload) : null;
  if (choice === AVATAR_UPLOAD && !upload) return NextResponse.json({ error: "no_upload", message: "Сначала загрузи своё фото." }, { status: 400 });
  let photo: string | null = null;
  if (choice === AVATAR_PHOTO) {
    photo = await photoOf(db, user.id, row);
    if (!photo) return NextResponse.json({ error: "no_photo", message: "Фото профиля не нашли: войди через Telegram, чтобы взять фото оттуда." }, { status: 400 });
  }
  const patch = { avatar: choice, ...(photo ? { avatar_url: photo } : {}) };
  const { error } = row
    ? await db.from("user_state").update(patch).eq("user_id", user.id)
    : await db.from("user_state").upsert({ user_id: user.id, ...patch }, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: "db", message: "Не получилось сохранить. Попробуй ещё раз." }, { status: 500 });
  return NextResponse.json({ ok: true, choice, avatar: resolveAvatar(choice, photo ?? row?.avatar_url, upload) });
}
