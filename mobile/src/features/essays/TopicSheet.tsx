import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { ESSAY_TEMPLATES } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { ActionBtn, BottomSheet } from "./ui";
import { tr } from "~/i18n";

/** Тема эссе (prompt из требований) и лимит слов: правятся в листе, чтобы не занимать место над текстом. */
export function TopicSheet({ open, prompt, limit, onClose, onSave }: { open: boolean; prompt: string; limit: string; onClose: () => void; onSave: (prompt: string, limit: string) => void }) {
  // Форма монтируется при каждом открытии — берёт текущие тему и лимит.
  return (
    <BottomSheet open={open} onClose={onClose} title="Тема и лимит слов">
      <Form prompt={prompt} limit={limit} onSave={onSave} />
    </BottomSheet>
  );
}

function Form({ prompt, limit, onSave }: { prompt: string; limit: string; onSave: (prompt: string, limit: string) => void }) {
  const { t } = useTheme();
  const [p, setP] = useState(prompt);
  const [l, setL] = useState(limit);
  const field = { backgroundColor: t.surface, borderColor: t.line2, color: t.ink };
  return (
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
        <Txt v="small" color="muted">Вставь тему (prompt) из требований программы — проверка сверит, отвечает ли эссе на неё.</Txt>
        <TextInput
          value={p}
          onChangeText={setP}
          multiline
          maxLength={2000}
          textAlignVertical="top"
          placeholder={tr("Например: расскажите историю, без которой ваша заявка была бы неполной")}
          placeholderTextColor={t.faint}
          accessibilityLabel={tr("Тема эссе")}
          style={[styles.prompt, field]}
        />
        <View style={styles.row}>
          <Txt v="title" style={{ flex: 1 }}>Лимит слов</Txt>
          <TextInput
            value={l}
            onChangeText={(v) => setL(v.replace(/\D/g, "").slice(0, 4))}
            keyboardType="number-pad"
            placeholder={tr("нет")}
            placeholderTextColor={t.faint}
            accessibilityLabel={tr("Лимит слов")}
            style={[styles.limit, field]}
          />
        </View>
        <Txt v="tiny" color="faint">Готовые темы</Txt>
        <View style={styles.wrap}>
          {ESSAY_TEMPLATES.filter((x) => x.prompt).map((x) => (
            <Press key={x.id} onPress={() => { setP(x.prompt); setL(x.wordLimit ? String(x.wordLimit) : ""); }} haptic="select" scale={0.96}
              style={[styles.chip, { backgroundColor: p === x.prompt ? t.infoBg : t.fill, borderColor: p === x.prompt ? t.accent : t.line2 }]}>
              <Txt v="small" style={{ color: p === x.prompt ? t.ink : t.muted }}>{x.title}</Txt>
            </Press>
          ))}
        </View>
        <ActionBtn title="Сохранить" glyph="check" onPress={() => onSave(p, l)} />
      </ScrollView>
  );
}

const styles = StyleSheet.create({
  prompt: { minHeight: 110, maxHeight: 220, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  limit: { width: 96, minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontFamily: FONT.bold, fontSize: 16, textAlign: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, justifyContent: "center" },
});
