import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { shopItem } from "@/lib/coins";
import { refreshCoins, useCoins } from "~/lib/coins";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { buyTemplates } from "./api";
import { Glyph } from "./glyphs";
import { go } from "./kit";

// Закрытые Pro-функции портфолио — как ProLock с coins="portfolio_pro" на сайте: открыть навсегда за UniCoins или в Pro.

/** Плашка: Pro-шаблоны, свой цвет и без значка. */
export function ProLockCard({ title = "Pro-шаблоны, свой цвет и без значка", text = "Академический, Яркий и Ночной шаблоны. В Pro — или навсегда за UniCoins.", onUnlocked }: { title?: string; text?: string; onUnlocked?: () => void }) {
  const { t } = useTheme();
  const coins = useCoins();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const price = shopItem("portfolio_pro")?.price ?? 120;
  const short = coins ? price - coins.balance : 0;

  async function unlock() {
    setBusy(true);
    setErr(null);
    const r = await buyTemplates();
    await refreshCoins();
    setBusy(false);
    if (r.ok) onUnlocked?.();
    else setErr(r.message ?? "Не получилось.");
  }

  return (
    <Animated.View entering={FadeInDown.duration(320)} style={[styles.card, { backgroundColor: t.infoBg, borderColor: t.line }]}>
      <View style={styles.row}>
        <LinearGradient colors={t.cardBlue} style={styles.lock}><Glyph name="lock" size={18} color="#fff" width={2.2} /></LinearGradient>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title">{title}</Txt>
          <Txt v="small" color="muted">{text}</Txt>
        </View>
      </View>
      <View style={styles.btns}>
        <Press
          onPress={unlock}
          disabled={busy || !coins || short > 0}
          haptic="medium"
          accessibilityRole="button"
          accessibilityLabel={`Открыть за ${price} UniCoins`}
          style={[styles.btn, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2, opacity: !coins || short > 0 ? 0.55 : 1 }]}
        >
          {busy ? <ActivityIndicator size="small" color={t.gold} /> : <Glyph name="coin" size={17} color={t.gold} width={2.2} />}
          <Txt v="small">{busy ? "Открываем…" : `Открыть за ${price}`}</Txt>
        </Press>
        <Press onPress={() => go("/pro")} haptic="select" accessibilityRole="button" style={[styles.btn, { backgroundColor: t.blue, borderColor: t.blue }]}>
          <Glyph name="star" size={16} color="#fff" width={2.2} />
          <Txt v="small" color="white">Открыть в Pro</Txt>
        </Press>
      </View>
      {short > 0 && (
        <Press onPress={() => go("/coins")} haptic="select" accessibilityRole="link" style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
          <Txt v="small" color="accent">{`Не хватает ${short} UniCoins — как заработать`}</Txt>
        </Press>
      )}
      {err && <Txt v="small" style={{ color: t.bad }}>{err}</Txt>}
    </Animated.View>
  );
}

/** Маленькая пометка «Pro · …» с замком: ведёт к плашке открытия. */
export function ProTag({ title, onPress }: { title: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.94} accessibilityRole="button" accessibilityLabel={`${title}: доступно в Pro или за UniCoins`}>
      <LinearGradient colors={t.cardBlue} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tag}>
        <Glyph name="lock" size={12} color="#fff" width={2.4} />
        <Txt v="tiny" color="white">{`PRO · ${title}`}</Txt>
      </LinearGradient>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 12 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  lock: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  btns: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 42, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1 },
  tag: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 30, paddingHorizontal: 11, borderRadius: 999 },
});
