"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiFetch, useAuth } from "./auth";

// Мой аватар (шапка кабинета, «Ещё», профиль): один общий снимок на вкладку, копия в localStorage —
// чтобы после перезагрузки аватар был сразу, а не буквы на полсекунды. Сервер — /api/me/avatar.

export type MyAvatar = {
  userId: string;
  /** Что показывать: id рисунка, адрес фото или null (буквы имени). */
  avatar: string | null;
  /** Сохранённый выбор: id рисунка, «photo» или null. */
  choice: string | null;
  /** Фото профиля из Telegram/Google, если есть (можно выбрать). */
  photo: string | null;
  photoSource: "telegram" | "google" | "upload" | null;
  /** Своё загруженное фото (прошло проверку), если есть. */
  upload: string | null;
  /** Загрузка своего фото доступна (миграция 0055 применена). */
  uploadReady: boolean;
  /** Колонка аватара в базе есть (миграция применена) — выбор сохранится. */
  ready: boolean;
  loaded: boolean;
};

const KEY = "uh-avatar";
let snap: MyAvatar | null = null;
const subs = new Set<() => void>();
let loading: string | null = null;
const emit = () => subs.forEach((f) => f());

function cached(userId: string): MyAvatar | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null") as { userId?: string; avatar?: string | null } | null;
    return c?.userId === userId ? { userId, avatar: c.avatar ?? null, choice: null, photo: null, photoSource: null, upload: null, uploadReady: false, ready: false, loaded: false } : null;
  } catch {
    return null;
  }
}
function set(next: MyAvatar) {
  snap = next;
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId: next.userId, avatar: next.avatar }));
  } catch {}
  emit();
}

async function load(userId: string, force = false) {
  if ((loading === userId || (snap?.userId === userId && snap.loaded)) && !force) return;
  loading = userId;
  const r = await apiFetch("/api/me/avatar", { cache: "no-store" }).catch(() => null);
  loading = null;
  const j = r?.ok ? ((await r.json().catch(() => null)) as Omit<MyAvatar, "userId" | "loaded"> | null) : null;
  if (!j) return;
  set({ userId, avatar: j.avatar ?? null, choice: j.choice ?? null, photo: j.photo ?? null, photoSource: j.photoSource ?? null, upload: j.upload ?? null, uploadReady: Boolean(j.uploadReady), ready: Boolean(j.ready), loaded: true });
}

/** Сохранить выбор: сразу на экране, потом на сервере; не получилось — вернуть как было. */
export async function saveMyAvatar(choice: string | null): Promise<{ ok: boolean; message?: string }> {
  const prev = snap;
  if (!prev) return { ok: false, message: "Войди в аккаунт." };
  const optimistic = choice === "photo" ? prev.photo : choice === "upload" ? prev.upload : choice;
  set({ ...prev, choice, avatar: optimistic });
  const r = await apiFetch("/api/me/avatar", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ avatar: choice }) }).catch(() => null);
  const j = r ? ((await r.json().catch(() => ({}))) as { avatar?: string | null; message?: string }) : {};
  if (!r?.ok) {
    set(prev);
    return { ok: false, message: j.message ?? "Не получилось сохранить. Проверь интернет." };
  }
  set({ ...prev, choice, avatar: j.avatar ?? null });
  return { ok: true };
}

export function useMyAvatar(): MyAvatar | null {
  const { user } = useAuth();
  const id = user?.id ?? null;
  const cur = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => snap,
    () => null,
  );
  useEffect(() => {
    if (!id) return;
    if (!snap || snap.userId !== id) {
      const c = cached(id);
      if (c) {
        snap = c;
        emit();
      }
    }
    void load(id);
  }, [id]);
  return id && cur?.userId === id ? cur : null;
}

/** Загрузить своё фото: сервер пересобирает картинку и проверяет её ИИ; принятое сразу становится аватаром. */
export async function uploadMyAvatar(file: File): Promise<{ ok: boolean; message?: string }> {
  const prev = snap;
  if (!prev) return { ok: false, message: "Войди в аккаунт." };
  const fd = new FormData();
  fd.append("file", file);
  const r = await apiFetch("/api/me/avatar/upload", { method: "POST", body: fd }).catch(() => null);
  const j = r ? ((await r.json().catch(() => ({}))) as { upload?: string; message?: string }) : {};
  if (!r?.ok || !j.upload) return { ok: false, message: j.message ?? "Не получилось загрузить фото. Проверь интернет." };
  set({ ...prev, choice: "upload", avatar: j.upload, upload: j.upload });
  return { ok: true };
}

/** Удалить своё фото (если оно было аватаром — останутся буквы имени). */
export async function deleteMyUpload(): Promise<{ ok: boolean; message?: string }> {
  const prev = snap;
  if (!prev) return { ok: false, message: "Войди в аккаунт." };
  const r = await apiFetch("/api/me/avatar/upload", { method: "DELETE" }).catch(() => null);
  if (!r?.ok) return { ok: false, message: "Не получилось удалить фото." };
  set({ ...prev, upload: null, ...(prev.choice === "upload" ? { choice: null, avatar: null } : {}) });
  return { ok: true };
}
