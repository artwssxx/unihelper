import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import type { Deck, deckSummary } from "@/lib/flashcards";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { deckTone, isOwn } from "./decks";
import { Glyph } from "./glyphs";
import { Bar, Pill, openDeck } from "./kit";

export type Summary = ReturnType<typeof deckSummary>;

/** Значок колоды: эмалевая стопка карточек. */
export function DeckBadge({ deck, size = 50 }: { deck: Deck; size?: number }) {
  const { t } = useTheme();
  const tone = deckTone(deck, t);
  return (
    <View style={{ width: size + 6, height: size + 6 }}>
      <View style={[styles.under, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: tone === t.navy ? t.accent : tone[1], opacity: tone === t.navy ? 0.35 : 0.45, transform: [{ rotate: "8deg" }] }]} />
      <LinearGradient colors={tone} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[styles.badge, { width: size, height: size, borderRadius: size * 0.3 }, tone === t.navy && { borderWidth: 1, borderColor: "rgba(143,168,255,0.45)" }]}>
        <View style={styles.rim} />
        <Glyph name={deck.source === "ai" ? "wand" : deck.source === "lesson" ? "doc" : "stack"} size={size * 0.46} color="#ffffff" width={2} />
      </LinearGradient>
    </View>
  );
}

/** Колода в списке: сколько повторить и новых сегодня, сколько изучено. */
export function DeckCard({ deck, s, index }: { deck: Deck; s: Summary; index: number }) {
  const { t } = useTheme();
  const ready = s.due + s.new > 0;
  const own = isOwn(deck);
  return (
    <Animated.View entering={FadeInDown.delay(40 + index * 50).springify().damping(17)}>
      <Press onPress={() => openDeck(deck.id)} scale={0.98} accessibilityRole="button">
        <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
          <DeckBadge deck={deck} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {deck.topic ? <Pill text={deck.topic} /> : null}
              {deck.source === "ai" ? <Pill text="собрано ИИ" tone="orange" /> : null}
            </View>
            <Txt v="title" numberOfLines={2} noTranslate={own}>{deck.title}</Txt>
            <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
              <Count n={s.due} label="повторить" color={s.due ? t.accent : t.faint} />
              <Count n={s.new} label="новых" color={s.new ? t.good : t.faint} />
            </View>
            <View style={{ gap: 5, marginTop: 2 }}>
              <Bar share={s.total ? s.seen / s.total : 0} color={t.acc} h={5} />
              <Txt v="tiny" color="faint">{`Изучено ${s.seen} из ${s.total}`}</Txt>
            </View>
          </View>
          <View style={[styles.go, { backgroundColor: ready ? t.infoBg : t.fill }]}>
            <Glyph name="right" size={18} color={ready ? t.accent : t.faint} width={2.4} />
          </View>
        </View>
      </Press>
    </Animated.View>
  );
}

function Count({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
      <Txt v="title" style={{ color }}>{n}</Txt>
      <Txt v="tiny" color="faint">{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, borderWidth: 1, padding: 14 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  under: { position: "absolute", right: 0, top: 0 },
  badge: { position: "absolute", left: 0, bottom: 0, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.3)" },
  go: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
