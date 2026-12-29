import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { REPEAT, type CoinState } from "@/lib/coins";
import { SITE } from "~/lib/config";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { groupHistory, historyGlyph, historyLabel, shortDate } from "./format";
import { Glyph } from "./glyphs";
import { SectionHead, alpha, fmtInt } from "./kit";
import { tr } from "~/i18n";

const SHARE_TEXT = "Подбор вузов за рубежом с честной оценкой, моки SAT и IELTS и план поступления — UniHelper";

/** Приглашение друга: ссылка с кодом, копирование и «Поделиться» (системное меню — Telegram, WhatsApp и др.). */
export function Referral({ s, toast }: { s: CoinState; toast: (text: string, ok?: boolean) => void }) {
  const { t } = useTheme();
  const link = `${SITE}/r/${s.refCode}`;
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(link);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast("Ссылка скопирована.");
    } catch {
      toast("Не получилось скопировать.", false);
    }
  };
  const share = () => Share.share({ message: `${tr(SHARE_TEXT)}\n${link}` }).catch(() => {});
  return (
    <Card enamel="orange" style={{ gap: 14 }}>
      <View style={styles.row}>
        <View style={styles.gift}><Glyph name="gift" size={24} color={t.cardOrange[1]} width={2.2} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="h3" color="white">Пригласи друга</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }}>{`приглашено: ${s.invited}`}</Txt>
        </View>
      </View>
      <View style={styles.row}>
        <Bubble big={`+${REPEAT.inviter}`} small="тебе" />
        <Bubble big={`+${REPEAT.invitee}`} small="другу" />
      </View>
      <Txt v="small" style={{ color: "rgba(255,255,255,0.9)" }}>
        {`Друг заходит по твоей ссылке, входит и проходит оценку профиля — тебе +${REPEAT.inviter}, ему +${REPEAT.invitee}. До ${REPEAT.invitesPerMonth} друзей в месяц.`}
      </Txt>
      <Press onPress={copy} scale={0.98} haptic={false} style={styles.link} accessibilityRole="button" accessibilityLabel="Скопировать ссылку-приглашение">
        <Txt v="small" numberOfLines={1} style={{ flex: 1, color: "#fff" }}>{link.replace(/^https?:\/\//, "")}</Txt>
        <Glyph name="copy" size={18} color="#fff" />
      </Press>
      <View style={styles.row}>
        <Press onPress={copy} haptic={false} style={[styles.btn, { backgroundColor: "rgba(255,255,255,0.16)" }]} accessibilityRole="button">
          <Glyph name="copy" size={18} color="#fff" />
          <Txt v="title" color="white">Скопировать</Txt>
        </Press>
        <Press onPress={share} haptic="medium" style={[styles.btn, { backgroundColor: "#ffffff" }]} accessibilityRole="button">
          <Glyph name="share" size={18} color={t.cardOrange[1]} />
          <Txt v="title" style={{ color: t.cardOrange[1] }}>Поделиться</Txt>
        </Press>
      </View>
    </Card>
  );
}

function Bubble({ big, small }: { big: string; small: string }) {
  return (
    <View style={styles.bubble}>
      <Txt v="h2" color="white">{big}</Txt>
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.8)" }}>{small}</Txt>
    </View>
  );
}

const FIRST = 8;

/** Последние начисления и траты: одинаковые за день — одной строкой, как на сайте. */
export function History({ s }: { s: CoinState }) {
  const { t } = useTheme();
  const [all, setAll] = useState(false);
  const rows = groupHistory(s.history);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <View style={{ gap: 12 }}>
      <SectionHead eyebrow="Движение монет" title="История" />
      <Card style={{ paddingVertical: 4 }}>
        {shown.map((h, i) => {
          const plus = h.delta > 0;
          return (
            <Animated.View key={`${h.at}${i}`} entering={i >= FIRST ? FadeIn.duration(300) : undefined} layout={LinearTransition} style={[styles.hRow, i < shown.length - 1 && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
              <View style={[styles.hIcon, { backgroundColor: plus ? t.goodBg : t.badBg }]}>
                <Glyph name={historyGlyph(h.reason)} size={17} color={plus ? t.good : t.bad} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Txt v="small" numberOfLines={2}>{historyLabel(h.reason, h.count)}</Txt>
                <Txt v="tiny" color="faint">{shortDate(h.at)}</Txt>
              </View>
              <Txt v="title" style={{ color: plus ? t.good : t.bad, fontVariant: ["tabular-nums"] }}>{plus ? `+${fmtInt(h.delta)}` : `−${fmtInt(-h.delta)}`}</Txt>
            </Animated.View>
          );
        })}
      </Card>
      {rows.length > FIRST && (
        <Press onPress={() => setAll((v) => !v)} haptic="select" style={[styles.more, { borderColor: t.line2, backgroundColor: t.fill }]} accessibilityRole="button">
          <Txt v="small">{all ? "Свернуть" : `Показать всё: ${rows.length}`}</Txt>
          <View style={{ transform: [{ rotate: all ? "180deg" : "0deg" }] }}><Glyph name="chevronDown" size={16} color={t.muted} /></View>
        </Press>
      )}
      {s.history.length >= 30 && <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Показаны последние 30 операций.</Txt>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  gift: { width: 50, height: 50, borderRadius: 16, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  bubble: { flex: 1, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.14)", paddingVertical: 10, paddingHorizontal: 14 },
  link: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.45)", paddingHorizontal: 14, minHeight: 48, backgroundColor: alpha("#000000", 0.12) },
  btn: { flex: 1, minHeight: 48, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  hRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  hIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  more: { minHeight: 46, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
