import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { NOTE_MAX, noteExport, type LessonNote, type LessonNotes } from "@/lib/lessonNotes";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type LessonGlyph } from "./glyphs";
import { saveNote } from "./model";
import { tr } from "~/i18n";

// Заметки к уроку (lib/lessonNotes.ts): свой текст до 5000 символов сохраняется сам — через секунду после ввода,
// при уходе из поля и с экрана. Видны только ученику. Отмеченные пункты конспекта — сверху.

export function Notes({ lessonId, title, course, summary, note, all }: { lessonId: string; title: string; course: string; summary: string[]; note?: LessonNote; all: LessonNotes }) {
  const { t } = useTheme();
  const [text, setText] = useState(note?.text ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [copied, setCopied] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(text);
  const allRef = useRef(all);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { allRef.current = all; }, [all]);
  // Пока ученик не печатает, показываем то, что в аккаунте (могло прийти с другого устройства).
  useEffect(() => {
    if (!dirty.current) {
      setText(note?.text ?? "");
      latest.current = note?.text ?? "";
    }
  }, [note?.text, lessonId]);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    dirty.current = false;
    const value = latest.current;
    if ((allRef.current[lessonId]?.text ?? "") === value) return setStatus("saved");
    setStatus("saving");
    saveNote(lessonId, allRef.current, { text: value }).then((ok) => setStatus(ok ? "saved" : "failed"));
  };
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; });
  // Ушли с экрана урока — сохраняем, что не успело.
  useEffect(() => () => flushRef.current(), [lessonId]);

  function onChange(v: string) {
    const value = v.slice(0, NOTE_MAX);
    setText(value);
    latest.current = value;
    dirty.current = true;
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flushRef.current(), 1000);
  }

  const marked = (note?.marks ?? []).map((i) => summary[i]).filter(Boolean);

  async function copy() {
    await Clipboard.setStringAsync(noteExport({ title, course, text: text.trim(), marked })).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  const ask = text.trim()
    ? `Помоги разобраться с уроком «${title}». Мои заметки и вопросы: ${text.trim().slice(0, 400)}`
    : `Объясни простыми словами тему урока «${title}» и дай 2 задачи для практики.`;

  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.head}>
        <View style={[styles.headIcon, { backgroundColor: t.warnBg }]}><Glyph name="note" size={19} color={t.acc} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">Мои заметки</Txt>
          <Txt v="tiny" color="faint">Видны только тебе и сохраняются в аккаунте</Txt>
        </View>
        {status !== "idle" ? (
          <Animated.View key={status} entering={FadeIn.duration(200)}>
            <Txt v="tiny" style={{ color: status === "failed" ? t.bad : status === "saved" ? t.good : t.faint }}>
              {status === "saving" ? "Сохраняю…" : status === "saved" ? "Сохранено" : "Не сохранилось"}
            </Txt>
          </Animated.View>
        ) : null}
      </View>
      {marked.length ? (
        <View style={[styles.marked, { backgroundColor: t.warnBg }]}>
          {marked.map((m, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ marginTop: 3 }}><Glyph name="star" size={15} color={t.acc} fill={t.acc} /></View>
              <Txt v="small" style={{ flex: 1, lineHeight: 20 }}>{m}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      <TextInput
        value={text}
        onChangeText={onChange}
        onBlur={flush}
        multiline
        maxLength={NOTE_MAX}
        textAlignVertical="top"
        placeholder={tr("Что понял, что осталось непонятным, свои примеры и формулы…")}
        placeholderTextColor={t.faint}
        accessibilityLabel={tr("Заметки к уроку")}
        style={[styles.input, { color: t.ink, borderColor: t.line2, backgroundColor: t.fill }]}
      />
      <Txt v="tiny" color="faint" style={{ textAlign: "right", marginTop: -6 }}>{`${text.length} / ${NOTE_MAX}`}</Txt>
      <View style={styles.actions}>
        <Action icon="copy" label={copied ? "Скопировано" : "Скопировать"} onPress={() => void copy()} disabled={!text.trim() && !marked.length} />
        <Action icon="spark" label="Спросить Юни" onPress={() => { flush(); router.push({ pathname: "/yuni", params: { q: ask } } as Href); }} />
        <Action icon="note" label="Все заметки" onPress={() => { flush(); router.push("/lessons/notes" as Href); }} />
      </View>
    </Card>
  );
}

function Action({ icon, label, onPress, disabled }: { icon: LessonGlyph; label: string; onPress: () => void; disabled?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} haptic="select" style={[styles.action, { borderColor: t.line2, backgroundColor: t.fill, opacity: disabled ? 0.45 : 1 }]}>
      <Glyph name={icon} size={16} color={t.ink} />
      <Txt v="small">{label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  marked: { borderRadius: 16, padding: 12, gap: 8 },
  input: { minHeight: 140, borderRadius: 16, borderWidth: 1.5, padding: 14, fontSize: 16.5, lineHeight: 25, fontFamily: FONT.regular },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 42, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
});
