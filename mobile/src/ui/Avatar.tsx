import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { AVATAR_HEX, avatarInitials, isPhotoAvatar, presetById, type AvColor, type AvShape } from "@/lib/avatars";
import { Txt } from "./Txt";

// Аватар человека — как на сайте (components/avatar/UserAvatar.tsx): готовый рисунок из @/lib/avatars (те же фигуры,
// цвета — AVATAR_HEX = токены --av-* сайта), фото профиля Telegram/Google (только по выбору ученика) или буквы имени.

const hex = (k?: AvColor) => (k ? AVATAR_HEX[k] : "none");

function Shape({ s }: { s: AvShape }) {
  switch (s.k) {
    case "path":
      return <Path d={s.d} fill={hex(s.fill)} stroke={s.stroke ? hex(s.stroke) : undefined} strokeWidth={s.sw} strokeLinecap="round" strokeLinejoin="round" opacity={s.op} />;
    case "circle":
      return <Circle cx={s.cx} cy={s.cy} r={s.r} fill={hex(s.fill)} stroke={s.stroke ? hex(s.stroke) : undefined} strokeWidth={s.sw} opacity={s.op} />;
    case "ellipse":
      return <Ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={hex(s.fill)} opacity={s.op} />;
    case "rect":
      return <Rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} fill={hex(s.fill)} opacity={s.op} transform={s.rot ? `rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})` : undefined} />;
  }
}

export function Avatar({ avatar, name, size = 40 }: { avatar?: string | null; name?: string | null; size?: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  const box = { width: size, height: size, borderRadius: size / 2, overflow: "hidden" as const, alignItems: "center" as const, justifyContent: "center" as const };
  const p = presetById(avatar);
  if (p) {
    return (
      <View style={box}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Rect width={100} height={100} fill={hex(p.bg)} />
          {p.layers.map((l, i) => (
            <G key={i} transform={l.tf}>
              {l.shapes.map((s, j) => <Shape key={j} s={s} />)}
            </G>
          ))}
        </Svg>
      </View>
    );
  }
  if (isPhotoAvatar(avatar) && broken !== avatar) {
    return (
      <View style={box}>
        <Image source={{ uri: avatar }} style={{ width: size, height: size }} contentFit="cover" onError={() => setBroken(avatar)} />
      </View>
    );
  }
  return (
    <LinearGradient colors={["#ffb38a", "#ee7f4f"]} style={box}>
      <Txt v="h3" noTranslate style={{ color: "#14214d", fontSize: Math.round(size * 0.36) }}>{avatarInitials(name)}</Txt>
    </LinearGradient>
  );
}
