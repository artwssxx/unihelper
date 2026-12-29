import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { shopItem } from "@/lib/coins";
import { buyItem } from "~/features/coins/api";
import { refreshCoins, useCoins } from "~/lib/coins";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";

// Урок Pro для Free — как ProGate у сайта: размытый пример (здесь — приглушённый конспект под шторкой),
// замок и два пути: оформить Pro или взять Pro на день за UniCoins (списывает только сервер).

const DAY = shopItem("pro_day");

export function ProLock({ summary }: { summary: string[] }) {
  const { t } = useTheme();
  const coins = useCoins();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!coins) void refreshCoins(); }, [coins]);
  const price = DAY?.price ?? 150;
  const enough = coins ? coins.balance >= price : true;

  async function buy() {
    setBusy(true);
    setMsg(null);
    const r = await buyItem("pro_day");
    setBusy(false);
    if (!r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setMsg(r.message ?? "Не получилось.");
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setAsk(false);
    await Promise.all([refresh(), refreshCoins()]);
  }

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 12, overflow: "hidden" }}>
        <Txt v="h3">Конспект</Txt>
        <View style={{ maxHeight: 190, overflow: "hidden", opacity: 0.5, gap: 12 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {summary.map((s, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10 }}>
              <Txt v="title" style={{ color: t.accent }}>{`${i + 1}.`}</Txt>
              <Txt style={{ flex: 1, fontSize: 16, lineHeight: 25 }}>{s}</Txt>
            </View>
          ))}
        </View>
        <LinearGradient colors={["transparent", t.surface]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.veil} pointerEvents="none" />
        <View style={[styles.lockBadge, { backgroundColor: t.surface, borderColor: t.line2 }]}>
          <Glyph name="lock" size={16} color={t.acc} />
          <Txt v="small">Pro</Txt>
        </View>
      </Card>

      <Animated.View entering={FadeInDown.duration(480)}>
        <Card enamel="navy" style={{ gap: 12 }}>
          <View style={styles.keyRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="eyebrow" style={{ color: "#a9bcff" }}>Полный курс</Txt>
              <Txt v="h3" color="white">Урок из полного курса — в Pro</Txt>
            </View>
            <Image source={require("../../../assets/renders/key.webp")} style={{ width: 64, height: 64 }} contentFit="contain" />
          </View>
          <Txt style={{ color: "rgba(255,255,255,0.82)" }}>Вводные уроки каждого курса бесплатны. Этот откроется в Pro — или возьми Pro на день за UniCoins.</Txt>
          <Button title="Оформить Pro" onPress={() => router.push("/pro" as Href)} />
          {!ask ? (
            <Press onPress={() => setAsk(true)} haptic="select" style={styles.coinBtn}>
              <Image source={require("../../../assets/renders/coin.webp")} style={{ width: 26, height: 28 }} contentFit="contain" />
              <Txt v="title" color="white">{`Pro на день за ${price} UniCoins`}</Txt>
            </Press>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={styles.confirm}>
              <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }}>
                {coins ? `У тебя ${coins.balance} UniCoins.` : ""} {enough ? `Списать ${price} и открыть все функции Pro на 24 часа?` : `Не хватает ${price - (coins?.balance ?? 0)} UniCoins — их дают задания и уроки.`}
              </Txt>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Press onPress={() => setAsk(false)} haptic="select" style={[styles.cBtn, { borderColor: "rgba(255,255,255,0.3)" }]}><Txt v="small" color="white">Отмена</Txt></Press>
                {enough ? (
                  <Press onPress={() => void buy()} disabled={busy} haptic="medium" style={[styles.cBtn, { backgroundColor: t.gold, borderColor: t.gold }]}>
                    <Txt v="small" style={{ color: "#14214d" }}>{busy ? "Открываем…" : "Открыть Pro"}</Txt>
                  </Press>
                ) : (
                  <Press onPress={() => router.push("/coins" as Href)} haptic="select" style={[styles.cBtn, { backgroundColor: t.gold, borderColor: t.gold }]}>
                    <Txt v="small" style={{ color: "#14214d" }}>Как заработать</Txt>
                  </Press>
                )}
              </View>
              {msg ? <Txt v="tiny" style={{ color: "#ffb4a8" }}>{msg}</Txt> : null}
            </Animated.View>
          )}
        </Card>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  veil: { position: "absolute", left: 0, right: 0, bottom: 0, height: 120 },
  lockBadge: { position: "absolute", right: 14, top: 14, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  keyRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  coinBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(255,255,255,0.07)" },
  confirm: { borderRadius: 16, padding: 12, gap: 10, backgroundColor: "rgba(255,255,255,0.08)" },
  cBtn: { flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
