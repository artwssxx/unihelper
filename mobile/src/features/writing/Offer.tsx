import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { shopItem } from "@/lib/coins";
import { refreshCoins, useCoins } from "~/lib/coins";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/mocks/glyphs";
import { buyWritingCheck } from "./api";

// Оценка ИИ закрыта тарифом Free — как у сайта: Pro или одна проверка за UniCoins (writing_ai, тратится на сервере).

export const writingPrice = () => shopItem("writing_ai")?.price ?? 50;

/** Есть ли оценка ИИ: Pro или купленная проверка за монеты. */
export function useWritingAi(plan: "pro" | "free" | undefined): { ok: boolean; credits: number } {
  const coins = useCoins();
  const credits = coins?.unlocks.credits.writing_ai ?? 0;
  return { ok: plan === "pro" || credits > 0, credits };
}

/** Карточка: тренировка без ИИ → открыть оценку за UniCoins или Pro. onUnlocked — сразу после покупки. */
export function AiOffer({ title, text, action, onUnlocked }: { title: string; text: string; action: string; onUnlocked: () => void }) {
  const { t } = useTheme();
  const coins = useCoins();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { void refreshCoins(); }, []);
  const price = writingPrice();
  const short = coins ? price - coins.balance : 0;

  async function unlock() {
    setBusy(true);
    setErr(null);
    const r = await buyWritingCheck();
    setBusy(false);
    if (r.ok) onUnlocked();
    else setErr(r.message ?? "Не получилось.");
  }

  return (
    <Animated.View entering={FadeInDown.duration(380)} style={[styles.card, { backgroundColor: t.warnBg, borderColor: t.line }]}>
      <View style={styles.row}>
        <Glyph name="lock" size={18} color={t.warn} width={2.2} />
        <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
      </View>
      <Txt v="small" color="muted">{text}</Txt>
      <View style={styles.btns}>
        <Press onPress={unlock} disabled={busy || !coins || short > 0} haptic="medium" accessibilityRole="button" style={[styles.btn, { backgroundColor: t.surface, borderColor: t.line2, opacity: !coins || short > 0 ? 0.55 : 1 }]}>
          {busy ? <ActivityIndicator color={t.gold} /> : <Icon name="coin" size={17} color={t.gold} />}
          <Txt v="small">{busy ? "Открываем…" : `${action} за ${price}`}</Txt>
        </Press>
        <Press onPress={() => router.push("/pro")} haptic="select" accessibilityRole="button" style={[styles.btn, { backgroundColor: t.blue, borderColor: t.blue }]}>
          <Icon name="star" size={16} color="#ffffff" />
          <Txt v="small" color="white">Pro — без лимита</Txt>
        </Press>
      </View>
      {short > 0 ? (
        <Press onPress={() => router.push("/coins")} haptic="select" style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
          <Txt v="small" color="accent">{`Не хватает ${short} UniCoins — как заработать`}</Txt>
        </Press>
      ) : null}
      {err ? <Txt v="small" style={{ color: t.bad }}>{err}</Txt> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  btns: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 42, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1 },
});
