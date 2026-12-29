import { useState, type RefObject } from "react";
import { Keyboard, ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { paragraphSpans, wordCount, ROLE_RU, type DeepRead } from "@/lib/essayKit";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { ActionBtn, Meter, Tag, UText, plural } from "./ui";
import { tr } from "~/i18n";

// Письмо на телефоне: большое поле на всю высоту (свой скролл и курсор), шапка с темой прячется, пока пишешь,
// снизу — слова к лимиту и кнопки разборов; режим «По абзацам» — текст блоками с номерами, нажатие ведёт к абзацу.

type Props = {
  inputRef: RefObject<TextInputInstance | null>;
  text: string;
  onText: (s: string) => void;
  title: string;
  onTitle: (s: string) => void;
  prompt: string;
  wordLimit: number | null;
  onTopic: () => void;
  read: DeepRead | null;
  writing: boolean;
  onWriting: (on: boolean) => void;
  busy: "check" | "read" | "uni" | null;
  onCheck: () => void;
  onRead: () => void;
  keyboard: boolean;
  bottomInset: number;
};

export function WritePanel({ inputRef, text, onText, title, onTitle, prompt, wordLimit, onTopic, read, writing, onWriting, busy, onCheck, onRead, keyboard, bottomInset }: Props) {
  const { t } = useTheme();
  const [view, setView] = useState<"write" | "paras">("write");
  const words = wordCount(text);
  const spans = paragraphSpans(text);
  const over = wordLimit != null && words > wordLimit;
  const short = text.trim().length < 50;
  // Пишет основной текст с открытой клавиатурой — шапку с темой прячем (на Android «назад» прячет клавиатуру без blur).
  const focus = writing && keyboard;

  const jump = (start: number) => {
    setView("write");
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelection(start, start);
    }, 80);
  };

  return (
    <View style={{ flex: 1 }}>
      {!focus && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} style={styles.meta}>
          <TextInput
            value={title}
            onChangeText={onTitle}
            maxLength={80}
            placeholder={tr("Название эссе")}
            placeholderTextColor={t.faint}
            accessibilityLabel={tr("Название эссе")}
            style={[styles.title, { color: t.ink }]}
          />
          <Press onPress={onTopic} haptic="select" scale={0.98} accessibilityRole="button" accessibilityLabel="Тема и лимит слов" style={[styles.topic, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line }]}>
            <Glyph name="target" size={16} color={t.accent} />
            <View style={{ flex: 1 }}>
              {prompt.trim() ? <UText v="small" color={t.muted} lines={2}>{prompt}</UText> : <Txt v="small" color="faint">Добавь тему (prompt) из требований программы</Txt>}
            </View>
            {wordLimit ? <Tag text={`до ${wordLimit}`} fg={t.accent} bg={t.infoBg} /> : null}
            <Glyph name="chevron" size={16} color={t.faint} />
          </Press>
        </Animated.View>
      )}

      {view === "write" ? (
        <View style={[styles.paper, { backgroundColor: t.surface, borderColor: focus ? t.line2 : t.line }]}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={onText}
            multiline
            scrollEnabled
            textAlignVertical="top"
            autoCapitalize="sentences"
            placeholder={tr("Вставь или пиши черновик.\nАбзацы разделяй пустой строкой.")}
            placeholderTextColor={t.faint}
            onFocus={() => onWriting(true)}
            onBlur={() => onWriting(false)}
            accessibilityLabel={tr("Текст эссе")}
            selectionColor={t.accent}
            cursorColor={t.accent}
            style={[styles.input, { color: t.ink }]}
          />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 4, gap: 10 }} showsVerticalScrollIndicator={false}>
          {!spans.length ? (
            <View style={[styles.emptyParas, { borderColor: t.line2 }]}>
              <Txt v="small" color="muted" style={{ textAlign: "center" }}>Абзацев пока нет. Напиши текст и раздели абзацы пустой строкой.</Txt>
            </View>
          ) : spans.map((s, i) => {
            const r = read?.paragraphs.find((x) => x.paragraph === s.n);
            const bar = r ? (r.strength === "strong" ? t.good : r.strength === "weak" ? t.acc : t.accent) : t.line2;
            const w = wordCount(s.text);
            return (
              <Animated.View key={s.n} entering={FadeInDown.delay(Math.min(i, 6) * 40).duration(300)}>
                <Press onPress={() => jump(s.start)} scale={0.985} haptic="select" accessibilityRole="button" accessibilityHint="Перейти к абзацу в тексте"
                  style={[styles.para, { backgroundColor: t.surface, borderColor: t.line }]}>
                  <View style={[styles.paraBar, { backgroundColor: bar }]} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={styles.paraHead}>
                      <Txt v="tiny" color="eyebrow">{`Абзац ${s.n}`}</Txt>
                      {r && <Txt v="tiny" color="faint">{ROLE_RU[r.role]}</Txt>}
                      <Txt v="tiny" color="faint" style={{ marginLeft: "auto" }}>{`${w} ${plural(w, ["слово", "слова", "слов"])}`}</Txt>
                    </View>
                    <UText v="body" lines={7}>{s.text}</UText>
                  </View>
                </Press>
              </Animated.View>
            );
          })}
          {read && spans.length > 0 && <Txt v="tiny" color="faint">Цвет полоски — сила абзаца по глубокому чтению: зелёный — сильный, оранжевый — слабый.</Txt>}
        </ScrollView>
      )}

      <View style={[styles.dock, { borderTopColor: t.line, backgroundColor: t.bg, paddingBottom: keyboard ? 8 : bottomInset + 10 }]}>
        {wordLimit ? <Meter share={words / wordLimit} color={over ? t.bad : t.blue} height={4} /> : null}
        <View style={styles.dockRow}>
          <View style={{ flex: 1 }}>
            <Txt v="small" style={{ color: over ? t.bad : t.ink }}>{wordLimit ? `${words} из ${wordLimit} слов` : `${words} ${plural(words, ["слово", "слова", "слов"])}`}</Txt>
            <Txt v="tiny" color="faint">{over ? `Больше лимита на ${words - (wordLimit ?? 0)}` : `Абзацев: ${spans.length}`}</Txt>
          </View>
          {keyboard ? (
            <Press onPress={() => Keyboard.dismiss()} haptic="select" accessibilityRole="button" style={[styles.small, { backgroundColor: t.fill, borderColor: t.line2 }]}>
              <Glyph name="keyboard" size={17} color={t.ink} />
              <Txt v="small">Готово</Txt>
            </Press>
          ) : (
            <Press onPress={() => setView(view === "write" ? "paras" : "write")} haptic="select" accessibilityRole="button" accessibilityState={{ selected: view === "paras" }}
              style={[styles.small, view === "paras" ? { backgroundColor: t.ink, borderColor: t.ink } : { backgroundColor: t.fill, borderColor: t.line2 }]}>
              <Glyph name={view === "paras" ? "pen" : "paragraphs"} size={17} color={view === "paras" ? t.bg : t.ink} />
              <Txt v="small" style={{ color: view === "paras" ? t.bg : t.ink }}>{view === "paras" ? "Писать" : "По абзацам"}</Txt>
            </Press>
          )}
        </View>
        {!keyboard && (
          <View style={styles.dockBtns}>
            <ActionBtn title={busy === "check" ? "Проверяем…" : "Проверить"} glyph="check" loading={busy === "check"} disabled={short || (busy !== null && busy !== "check")} onPress={onCheck} style={{ flex: 1.15 }} />
            <ActionBtn title={busy === "read" ? "Читаем…" : "Глубокое чтение"} kind="ghost" glyph="eye" loading={busy === "read"} disabled={short || (busy !== null && busy !== "read")} onPress={onRead} style={{ flex: 1 }} />
          </View>
        )}
        {!keyboard && short && text.trim().length > 0 && <Txt v="tiny" color="faint">Для проверки нужно хотя бы 50 символов.</Txt>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { paddingHorizontal: 18, gap: 10, paddingBottom: 12 },
  title: { fontFamily: FONT.heavy, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, paddingVertical: 2 },
  topic: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, minHeight: 48 },
  paper: { flex: 1, marginHorizontal: 12, borderRadius: 22, borderWidth: 1, overflow: "hidden" },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 16.5, lineHeight: 27, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 24 },
  emptyParas: { borderWidth: 1, borderStyle: "dashed", borderRadius: 18, padding: 22 },
  para: { flexDirection: "row", gap: 12, borderRadius: 18, borderWidth: 1, padding: 13, paddingLeft: 10 },
  paraBar: { width: 4, borderRadius: 2 },
  paraHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  dock: { borderTopWidth: 1, paddingHorizontal: 18, paddingTop: 10, gap: 9, marginTop: 10 },
  dockRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  dockBtns: { flexDirection: "row", gap: 10 },
  small: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1 },
});
