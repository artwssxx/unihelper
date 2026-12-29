import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { shopItem } from "@/lib/coins";
import { LIMITS } from "@/lib/plans";
import { refreshCoins, useCoins } from "~/lib/coins";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { buyEssayCheck } from "./api";
import { Glyph } from "./glyphs";
import { go } from "./ui";

// Лимит ИИ-разборов (как на сайте): сверх лимита — разбор по правилам, разовое открытие за UniCoins или Pro.

/** Лимит исчерпан: показан разбор по правилам; можно открыть одну ИИ-проверку за монеты и сразу повторить. */
export function LimitCard({ pro, onUnlocked }: { pro: boolean; onUnlocked: () => void }) {
  const { t } = useTheme();
  const coins = useCoins();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { void refreshCoins(); }, []);
  const price = shopItem("essay_check")?.price ?? 25;
  const short = coins ? price - coins.balance : 0;

  async function unlock() {
    setBusy(true);
    setErr(null);
    const r = await buyEssayCheck();
    setBusy(false);
    void refreshCoins();
    if (r.ok) onUnlocked();
    else setErr(r.message ?? "Не получилось.");
  }

  return (
    <Animated.View entering={FadeInDown.duration(360)} style={[styles.card, { backgroundColor: t.warnBg, borderColor: t.line }]}>
      <View style={styles.row}>
        <Glyph name="lock" size={18} color={t.warn} width={2.2} />
        <Txt v="title" style={{ flex: 1 }}>Лимит ИИ-разборов на сегодня исчерпан</Txt>
      </View>
      <Txt v="small" color="muted">Ниже — проверка по правилам, оценки примерные. Открой одну ИИ-проверку за UniCoins — она сразу запустится.</Txt>
      <View style={styles.btns}>
        <Press onPress={unlock} disabled={busy || !coins || short > 0} haptic="medium" style={[styles.btn, { backgroundColor: t.surface, borderColor: t.line2, opacity: !coins || short > 0 ? 0.55 : 1 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={t.gold} /> : <Glyph name="coin" size={17} color={t.gold} width={2.2} />}
          <Txt v="small">{busy ? "Открываем…" : `Открыть за ${price}`}</Txt>
        </Press>
        {!pro && (
          <Press onPress={() => go("/pro")} haptic="select" style={[styles.btn, { backgroundColor: t.blue, borderColor: t.blue }]} accessibilityRole="button">
            <Glyph name="star" size={16} color="#fff" width={2.2} />
            <Txt v="small" color="white">{`Pro — ${LIMITS.pro.essayAiPerMonth} в день`}</Txt>
          </Press>
        )}
      </View>
      {short > 0 && (
        <Press onPress={() => go("/coins")} haptic="select" style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
          <Txt v="small" color="accent">{`Не хватает ${short} UniCoins — как заработать`}</Txt>
        </Press>
      )}
      {err && <Txt v="small" style={{ color: t.bad }}>{err}</Txt>}
    </Animated.View>
  );
}

/** Подпись под кнопками проверки: что делает ИИ и сколько разборов в тарифе. */
export function PlanLine({ pro }: { pro: boolean }) {
  return (
    <Txt v="tiny" color="faint">
      {pro
        ? `ИИ не пишет эссе за тебя — показывает, что работает и что усилить, с цитатами из твоего текста. В Pro — до ${LIMITS.pro.essayAiPerMonth} ИИ-разборов в день.`
        : `ИИ не пишет эссе за тебя — показывает, что работает и что усилить, с цитатами из твоего текста. Free — ${LIMITS.free.essayAiPerMonth} ИИ-разбора в день, Pro — ${LIMITS.pro.essayAiPerMonth}.`}
    </Txt>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  btns: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 42, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1 },
});
