import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import type { EventItem } from "@/lib/content/events";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { register, type EventRegistration } from "./regs";
import { Sheet } from "./Sheet";
import { tr, trf } from "~/i18n";

// Запись на ивент UniHelper — как RegisterModal сайта: вопросы организатора, что передать, согласие.

const FIELDS = [
  { id: "name", label: "Имя" },
  { id: "phone", label: "Телефон" },
  { id: "grade", label: "Класс" },
  { id: "school", label: "Город" },
];

export function RegisterSheet({ e, open, onClose, onDone, hasContact }: { e: EventItem; open: boolean; onClose: () => void; onDone: (r: EventRegistration) => void; hasContact: boolean }) {
  const { t } = useTheme();
  const full = e.registered >= e.capacity;
  const questions = e.questions ?? [];
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const [shared, setShared] = useState<string[]>(["name"]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Лист открыли заново — сбрасываем ошибку и «занято» (во время рендера, без лишнего прохода эффекта).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setError(null); setBusy(false); }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const r = await register(e, shared);
    setBusy(false);
    if (!r) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return setError("Не получилось записаться. Проверь интернет и попробуй ещё раз.");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onDone(r);
  }

  return (
    <Sheet open={open} onClose={onClose} title={full ? "Лист ожидания" : "Запись на ивент"}>
      <Txt v="title" noTranslate>{e.title}</Txt>
      {full && <Txt v="small" color="muted">Мест нет. Если кто-то отменит запись, ты автоматически перейдёшь в список участников.</Txt>}
      {questions.map((q, i) => (
        <View key={q} style={{ gap: 8 }}>
          <Txt v="small" noTranslate>{q}</Txt>
          <TextInput
            value={answers[i]}
            onChangeText={(v) => setAnswers(answers.map((a, j) => (j === i ? v : a)))}
            placeholderTextColor={t.faint}
            placeholder={tr("Ответ")}
            style={[styles.input, { color: t.ink, borderColor: t.line2, backgroundColor: t.fill }]}
          />
        </View>
      ))}
      <View style={{ gap: 10 }}>
        <Txt v="small">Что передать организатору</Txt>
        <View style={styles.chips}>
          {FIELDS.map((f) => {
            const on = shared.includes(f.id);
            return (
              <Press
                key={f.id}
                haptic="select"
                onPress={() => setShared(on ? shared.filter((x) => x !== f.id) : [...shared, f.id])}
                style={[styles.chip, { borderColor: on ? t.accent : t.line2, backgroundColor: on ? t.infoBg : "transparent" }]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                {on && <Icon name="check" size={15} color={t.accent} width={2.4} />}
                <Txt v="small" style={{ color: on ? t.accent : t.muted }}>{f.label}</Txt>
              </Press>
            );
          })}
        </View>
        {!hasContact && <Txt v="tiny" color="faint">Контактов в профиле нет — передастся только то, что ты выберешь и укажешь позже.</Txt>}
      </View>
      <Press onPress={() => setConsent(!consent)} haptic="select" scale={0.99} style={styles.consent} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
        <View style={[styles.box, { borderColor: consent ? t.blue : t.line2, backgroundColor: consent ? t.blue : "transparent" }]}>
          {consent && <Icon name="check" size={15} color="#ffffff" width={3} />}
        </View>
        <Txt v="small" color="muted" style={{ flex: 1 }} noTranslate>{trf("Согласен(на) передать выбранные данные организатору «#».", e.organizer)}</Txt>
      </Press>
      {error && <Txt v="small" style={{ color: t.bad }}>{error}</Txt>}
      <Button title={full ? "Встать в очередь" : "Записаться"} onPress={submit} loading={busy} disabled={!consent} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontFamily: FONT.regular, fontSize: 15 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  consent: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 4 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
});
