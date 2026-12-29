import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { TRACKS, type Track } from "@/lib/roadmap";
import { Sheet } from "~/features/events/Sheet";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { addCustomStep } from "./roadmapStore";
import { getLang, tr } from "~/i18n";
import { monthShort } from "~/i18n/dates";

// «Добавить свой шаг» — как на сайте: название, дорожка и месяц (ближайшие полтора года).

const MON = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function AddStepSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const { t } = useTheme();
  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 18 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, mon: getLang() === "ru" ? MON[d.getMonth()] : monthShort(d.getMonth()), year: d.getFullYear() };
    });
  }, []);
  const [title, setTitle] = useState("");
  const [track, setTrack] = useState<Track>("activities");
  const [month, setMonth] = useState(months[0].key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Лист открыли заново — сбрасываем ошибку и «занято» (во время рендера, без лишнего прохода эффекта).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setError(null); setBusy(false); }
  }

  async function submit() {
    if (!title.trim()) return;
    setBusy(true);
    const ok = await addCustomStep(title, month, track);
    setBusy(false);
    if (!ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return setError("Не получилось сохранить. Проверь интернет и попробуй ещё раз.");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setTitle("");
    onAdded();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Свой шаг">
      <TextInput
        value={title}
        onChangeText={setTitle}
        maxLength={120}
        placeholder={tr("Например: подготовить проект к конкурсу")}
        placeholderTextColor={t.faint}
        style={[styles.input, { color: t.ink, borderColor: t.line2, backgroundColor: t.fill }]}
        returnKeyType="done"
      />
      <View style={{ gap: 8 }}>
        <Txt v="small">Дорожка</Txt>
        <View style={styles.wrap}>
          {TRACKS.map((x) => <Choice key={x.id} label={x.label} on={track === x.id} onPress={() => setTrack(x.id)} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Txt v="small">Месяц</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }} keyboardShouldPersistTaps="handled">
          {months.map((m, i) => (
            <Press key={m.key} onPress={() => setMonth(m.key)} haptic="select" scale={0.94} style={[styles.month, month === m.key ? { backgroundColor: t.ink, borderColor: t.ink } : { borderColor: t.line2, backgroundColor: t.fill }]}>
              <Txt v="title" style={{ color: month === m.key ? t.bg : t.ink }}>{m.mon}</Txt>
              <Txt v="tiny" style={{ color: month === m.key ? t.bg : t.faint }}>{i === 0 || m.key.endsWith("-01") ? String(m.year) : " "}</Txt>
            </Press>
          ))}
        </ScrollView>
      </View>
      {error && <Txt v="small" style={{ color: t.bad }}>{error}</Txt>}
      <Button title="Добавить в план" onPress={submit} loading={busy} disabled={!title.trim()} />
      <Txt v="tiny" color="faint">Напоминания о просроченных шагах и шагах на ближайшие 7 дней приходят в Telegram, если бот подключён в профиле.</Txt>
    </Sheet>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.95} style={[styles.choice, on ? { backgroundColor: t.ink, borderColor: t.ink } : { borderColor: t.line2, backgroundColor: t.fill }]}>
      <Txt v="small" style={{ color: on ? t.bg : t.muted }}>{label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, fontFamily: FONT.regular, fontSize: 15 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  month: { width: 62, height: 62, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
