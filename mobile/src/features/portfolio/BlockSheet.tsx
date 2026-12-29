import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import type { PortfolioBlock } from "@/lib/clientStore";
import { PF_MAX, linkOk, splitSkills } from "@/lib/portfolioKit";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { Box, FieldHead, IconBtn, MiniBtn, Sheet } from "./kit";
import { updatePortfolio } from "./store";

const KIND: Record<PortfolioBlock["type"], string> = { text: "Свой блок: текст", links: "Свой блок: ссылки", skills: "Свой блок: навыки" };

/** Навыки через запятую: держим набранный текст как есть, иначе запятая пропадала бы при вводе. */
function SkillsInput({ items, onChange }: { items: string[]; onChange: (items: string[]) => void }) {
  const { t } = useTheme();
  const [text, setText] = useState(items.join(", "));
  return (
    <View style={{ gap: 10 }}>
      <Box
        value={text}
        onChangeText={(v) => { setText(v); onChange(splitSkills(v)); }}
        onBlur={() => setText(items.join(", "))}
        placeholder={tr("Python, английский B2, публичные выступления")}
        accessibilityLabel={tr("Навыки через запятую")}
        autoCorrect={false}
      />
      {items.length > 0 && (
        <View style={styles.chips}>
          {items.map((x, i) => (
            <View key={`${x}-${i}`} style={[styles.chip, { backgroundColor: t.infoBg }]}>
              <Txt v="small" noTranslate style={{ color: t.accent }}>{x.slice(0, PF_MAX.skill)}</Txt>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Правка своего блока: заголовок и содержимое по типу; всё сохраняется сразу. */
export function BlockSheet({ block, onClose }: { block: PortfolioBlock | null; onClose: () => void }) {
  const { t } = useTheme();
  // Держим последний открытый блок, пока лист уезжает.
  const [shown, setShown] = useState<PortfolioBlock | null>(block);
  if (block && block !== shown) setShown(block);
  const b = block ?? shown;
  if (!b) return null;
  const set = (patch: Partial<PortfolioBlock>) => updatePortfolio((p) => ({ blocks: (p.blocks ?? []).map((x) => (x.id === b.id ? { ...x, ...patch } : x)) }));
  const links = b.links ?? [];
  const setLink = (i: number, patch: Partial<{ label: string; url: string }>) => set({ links: links.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  const remove = () => {
    Alert.alert(b.title.trim() ? trf("Удалить блок «#»?", b.title) : tr("Удалить блок?"), tr("Блок пропадёт со страницы после следующей публикации."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Удалить"),
        style: "destructive",
        onPress: () => {
          onClose();
          updatePortfolio((p) => ({ blocks: (p.blocks ?? []).filter((x) => x.id !== b.id), order: (p.order ?? []).filter((x) => x !== b.id) }));
        },
      },
    ]);
  };

  return (
    <Sheet
      open={Boolean(block)}
      onClose={onClose}
      title={KIND[b.type]}
      footer={
        <View style={styles.footer}>
          <MiniBtn title="Удалить" glyph="trash" tone={t.bad} onPress={remove} />
          <View style={{ flex: 1 }}><Button title="Готово" onPress={onClose} /></View>
        </View>
      }
    >
      <View style={{ gap: 8 }}>
        <FieldHead label="Заголовок блока" n={b.title.length} max={PF_MAX.blockTitle} />
        <Box value={b.title} onChangeText={(v) => set({ title: v })} maxLength={PF_MAX.blockTitle} placeholder={tr("Например: Волонтёрство")} accessibilityLabel={tr("Заголовок блока")} />
      </View>

      {b.type === "text" && (
        <View style={{ gap: 8 }}>
          <FieldHead label="Текст" n={(b.text ?? "").length} max={PF_MAX.blockText} />
          <Box multiline minHeight={160} value={b.text ?? ""} onChangeText={(v) => set({ text: v })} maxLength={PF_MAX.blockText} placeholder={tr("Напиши текст — блок появится на сайте")} accessibilityLabel={tr("Текст блока")} />
          {!b.text?.trim() && <Txt v="tiny" color="faint">Пустой блок на сайте не показывается.</Txt>}
        </View>
      )}

      {b.type === "skills" && (
        <View style={{ gap: 8 }}>
          <FieldHead label="Навыки через запятую" n={(b.items ?? []).length} max={PF_MAX.skills} />
          <SkillsInput key={b.id} items={b.items ?? []} onChange={(items) => set({ items })} />
        </View>
      )}

      {b.type === "links" && (
        <View style={{ gap: 10 }}>
          <FieldHead label="Ссылки" n={links.length} max={PF_MAX.links} />
          {links.map((l, i) => {
            const bad = l.url.trim().length > 0 && !linkOk(l.url);
            return (
              <Animated.View key={i} entering={FadeInDown.duration(220)} style={[styles.link, { borderColor: bad ? t.warn : t.line2 }]}>
                <View style={styles.linkHead}>
                  <View style={{ flex: 1 }}>
                    <Box value={l.label} onChangeText={(v) => setLink(i, { label: v })} maxLength={PF_MAX.linkLabel} placeholder={tr("Название")} accessibilityLabel={tr("Название ссылки")} />
                  </View>
                  <IconBtn glyph="close" label="Убрать ссылку" onPress={() => set({ links: links.filter((_, j) => j !== i) })} />
                </View>
                <Box value={l.url} onChangeText={(v) => setLink(i, { url: v.trim() })} maxLength={PF_MAX.linkUrl} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} accessibilityLabel={tr("Адрес ссылки")} />
                {bad && <Txt v="tiny" style={{ color: t.warn }}>Нужен полный адрес с https:// — иначе ссылка на сайт не попадёт.</Txt>}
              </Animated.View>
            );
          })}
          {links.length < PF_MAX.links && (
            <Press onPress={() => set({ links: [...links, { label: tr("Сайт"), url: "https://" }] })} haptic="medium" scale={0.97} accessibilityRole="button" style={[styles.add, { borderColor: t.line2 }]}>
              <Glyph name="plus" size={18} color={t.accent} width={2.4} />
              <Txt v="title" color="accent">Ссылка</Txt>
            </Press>
          )}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "row", alignItems: "center", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  link: { borderRadius: 16, borderWidth: 1, padding: 10, gap: 8 },
  linkHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed" },
});
