"use client";

import { useState } from "react";
import { avatarInitials, isPhotoAvatar, isPresetId } from "@/lib/avatars";
import AvatarArt from "./AvatarArt";

// Аватар человека везде, где он показан (шапка, «Ещё», комьюнити, друзья, ивенты): готовый рисунок, фото профиля
// (Telegram/Google — только по выбору ученика) или буквы имени. Фото не загрузилось — буквы.

/** fill — во всю ширину родителя (сетка выбора); size тогда задаёт только размер букв. */
export default function UserAvatar({ avatar, name, size = 40, fill = false, className = "" }: { avatar?: string | null; name?: string | null; size?: number; fill?: boolean; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const box = `inline-flex flex-none items-center justify-center overflow-hidden rounded-full ${fill ? "h-full w-full" : ""} ${className}`;
  const style = fill ? {} : { width: size, height: size };
  if (isPresetId(avatar)) {
    return (
      <span aria-hidden className={box} style={style}>
        <AvatarArt id={avatar} size={size} className="block h-full w-full" />
      </span>
    );
  }
  const letters = <span translate="no">{avatarInitials(name)}</span>;
  const lettersStyle = { ...style, fontSize: Math.round(size * 0.38), background: "var(--grad)" };
  if (isPhotoAvatar(avatar) && broken !== avatar) {
    // Пока фото грузится (или если сервер фото не отвечает) — под ним видны буквы имени.
    return (
      <span aria-hidden className={`relative ${box} font-extrabold text-white`} style={lettersStyle}>
        {letters}
        {/* Фото с серверов Telegram/Google (адрес проверен на сервере, lib/avatars.ts); next/image для чужих доменов не настроен. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={avatar} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(avatar)} className="absolute inset-0 h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span aria-hidden className={`${box} font-extrabold text-white`} style={lettersStyle}>
      {letters}
    </span>
  );
}
