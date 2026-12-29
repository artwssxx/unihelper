import { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { MAX_VERSIONS, flat, wordCount, wordDiff, type EssayDoc } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { ActionBtn, Label, Panel, Tag, fmtDate, tone100, toneColors } from "./ui";
import { tr } from "~/i18n";

/** История версий: пословное сравнение любой версии с текущим текстом и откат. */
export function VersionsView({ doc, text, onSave, onRestore }: { doc: EssayDoc; text: string; onSave: () => void; onRestore: (text: string) => void }) {
  const { t } = useTheme();
  const list = [...doc.versions].reverse();
  const [sel, setSel] = useState<number | null>(list[0]?.v ?? null);
  const v = doc.versions.find((x) => x.v === sel) ?? null;
  const diff = useMemo(() => (v ? wordDiff(v.text, text) : null), [v, text]);
  const changed = Boolean(diff?.some((p) => p.op !== "same"));
  const last = doc.versions[doc.versions.length - 1];
  const savedNow = Boolean(last && flat(last.text) === flat(text));
  const added = diff?.filter((p) => p.op === "add").reduce((n, p) => n + wordCount(p.text), 0) ?? 0;
  const removed = diff?.filter((p) => p.op === "del").reduce((n, p) => n + wordCount(p.text), 0) ?? 0;

  const restore = () =>
    v && Alert.alert(tr(`Вернуть версию ${v.v}?`), tr("Текущий текст сохранится отдельной версией — к нему можно будет вернуться."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Вернуть"), onPress: () => onRestore(v.text) },
    ]);

  return (
    <View style={{ gap: 14 }}>
      <Panel>
        <View style={{ gap: 4 }}>
          <Txt v="title">Версии текста</Txt>
          <Txt v="small" color="muted">{`Версия сохраняется при каждой проверке и по кнопке. Хранятся последние ${MAX_VERSIONS}.`}</Txt>
        </View>
        <ActionBtn title={savedNow ? "Текущий текст уже сохранён" : "Сохранить версию"} kind="ghost" glyph="save" disabled={savedNow || !text.trim()} onPress={onSave} />
      </Panel>

      {!list.length ? (
        <Panel>
          <Txt v="small" color="muted">Версий пока нет — первая сохранится при проверке или по кнопке «Сохранить версию».</Txt>
        </Panel>
      ) : (
        <Panel style={{ paddingHorizontal: 8, paddingVertical: 8, gap: 2 }}>
          {list.map((x) => {
            const on = sel === x.v;
            const c = x.score != null ? toneColors(t, tone100(x.score)) : null;
            return (
              <Press key={x.v} onPress={() => setSel(x.v)} haptic="select" scale={0.985} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[styles.row, on && { backgroundColor: t.infoBg }]}>
                <View style={[styles.num, { backgroundColor: on ? t.blue : t.fill }]}>
                  <Txt v="tiny" style={{ color: on ? "#fff" : t.muted }}>{String(x.v)}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt v="small">{`Версия ${x.v}`}</Txt>
                  <Txt v="tiny" color="faint">{`${fmtDate(x.at)} · ${wordCount(x.text)} слов`}</Txt>
                </View>
                {x.score != null && c && <Tag text={`${x.score} из 100`} fg={c.fg} bg={c.bg} />}
              </Press>
            );
          })}
        </Panel>
      )}

      {v && (
        <Animated.View key={v.v} entering={FadeInDown.duration(320)}>
          <Panel>
            <Label right={changed ? (
              <Press onPress={restore} haptic="select" accessibilityRole="button" style={[styles.restore, { borderColor: t.line2 }]}>
                <Glyph name="restore" size={15} color={t.ink} />
                <Txt v="small">Вернуть</Txt>
              </Press>
            ) : undefined}>{`Версия ${v.v} и текущий текст`}</Label>
            {changed && (
              <View style={styles.legend}>
                <View style={[styles.key, { backgroundColor: t.goodBg }]}><Txt v="tiny" style={{ color: t.good }}>{`добавлено: ${added}`}</Txt></View>
                <View style={[styles.key, { backgroundColor: t.badBg }]}><Txt v="tiny" style={{ color: t.bad, textDecorationLine: "line-through" }}>{`удалено: ${removed}`}</Txt></View>
              </View>
            )}
            <View style={[styles.diff, { borderColor: t.line, backgroundColor: t.dark ? t.fill : t.surface2 }]}>
              {!diff ? (
                <Txt v="small" color="muted">Текст слишком длинный для сравнения.</Txt>
              ) : !changed ? (
                <Txt v="small" color="muted">Без изменений.</Txt>
              ) : (
                <Text selectable style={[styles.diffText, { color: t.ink }]}>
                  {diff.map((p, i) =>
                    p.op === "same" ? <Text key={i}>{p.text}</Text>
                      : p.op === "add" ? <Text key={i} style={{ backgroundColor: t.goodBg, color: t.good, fontFamily: FONT.semi }}>{p.text}</Text>
                      : <Text key={i} style={{ backgroundColor: t.badBg, color: t.bad, textDecorationLine: "line-through" }}>{p.text}</Text>,
                  )}
                </Text>
              )}
            </View>
          </Panel>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 10, borderRadius: 14 },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  restore: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  legend: { flexDirection: "row", gap: 8 },
  key: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  diff: { borderWidth: 1, borderRadius: 16, padding: 14 },
  diffText: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 24 },
});
