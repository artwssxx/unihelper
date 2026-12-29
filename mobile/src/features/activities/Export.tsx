import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { commonAppText, GRADE_RU, LETTERS, type ActivityItem } from "@/lib/activities";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { LetterTag, MiniBtn } from "./kit";

/** Текст в формате Common App (lib/activities.ts): скопировать или отправить себе. */
export function ExportCard({ items }: { items: ActivityItem[] }) {
  const { t } = useTheme();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const text = commonAppText(items);
  const lines = text.split("\n");
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {}
  };
  const share = () => { Share.share({ message: text, title: tr("Активности и награды для Common App") }).catch(() => {}); };
  return (
    <Card style={{ gap: 14 }}>
      <View style={styles.head}>
        <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Glyph name="layers" size={20} color={t.accent} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="eyebrow">Common App</Txt>
          <Txt v="h3">Готовый текст для анкеты</Txt>
        </View>
      </View>
      <Press onPress={() => setOpen((v) => !v)} haptic="select" scale={0.99} accessibilityRole="button" accessibilityLabel={open ? "Свернуть текст" : "Показать текст целиком"} style={[styles.preview, { backgroundColor: t.fill, borderColor: t.line }]}>
        <Txt v="small" noTranslate selectable={open} numberOfLines={open ? undefined : 6} style={{ lineHeight: 20, color: t.ink }}>{text}</Txt>
        {lines.length > 6 && <Txt v="tiny" color="accent">{open ? "Свернуть" : "Показать целиком"}</Txt>}
      </Press>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          {copied ? (
            <Animated.View entering={FadeIn.duration(160)} style={[styles.done, { backgroundColor: t.goodBg }]}>
              <Glyph name="check" size={16} color={t.good} width={2.6} />
              <Txt v="small" style={{ color: t.good }}>Скопировано</Txt>
            </Animated.View>
          ) : (
            <MiniBtn title="Скопировать" glyph="copy" onPress={copy} filled />
          )}
        </View>
        <View style={{ flex: 1 }}><MiniBtn title="Поделиться" glyph="share" onPress={share} /></View>
      </View>
      <Txt v="tiny" color="faint">В Common App описание активности — до 150 символов, название — до 50. Порядок в тексте — как в твоём списке.</Txt>
    </Card>
  );
}

/** Шкала оценки — как подпись под списком на сайте. */
export function ScaleCard() {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Card style={{ gap: 12, padding: 16 }}>
      <Press onPress={() => setOpen((v) => !v)} haptic="select" scale={0.99} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.head}>
        <View style={[styles.ico, { backgroundColor: t.fill }]}><Glyph name="bulb" size={19} color={t.ink} /></View>
        <Txt v="title" style={{ flex: 1 }}>Как ставится оценка A–E</Txt>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}><Glyph name="chevron" size={18} color={t.faint} /></View>
      </Press>
      {open && (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 9 }}>
          {LETTERS.map((l) => (
            <View key={l} style={styles.scaleRow}>
              <LetterTag label="" letter={l} />
              <Txt v="small" color="muted" style={{ flex: 1 }}>{GRADE_RU[l]}</Txt>
            </View>
          ))}
          <Txt v="tiny" color="faint">ИИ оценивает название и описание отдельно, как читатель Common App, и даёт по одному конкретному совету. Итог считает код: описание весит больше названия, буква E где-то — итог не выше D. ИИ не переписывает текст за тебя.</Txt>
        </Animated.View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  ico: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  preview: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  row: { flexDirection: "row", gap: 10 },
  done: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, borderRadius: 14 },
  scaleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
});
