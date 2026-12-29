import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo, useState } from "react";
import { PixelRatio, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { typeName, type EventItem } from "@/lib/content/events";
import { SITE, SUPABASE_URL } from "~/lib/config";
import { coverSrc, coverWidthFor, isOurCover } from "@/lib/coverLayout";
import { useTheme } from "~/theme/ThemeProvider";
import type { Theme } from "~/theme/tokens";
import { Txt } from "~/ui/Txt";
import { XIcon, type XIconName } from "./icons";

// Обложка ивента — как на сайте: из сервиса обложек (lib/coverLayout.ts) — 16:9, афиша целиком на фоне её цветов;
// чужая картинка — целиком на размытой копии. Нет обложки или не загрузилась — своя «эмаль» по типу ивента с рендером.

/** Ссылка на обложку: из хранилища — как есть, относительная — от сайта. */
export function coverUrl(e: Pick<EventItem, "cover">): string | null {
  const c = e.cover?.trim();
  if (!c) return null;
  if (/^https?:\/\//i.test(c)) return c;
  if (c.startsWith("//")) return `https:${c}`;
  return `${SITE}${c.startsWith("/") ? "" : "/"}${c}`;
}

const R = {
  key: require("../../../assets/renders/key.webp"),
  fox: require("../../../assets/renders/fox.webp"),
  letter: require("../../../assets/renders/letter.webp"),
  plane: require("../../../assets/renders/plane.webp"),
  balloonO: require("../../../assets/renders/balloon-orange.webp"),
  balloonB: require("../../../assets/renders/balloon-blue.webp"),
  coin: require("../../../assets/renders/coin.webp"),
} as const;

type Art = { colors: (t: Theme) => readonly [string, string]; icon: XIconName; render: number; ratio: number };
const ART: Record<EventItem["type"], Art> = {
  olympiad: { colors: (t) => t.navy, icon: "trophy", render: R.key, ratio: 342 / 420 },
  hackathon: { colors: (t) => t.cardBlue, icon: "code", render: R.fox, ratio: 620 / 720 },
  summer_school: { colors: (t) => t.cardOrange, icon: "sunrise", render: R.letter, ratio: 432 / 380 },
  webinar: { colors: (t) => [t.cardBlue[1], t.navy[1]], icon: "mic", render: R.plane, ratio: 215 / 140 },
  volunteering: { colors: (t) => t.cardOrange, icon: "heart", render: R.balloonO, ratio: 158 / 240 },
  club: { colors: (t) => t.cardBlue, icon: "people", render: R.balloonB, ratio: 158 / 240 },
  other: { colors: (t) => t.navy, icon: "spark", render: R.coin, ratio: 381 / 420 },
};
export const typeArt = (e: Pick<EventItem, "type">) => ART[e.type] ?? ART.other;

/** Повторяемые «случайные» числа 0…1 от зерна (Park–Miller). */
function prng(seed: number) {
  let s = seed || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Звёзды и созвездие — узор по id ивента (у каждого ивента свой, но всегда одинаковый). */
function useStars(seed: string, n = 26) {
  return useMemo(() => {
    const rnd = prng([...seed].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 2147483647, 7));
    const stars = Array.from({ length: n }, () => ({ x: rnd() * 160, y: rnd() * 90, r: rnd() ** 2.4 * 1.1 + 0.25, o: 0.25 + rnd() * 0.6 }));
    const line = Array.from({ length: 5 }, (_, i) => ({ x: 18 + i * 22 + rnd() * 12, y: 18 + rnd() * 40 }));
    return { stars, line };
  }, [seed, n]);
}

type Props = {
  e: Pick<EventItem, "id" | "type" | "typeLabel" | "cover">;
  style?: StyleProp<ViewStyle>;
  /** Прокрутка: −1…1 — фон и рендер чуть смещаются (параллакс); reveal 0…1 — картинка «подъезжает». */
  progress?: SharedValue<number>;
  reveal?: SharedValue<number>;
  /** Подпись типа на запасной обложке: обычная, крупная или без неё (на экране ивента тип — под обложкой). */
  label?: "normal" | "big" | false;
};

export function EventCover({ e, style, progress, reveal, label = "normal" }: Props) {
  const { t } = useTheme();
  const url = coverUrl(e);
  const [broken, setBroken] = useState(false);
  const [raw, setRaw] = useState(false);
  const { width } = useWindowDimensions();
  const zero = useSharedValue(0), one = useSharedValue(1);
  const p = progress ?? zero, rv = reveal ?? one;
  const bg = useAnimatedStyle(() => ({ transform: [{ translateY: p.value * 16 }, { scale: 1.3 }] }));
  const fg = useAnimatedStyle(() => ({ transform: [{ scale: 0.9 + 0.1 * rv.value }], opacity: 0.55 + 0.45 * rv.value }));
  if (!url || broken) return <CoverArt e={e} style={style} progress={p} label={label} />;
  // Наша обложка — уже собранная 16:9 (сайт, /api/cover): афиша на спокойном фоне её цветов, без размытой копии.
  // Не загрузилась — старый способ: оригинал целиком на размытой копии.
  const ready = !raw && isOurCover(url, SUPABASE_URL);
  if (ready) {
    const src = coverSrc(url, SUPABASE_URL, coverWidthFor(width, PixelRatio.get()), SITE)!;
    return (
      <View style={[styles.frame, { backgroundColor: t.navy[1] }, style]}>
        <Animated.View style={[StyleSheet.absoluteFill, fg]}>
          <Image source={{ uri: src }} contentFit="cover" style={StyleSheet.absoluteFill} transition={260} cachePolicy="memory-disk" onError={() => setRaw(true)} accessibilityIgnoresInvertColors />
        </Animated.View>
      </View>
    );
  }
  return (
    <View style={[styles.frame, { backgroundColor: t.navy[1] }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, bg]}>
        <Image source={{ uri: url }} blurRadius={28} contentFit="cover" style={StyleSheet.absoluteFill} cachePolicy="memory-disk" />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(8,14,40,0.25)" }]} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, fg]}>
        <Image source={{ uri: url }} contentFit="contain" style={StyleSheet.absoluteFill} transition={260} cachePolicy="memory-disk" onError={() => setBroken(true)} accessibilityIgnoresInvertColors />
      </Animated.View>
    </View>
  );
}

/** Запасная обложка: эмаль по типу ивента, звёзды, созвездие и рендер, который мягко сдвигается при прокрутке. */
export function CoverArt({ e, style, progress, label = "normal" }: { e: Props["e"]; style?: StyleProp<ViewStyle>; progress: SharedValue<number>; label?: Props["label"] }) {
  const { t } = useTheme();
  const art = typeArt(e);
  const { stars, line } = useStars(e.id);
  const render = useAnimatedStyle(() => ({ transform: [{ translateY: progress.value * -14 }, { rotate: `${-6 + progress.value * 4}deg` }] }));
  const sky = useAnimatedStyle(() => ({ transform: [{ translateY: progress.value * 6 }] }));
  const pathD = line.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ");
  return (
    <View style={[styles.frame, { backgroundColor: t.navy[1] }, style]}>
      <LinearGradient colors={art.colors(t)} start={{ x: 0.05, y: 0 }} end={{ x: 0.95, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(238,127,79,0.32)", "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.35, y: 0.7 }} style={StyleSheet.absoluteFill} />
      <Animated.View style={[StyleSheet.absoluteFill, sky]}>
        <Svg width="100%" height="100%" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice">
          {stars.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity={s.o} />)}
          <Path d={pathD} stroke="rgba(255,255,255,0.35)" strokeWidth={0.4} fill="none" />
          {line.map((s, i) => <Circle key={`l${i}`} cx={s.x} cy={s.y} r={1.1} fill="#ffffff" opacity={0.9} />)}
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.render, render]} pointerEvents="none">
        <Image source={art.render} contentFit="contain" style={{ height: "100%", aspectRatio: art.ratio }} />
      </Animated.View>
      {label ? (
        <View style={[styles.label, label === "big" && { left: 22, bottom: 20 }]}>
          <View style={styles.iconBubble}><XIcon name={art.icon} size={label === "big" ? 22 : 18} color="#ffffff" /></View>
          <Txt v="h2" serif color="white" numberOfLines={1} style={{ marginTop: 6, fontSize: label === "big" ? 38 : 30, lineHeight: label === "big" ? 42 : 34 }}>{typeName(e)}</Txt>
        </View>
      ) : null}
      <View style={styles.rim} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: "100%", aspectRatio: 16 / 9, overflow: "hidden" },
  render: { position: "absolute", right: "4%", top: "12%", bottom: "8%", alignItems: "flex-end", justifyContent: "center" },
  label: { position: "absolute", left: 16, bottom: 14, right: "36%" },
  iconBubble: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.16)" },
});
