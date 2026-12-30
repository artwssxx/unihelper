import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useSyncExternalStore } from "react";
import { AVATAR_UPLOAD_MAX, avatarImageType } from "@/lib/avatars";
import { api } from "~/lib/data";
import { supabase } from "~/lib/supabase";

// Мой аватар (как lib/useAvatar.ts сайта): один общий снимок — «Ещё», выбор аватара и всё, где показан я.
// Копия того, что показывать, — на телефоне (uh-cache-avatar, удаляется при выходе), чтобы не мигали буквы.
// Сервер — /api/me/avatar (GET/PUT) и /api/me/avatar/upload (POST — своё фото, DELETE — удалить его).

export type MyAvatar = {
  /** Что показывать: id рисунка, адрес фото или null (буквы имени). */
  avatar: string | null;
  /** Сохранённый выбор: id рисунка, «photo», «upload» или null. */
  choice: string | null;
  /** Фото профиля из Telegram/Google, если есть. */
  photo: string | null;
  photoSource: "telegram" | "google" | "upload" | null;
  /** Своё загруженное фото (прошло проверку), если есть. */
  upload: string | null;
  /** Загрузка своего фото доступна на сервере. */
  uploadReady: boolean;
  /** Выбор аватара сохранится (колонка в базе есть). */
  ready: boolean;
  loaded: boolean;
};

const KEY = "uh-cache-avatar";
const EMPTY: MyAvatar = { avatar: null, choice: null, photo: null, photoSource: null, upload: null, uploadReady: false, ready: false, loaded: false };
let snap: MyAvatar = EMPTY;
const subs = new Set<() => void>();
const set = (next: MyAvatar) => {
  snap = next;
  subs.forEach((f) => f());
  AsyncStorage.setItem(KEY, JSON.stringify({ avatar: next.avatar })).catch(() => {});
};

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!raw || snap.loaded) return;
    const c = JSON.parse(raw) as { avatar?: string | null };
    snap = { ...snap, avatar: c.avatar ?? null };
    subs.forEach((f) => f());
  })
  .catch(() => {});

supabase.auth.onAuthStateChange((e) => {
  if (e === "SIGNED_OUT") { snap = EMPTY; subs.forEach((f) => f()); }
});

let inflight: Promise<void> | null = null;
export function loadMyAvatar(): Promise<void> {
  inflight ??= (async () => {
    const r = await api("/api/me/avatar", { headers: { "cache-control": "no-store" } }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as Partial<MyAvatar> | null) : null;
    if (!j) return;
    set({
      avatar: j.avatar ?? null, choice: j.choice ?? null, photo: j.photo ?? null, photoSource: j.photoSource ?? null,
      upload: j.upload ?? null, uploadReady: Boolean(j.uploadReady), ready: Boolean(j.ready), loaded: true,
    });
  })().finally(() => { inflight = null; });
  return inflight;
}

type Result = { ok: boolean; message?: string };

/** Сохранить выбор: сразу на экране, потом на сервере; не получилось — вернуть как было. */
export async function saveMyAvatar(choice: string | null): Promise<Result> {
  const prev = snap;
  set({ ...prev, choice, avatar: choice === "photo" ? prev.photo : choice === "upload" ? prev.upload : choice });
  const r = await api("/api/me/avatar", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ avatar: choice }) }).catch(() => null);
  const j = r ? ((await r.json().catch(() => ({}))) as { avatar?: string | null; message?: string }) : {};
  if (!r?.ok) {
    set(prev);
    return { ok: false, message: j.message ?? "Не получилось сохранить. Проверь интернет." };
  }
  set({ ...prev, choice, avatar: j.avatar ?? null });
  return { ok: true };
}

/**
 * Своё фото: из галереи (квадратная обрезка), проверка типа и размера как на сервере, отправка.
 * Сервер пересобирает картинку без метаданных и пропускает только после проверки ИИ; принятое сразу становится аватаром.
 * null — ученик передумал.
 */
export async function pickAndUpload(onUploading: () => void): Promise<Result | null> {
  let res: ImagePicker.ImagePickerResult;
  try {
    res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      exif: false,
      base64: false,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
  } catch {
    return { ok: false, message: "Не получилось открыть галерею." };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await (await fetch(a.uri)).arrayBuffer());
  } catch {
    return { ok: false, message: "Не получилось прочитать фото. Выбери его ещё раз." };
  }
  const type = avatarImageType(bytes);
  if (!type) return { ok: false, message: "Нужна картинка JPG, PNG или WEBP." };
  if (bytes.byteLength > AVATAR_UPLOAD_MAX) return { ok: false, message: "Фото больше 5 МБ — выбери поменьше." };
  onUploading();
  const fd = new FormData();
  // Файл в React Native — ссылка на него, имя и тип (тип уже проверен по байтам).
  fd.append("file", { uri: a.uri, name: `avatar.${type.split("/")[1]}`, type } as unknown as Blob);
  const r = await api("/api/me/avatar/upload", { method: "POST", body: fd }).catch(() => null);
  const j = r ? ((await r.json().catch(() => ({}))) as { upload?: string; message?: string }) : {};
  if (!r?.ok || !j.upload) return { ok: false, message: j.message ?? "Не получилось загрузить фото. Проверь интернет." };
  set({ ...snap, choice: "upload", avatar: j.upload, upload: j.upload });
  return { ok: true };
}

/** Удалить своё фото (если оно было аватаром — останутся буквы имени). */
export async function deleteMyUpload(): Promise<Result> {
  const prev = snap;
  const r = await api("/api/me/avatar/upload", { method: "DELETE" }).catch(() => null);
  if (!r?.ok) return { ok: false, message: "Не получилось удалить фото." };
  set({ ...prev, upload: null, ...(prev.choice === "upload" ? { choice: null, avatar: null } : {}) });
  return { ok: true };
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const get = () => snap;

/** Мой аватар; при первом показе — свежий с сервера. */
export function useMyAvatar(): MyAvatar {
  const s = useSyncExternalStore(subscribe, get, get);
  useEffect(() => { if (!snap.loaded) void loadMyAvatar(); }, []);
  return s;
}
