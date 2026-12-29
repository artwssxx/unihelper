import { LinearGradient } from "expo-linear-gradient";
import { Alert, StyleSheet, View } from "react-native";
import { BAND_RU, ESSAY_TEMPLATES, PRACTICE_MIN_WORDS, practiceStreak, textHash, themeFor, wordCount, type EssayDoc, type PracticeEntry } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { Meter, Tag, UText, fmtDate, plural, tone100, toneColors } from "./ui";
import { tr } from "~/i18n";

/** Карточка эссе в списке: тема, итог проверки, слова к лимиту, версии и последняя правка. */
export function EssayCard({ doc, onOpen, onDelete }: { doc: EssayDoc; onOpen: () => void; onDelete: () => void }) {
  const { t } = useTheme();
  const words = wordCount(doc.text);
  const over = doc.wordLimit != null && words > doc.wordLimit;
  const c = doc.check ? toneColors(t, tone100(doc.check.score)) : null;
  const stale = Boolean(doc.check && doc.check.textHash !== textHash(doc.text));
  const unis = Object.keys(doc.uni ?? {}).length;
  const ask = () =>
    Alert.alert(tr("Удалить эссе?"), tr("Эссе удалится вместе с версиями и разборами — на всех устройствах."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: onDelete },
    ]);
  return (
    <Press onPress={onOpen} onLongPress={ask} scale={0.98} accessibilityRole="button" accessibilityHint="Открыть эссе; долгое нажатие — удалить"
      style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, !t.dark && styles.dayShadow]}>
      <View style={styles.top}>
        <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Glyph name="pen" size={18} color={t.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <UText v="title" lines={2}>{doc.title}</UText>
          {doc.prompt ? <UText v="small" color={t.muted} lines={2}>{doc.prompt}</UText> : <Txt v="small" color="faint">Своя тема</Txt>}
        </View>
        <Press onPress={ask} haptic="select" hitSlop={8} accessibilityRole="button" accessibilityLabel="Удалить эссе" style={[styles.del, { borderColor: t.line }]}>
          <Glyph name="trash" size={16} color={t.faint} />
        </Press>
      </View>

      <View style={styles.tags}>
        {doc.check && c ? <Tag text={`${doc.check.score} из 100 · ${BAND_RU[doc.check.band]}`} fg={c.fg} bg={c.bg} /> : <Tag text="не проверено" fg={t.faint} bg={t.fill} />}
        {stale && <Tag text="текст изменился" fg={t.warn} bg={t.warnBg} glyph="history" />}
        {doc.versions.length > 0 && <Tag text={`${doc.versions.length} ${plural(doc.versions.length, ["версия", "версии", "версий"])}`} fg={t.muted} bg={t.fill} glyph="layers" />}
        {unis > 0 && <Tag text={`под ${unis} ${plural(unis, ["программу", "программы", "программ"])}`} fg={t.muted} bg={t.fill} glyph="grad" />}
      </View>

      {doc.wordLimit ? (
        <View style={{ gap: 6 }}>
          <Meter share={words / doc.wordLimit} color={over ? t.bad : t.blue} />
          <Txt v="tiny" style={{ color: over ? t.bad : t.faint }}>{`${words} из ${doc.wordLimit} слов · ${fmtDate(doc.updatedAt)}`}</Txt>
        </View>
      ) : (
        <Txt v="tiny" color="faint">{`${words} ${plural(words, ["слово", "слова", "слов"])} · ${fmtDate(doc.updatedAt)}`}</Txt>
      )}
    </Press>
  );
}

/** Готовые темы: лимит слов подставляется из требований, если он есть. */
export function TemplateList({ onPick }: { onPick: (id: string) => void }) {
  const { t } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {ESSAY_TEMPLATES.map((tpl) => (
        <Press key={tpl.id} onPress={() => onPick(tpl.id)} haptic="medium" scale={0.98} accessibilityRole="button"
          style={[styles.tpl, { backgroundColor: t.surface, borderColor: t.line }]}>
          <View style={[styles.tplIco, { backgroundColor: tpl.id === "own" ? t.fill : t.infoBg }]}>
            <Glyph name={tpl.id === "own" ? "plus" : "doc"} size={18} color={tpl.id === "own" ? t.muted : t.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="title" style={{ fontSize: 15 }}>{tpl.title}</Txt>
            <Txt v="tiny" color="faint" numberOfLines={2}>{tpl.prompt || "Вставишь свою тему"}</Txt>
            {tpl.wordLimit ? <Txt v="tiny" color="accent">{`до ${tpl.wordLimit} слов`}</Txt> : null}
          </View>
          <Glyph name="chevron" size={18} color={t.faint} />
        </Press>
      ))}
    </View>
  );
}

/** Практика дня на главном экране раздела: тема, серия, что уже написано сегодня. */
export function PracticeTeaser({ entries, today, onOpen }: { entries: PracticeEntry[]; today: string; onOpen: () => void }) {
  const { t } = useTheme();
  const theme = themeFor(today);
  const mine = entries.find((e) => e.day === today);
  const words = wordCount(mine?.text ?? "");
  const streak = practiceStreak(entries.filter((e) => wordCount(e.text) >= PRACTICE_MIN_WORDS).map((e) => e.day), today);
  return (
    <Press onPress={onOpen} haptic="medium" scale={0.98} accessibilityRole="button" style={styles.teaserWrap}>
      <LinearGradient colors={t.navy} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.teaser}>
        <LinearGradient colors={["rgba(238,127,79,0.30)", "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.35, y: 0.7 }} style={StyleSheet.absoluteFill} />
        <View style={styles.rim} />
        <View style={styles.flameBg} pointerEvents="none"><Glyph name="flame" size={120} color="rgba(255,255,255,0.07)" width={1.4} /></View>
        <View style={styles.teaserTop}>
          <Txt v="eyebrow" style={{ color: "rgba(255,255,255,0.72)" }}>Практика дня</Txt>
          <View style={[styles.streak, { backgroundColor: "rgba(246,196,95,0.18)" }]}>
            <Glyph name="flame" size={13} color={t.gold} width={2.3} />
            <Txt v="tiny" style={{ color: t.gold }}>{`${streak} ${plural(streak, ["день", "дня", "дней"])} подряд`}</Txt>
          </View>
        </View>
        <Txt v="h3" color="white" style={{ marginTop: 10 }}>{theme.ru}</Txt>
        <View style={styles.teaserBottom}>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.74)", flex: 1 }}>
            {mine?.eval ? `Сегодня: ${words} слов · оценено` : words ? `Сегодня: ${words} слов` : "10 минут свободного письма — из таких набросков вырастают темы эссе."}
          </Txt>
          <View style={[styles.go, { backgroundColor: "rgba(255,255,255,0.14)" }]}>
            <Glyph name="chevron" size={18} color="#fff" width={2.4} />
          </View>
        </View>
      </LinearGradient>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 15, gap: 12 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  top: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  ico: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  del: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tpl: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, padding: 13, minHeight: 64 },
  tplIco: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  teaserWrap: { borderRadius: 26, shadowColor: "#0a1238", shadowOpacity: 0.42, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 9 },
  teaser: { borderRadius: 26, padding: 18, overflow: "hidden" },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.18)" },
  flameBg: { position: "absolute", right: -18, bottom: -22 },
  teaserTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  streak: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  teaserBottom: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  go: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
