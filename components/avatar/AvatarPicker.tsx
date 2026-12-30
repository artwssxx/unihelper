"use client";

import { useRef, useState } from "react";
import * as I from "@/components/icons";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth";
import { AVATAR_PHOTO, AVATAR_PRESETS, AVATAR_UPLOAD, AVATAR_UPLOAD_MAX } from "@/lib/avatars";
import { deleteMyUpload, saveMyAvatar, uploadMyAvatar, useMyAvatar } from "@/lib/useAvatar";
import { tgHaptic } from "@/lib/telegramApp";
import AvatarArt from "./AvatarArt";
import UserAvatar from "./UserAvatar";

// Выбор аватара: 12 готовых рисунков, фото профиля из Telegram/Google (если есть), своё фото и буквы имени.
// Своё фото сервер обрезает, убирает метаданные и пропускает только после проверки ИИ (участники — несовершеннолетние).
// Сохраняется сразу по нажатию.

export default function AvatarPicker({ name }: { name: string }) {
  const { user } = useAuth();
  const me = useMyAvatar();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!user) return null;
  const choice = me?.choice ?? null;
  const disabled = busy || !me?.loaded || !me.ready;

  async function pick(next: string | null) {
    if (disabled || next === choice) return;
    tgHaptic("select");
    setBusy(true);
    setMsg(null);
    const r = await saveMyAvatar(next);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Сохранено — так тебя видят в комьюнити и у друзей." } : { ok: false, text: r.message ?? "Не получилось сохранить." });
    if (r.ok) track("avatar_set", { kind: next === AVATAR_PHOTO ? "photo" : next === AVATAR_UPLOAD ? "upload" : next ? "preset" : "letters" });
  }

  async function onFile(f: File | undefined) {
    if (!f || uploading) return;
    setMsg(null);
    if (f.size > AVATAR_UPLOAD_MAX) return setMsg({ ok: false, text: "Фото больше 5 МБ — выбери поменьше." });
    setUploading(true);
    const r = await uploadMyAvatar(f);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    setMsg(r.ok ? { ok: true, text: "Фото прошло проверку и стало аватаром." } : { ok: false, text: r.message ?? "Не получилось загрузить фото." });
    if (r.ok) track("avatar_set", { kind: "upload" });
  }

  async function removeUpload() {
    if (uploading || busy) return;
    setBusy(true);
    const r = await deleteMyUpload();
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Своё фото удалено." } : { ok: false, text: r.message ?? "Не получилось удалить фото." });
  }

  const tile = (on: boolean) =>
    `relative flex aspect-square w-full items-center justify-center rounded-full sm:w-[72px] outline-none transition focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 ${on ? "ring-[3px] ring-primary ring-offset-2 ring-offset-[var(--surface-solid)]" : "hover:scale-[1.04]"}`;
  const Mark = ({ on }: { on: boolean }) =>
    on ? (
      <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface-solid bg-primary text-white">
        <I.Check size={13} />
      </span>
    ) : null;

  return (
    <div className="space-y-3">
      {me?.loaded && !me.ready && <p className="rounded-xl bg-orange-soft px-3 py-2 text-sm font-semibold text-orange-ink-2">Выбор аватара заработает совсем скоро.</p>}
      <div role="radiogroup" aria-label="Аватар" className="grid grid-cols-4 gap-3 sm:flex sm:flex-wrap">
        <button type="button" role="radio" aria-checked={choice === null} aria-label="Буквы имени" title="Буквы имени" disabled={disabled} className={tile(choice === null)} onClick={() => pick(null)}>
          <UserAvatar avatar={null} name={name} size={64} fill />
          <Mark on={choice === null} />
        </button>
        {me?.photo && (
          <button
            type="button" role="radio" aria-checked={choice === AVATAR_PHOTO} disabled={disabled} className={tile(choice === AVATAR_PHOTO)} onClick={() => pick(AVATAR_PHOTO)}
            aria-label={me.photoSource === "google" ? "Фото из Google" : "Фото из Telegram"} title={me.photoSource === "google" ? "Фото из Google" : "Фото из Telegram"}
          >
            <UserAvatar avatar={me.photo} name={name} size={64} fill />
            <Mark on={choice === AVATAR_PHOTO} />
          </button>
        )}
        {me?.upload && (
          <button type="button" role="radio" aria-checked={choice === AVATAR_UPLOAD} aria-label="Своё фото" title="Своё фото" disabled={disabled} className={tile(choice === AVATAR_UPLOAD)} onClick={() => pick(AVATAR_UPLOAD)}>
            <UserAvatar avatar={me.upload} name={name} size={64} fill />
            <Mark on={choice === AVATAR_UPLOAD} />
          </button>
        )}
        {AVATAR_PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={choice === p.id} aria-label={p.label} title={p.label} disabled={disabled} className={tile(choice === p.id)} onClick={() => pick(p.id)}>
            <span className="block h-full w-full overflow-hidden rounded-full"><AvatarArt id={p.id} className="block h-full w-full" /></span>
            <Mark on={choice === p.id} />
          </button>
        ))}
      </div>
      {me?.uploadReady && (
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-hidden tabIndex={-1} onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" className="btn-secondary min-h-10 px-4 py-2 text-sm" disabled={uploading || busy || !me.ready} onClick={() => fileRef.current?.click()}>
            <I.Upload size={16} /> {uploading ? "Проверяем фото…" : me.upload ? "Загрузить другое фото" : "Загрузить своё фото"}
          </button>
          {me.upload && (
            <button type="button" className="min-h-10 rounded-xl px-3 text-sm font-bold text-muted hover:text-red" disabled={uploading || busy} onClick={removeUpload}>
              Удалить своё фото
            </button>
          )}
        </div>
      )}
      <p className="text-xs text-muted">
        Своё фото увидят участники комьюнити и друзья. Перед публикацией его проверяет ИИ: без откровенного, насилия, контактов и документов. Метаданные и геолокация из файла удаляются. Фото из Telegram показывается, только если ты сам(а) его выберешь.
      </p>
      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-green" : "text-red"}`} role="status">{msg.text}</p>}
    </div>
  );
}
