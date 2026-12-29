import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { ActivityItem } from "@/lib/activities";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { IconBtn, LetterBadge, LetterTag, MiniBtn, Pulse } from "./kit";
import { categoryName, isStale, levelName, metaLine } from "./model";

/** Тексты оценки: «Название B — совет», «Описание C — совет», пометки об устаревшей оценке и оценке по правилам. */
export function GradeTips({ item }: { item: ActivityItem }) {
  const { t } = useTheme();
  const g = item.grade;
  if (!g) return null;
  const stale = isStale(item);
  return (
    <Animated.View entering={FadeIn.duration(260)} style={[styles.tips, { backgroundColor: t.fill }]}>
      {stale && <Txt v="tiny" style={{ color: t.warn }}>Текст изменился после оценки — оцени заново.</Txt>}
      {g.source === "rules" && <Txt v="tiny" color="faint">Оценка по правилам: ИИ сейчас недоступен или лимит на сегодня исчерпан.</Txt>}
      <View style={styles.tipRow}>
        <LetterTag label="Название" letter={g.title} />
        {!!g.titleTip && <Txt v="small" noTranslate style={styles.tipText}>{g.titleTip}</Txt>}
      </View>
      <View style={styles.tipRow}>
        <LetterTag label="Описание" letter={g.description} />
        {!!g.descriptionTip && <Txt v="small" noTranslate style={styles.tipText}>{g.descriptionTip}</Txt>}
      </View>
    </Animated.View>
  );
}

type Props = {
  item: ActivityItem; n: number; count: number; busy: boolean; locked: boolean;
  onOpen: () => void; onGrade: () => void; onUp: () => void; onDown: () => void; onDelete: () => void;
};

/** Карточка в списке: место, название, где и когда, описание, оценка A–E с советами и действия. */
export function ItemCard({ item: i, n, count, busy, locked, onOpen, onGrade, onUp, onDown, onDelete }: Props) {
  const { t } = useTheme();
  const stale = isStale(i);
  const sub = [i.organization, categoryName(i), levelName(i.level)].filter(Boolean);
  return (
    <Press onPress={onOpen} scale={0.985} haptic={false} accessibilityRole="button" accessibilityHint={tr("Открыть и изменить")} style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
      <View style={styles.head}>
        {n === 0 ? (
          <LinearGradient colors={t.cta} style={styles.rank}><Txt v="small" color="onCta" style={{ fontFamily: FONT.heavy }}>{String(n + 1)}</Txt></LinearGradient>
        ) : (
          <View style={[styles.rank, { backgroundColor: t.fill }]}><Txt v="small" style={{ fontFamily: FONT.heavy }}>{String(n + 1)}</Txt></View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title" noTranslate style={{ fontSize: 16.5, lineHeight: 22 }}>{i.title}</Txt>
          {sub.length > 0 && (
            <Txt v="small" color="muted" numberOfLines={2}>
              {sub.flatMap((part, k) => {
                const node = k === 0 && i.organization ? <Txt key="org" v="small" color="muted" noTranslate>{part}</Txt> : part;
                return k ? [" · ", node] : [node];
              })}
            </Txt>
          )}
          <Txt v="tiny" color="faint">{metaLine(i)}</Txt>
        </View>
        <Pulse on={busy}><LetterBadge letter={i.grade?.overall ?? null} stale={stale} /></Pulse>
      </View>

      {!!i.description && <Txt v="body" noTranslate numberOfLines={4} style={{ fontSize: 14.5, lineHeight: 21, color: t.ink }}>{i.description}</Txt>}

      <GradeTips item={i} />

      <View style={styles.actions}>
        <MiniBtn title={busy ? "Оцениваем…" : i.grade ? (stale ? "Оценить заново" : "Ещё раз") : "Оценить"} glyph="spark" loading={busy} filled={!i.grade || stale} disabled={locked && !busy} onPress={onGrade} />
        <View style={{ flex: 1 }} />
        <IconBtn glyph="up" label="Выше" disabled={n === 0} onPress={onUp} />
        <IconBtn glyph="down" label="Ниже" disabled={n === count - 1} onPress={onDown} />
        <IconBtn glyph="trash" label="Удалить" tone={t.bad} onPress={onDelete} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  rank: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginTop: 1 },
  tips: { borderRadius: 16, padding: 12, gap: 9 },
  tipRow: { gap: 5 },
  tipText: { lineHeight: 19 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
});
