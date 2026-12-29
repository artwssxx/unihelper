import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import type { PaymentCfg } from "@/lib/eventForms";
import { trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import type { PickSource } from "./api";
import { FileField, type ShownFile } from "./FileField";
import { AIcon } from "./icons";
import { ErrorLine, OrgText } from "./kit";

// Оплата участия: перевод на карту организатора и чек — он уйдёт организатору вместе с заявкой (как на сайте).

export const money = (n: number, cur: string) => `${Math.round(n).toLocaleString("ru-RU")} ${cur}`;

export function PaymentStep({ pay, organizer, receipt, uploading, onPick, onRemove, error }: {
  pay: PaymentCfg; organizer: string; receipt: ShownFile | null; uploading: boolean; onPick: (s: PickSource) => void; onRemove?: () => void; error?: string;
}) {
  const { t } = useTheme();
  const [copied, setCopied] = useState<"card" | "sum" | null>(null);
  const copy = async (text: string, what: "card" | "sum") => {
    try {
      await Clipboard.setStringAsync(text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1800);
    } catch {}
  };
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow">Оплата участия</Txt>
        {pay.amount != null ? <Txt v="num" style={{ fontSize: 36, lineHeight: 40 }}>{money(pay.amount, pay.currency)}</Txt> : <Txt v="h3">Сумму уточни у организатора</Txt>}
        <Txt color="muted">Переведи оплату на карту и прикрепи чек — он уйдёт организатору вместе с заявкой.</Txt>
      </View>

      <Step n={1} title="Переведи на карту">
        <Press onPress={() => copy(pay.card.replace(/\s/g, ""), "card")} scale={0.98} haptic="light" accessibilityRole="button" accessibilityLabel={trf("Номер карты #. Нажми, чтобы скопировать", pay.card)}>
          <LinearGradient colors={t.cardBlue} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bank}>
            <LinearGradient colors={["rgba(255,255,255,0.22)", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.8 }} style={StyleSheet.absoluteFill} />
            <View style={[styles.glow, { backgroundColor: t.gold }]} />
            <View style={styles.bankTop}>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.85)", letterSpacing: 1.4 }}>КАРТА ОРГАНИЗАТОРА</Txt>
              <AIcon name="card" size={20} color="rgba(255,255,255,0.85)" />
            </View>
            <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chip}>
              <View style={[styles.chipLine, { top: 10 }]} />
              <View style={[styles.chipLine, { top: 20 }]} />
            </LinearGradient>
            <Txt style={styles.number} numberOfLines={1} adjustsFontSizeToFit selectable>{pay.card}</Txt>
            <View style={styles.bankTop}>
              <Txt v="tiny" noTranslate style={{ color: "rgba(255,255,255,0.85)", flex: 1 }} numberOfLines={1}>{pay.holder || organizer}</Txt>
              {copied === "card" ? (
                <Animated.View entering={FadeIn.duration(150)} style={styles.copied}><AIcon name="check" size={14} color="#fff" width={2.6} /><Txt v="tiny" color="white">Скопировано</Txt></Animated.View>
              ) : (
                <View style={styles.copied}><AIcon name="copy" size={14} color="#fff" /><Txt v="tiny" color="white">Скопировать</Txt></View>
              )}
            </View>
          </LinearGradient>
        </Press>
        {pay.amount != null && (
          <Press onPress={() => copy(String(Math.round(pay.amount ?? 0)), "sum")} haptic={false} scale={0.98} style={[styles.amount, { backgroundColor: t.fill, borderColor: t.line }]} accessibilityRole="button" accessibilityLabel={trf("Сумма #. Скопировать", money(pay.amount, pay.currency))}>
            <Txt v="small" color="muted" style={{ flex: 1 }}>Сумма перевода</Txt>
            <Txt v="title">{money(pay.amount, pay.currency)}</Txt>
            <AIcon name={copied === "sum" ? "check" : "copy"} size={16} color={copied === "sum" ? t.good : t.accent} />
          </Press>
        )}
        {pay.holder ? <Txt v="small" color="muted">Получатель: <OrgText v="small">{pay.holder}</OrgText></Txt> : null}
        {pay.note ? (
          <View style={[styles.note, { backgroundColor: t.fill, borderColor: t.line }]}>
            <Txt v="tiny" color="faint">От организатора</Txt>
            <OrgText v="small">{pay.note}</OrgText>
          </View>
        ) : null}
      </Step>

      <Step n={2} title={pay.receiptRequired ? "Прикрепи чек (обязательно)" : "Прикрепи чек"}>
        <Txt v="small" color="muted">Скриншот успешного перевода из приложения банка или PDF-квитанция.</Txt>
        <FileField file={receipt} uploading={uploading} onPick={onPick} onRemove={onRemove} invalid={Boolean(error)} />
        <ErrorLine text={error} />
      </Step>
    </View>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(n * 70).duration(360)} style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.num}>
          <Txt v="small" style={{ color: t.navy[1], fontFamily: FONT.heavy }}>{n}</Txt>
        </LinearGradient>
        <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bank: { borderRadius: 22, padding: 18, gap: 14, overflow: "hidden", minHeight: 176, justifyContent: "space-between" },
  glow: { position: "absolute", right: -80, top: -100, width: 220, height: 220, borderRadius: 110, opacity: 0.22 },
  bankTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  chip: { width: 44, height: 32, borderRadius: 7, overflow: "hidden" },
  chipLine: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: "rgba(19,29,74,0.35)" },
  number: { fontFamily: FONT.heavy, fontSize: 22, lineHeight: 28, letterSpacing: 1.5, color: "#ffffff", fontVariant: ["tabular-nums"] },
  copied: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.16)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  amount: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, minHeight: 50 },
  note: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 4 },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
