import { useEffect, useState } from "react";
import { Linking, StyleSheet, Switch, View } from "react-native";
import type { ReminderSettings } from "@/lib/appReminders";
import { syncNoticeTask } from "~/lib/noticeTask";
import { getReminderSettings, setReminderSettings, useReminderPermission } from "~/lib/reminders";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";

const HOURS = [17, 18, 19, 20, 21];

/** Настройки напоминаний в «Ещё»: что напоминать и во сколько (по Ташкенту). */
export function ReminderSettingsCard() {
  const { t } = useTheme();
  const [perm, ask] = useReminderPermission();
  const [s, setS] = useState<ReminderSettings | null>(null);
  useEffect(() => { getReminderSettings().then(setS); }, []);
  if (!s) return null;
  const set = (p: Partial<ReminderSettings>) => {
    const n = { ...s, ...p };
    setS(n);
    setReminderSettings(n).then(() => syncNoticeTask(true));
  };
  return (
    <Card style={{ paddingVertical: 6, paddingHorizontal: 14, gap: 2 }}>
      {perm !== "granted" && (
        <Press onPress={perm === "denied" ? () => Linking.openSettings() : () => ask().then(() => syncNoticeTask(true))} haptic="medium" style={[styles.allow, { backgroundColor: t.infoBg }]}>
          <Txt v="small" style={{ color: t.accent, flex: 1 }}>{perm === "denied" ? "Уведомления выключены в настройках телефона — открыть настройки" : "Разрешить уведомления, чтобы напоминания приходили"}</Txt>
        </Press>
      )}
      <Row on={s.notices} onChange={(v) => set({ notices: v })} title="Ответы организаторов" sub="Решения по заявкам и новые сообщения — даже когда приложение закрыто" />
      <Row on={s.events} onChange={(v) => set({ events: v })} title="Ивенты" sub="Вечером накануне и за час до начала" />
      <Row on={s.cards} onChange={(v) => set({ cards: v })} title="Повторение" sub="За час до вечернего напоминания, если карточки или ошибки ждут повторения" />
      <Row on={s.streak} onChange={(v) => set({ streak: v })} title="Серия UniCoins" sub="Если сегодня ещё не заходил" />
      <Row on={s.plan} onChange={(v) => set({ plan: v })} title="План на неделю" sub="По понедельникам, когда скоро сроки" />
      <View style={{ paddingVertical: 10, gap: 8 }}>
        <Txt v="tiny" color="faint">Время вечерних напоминаний</Txt>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {HOURS.map((h) => (
            <Press key={h} onPress={() => set({ hour: h })} haptic="select" style={[styles.hour, { backgroundColor: s.hour === h ? t.ink : t.fill }]}>
              <Txt v="small" style={{ color: s.hour === h ? t.bg : t.ink }}>{h}:00</Txt>
            </Press>
          ))}
        </View>
      </View>
    </Card>
  );
}

function Row({ title, sub, on, onChange }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: t.line }]}>
      <View style={{ flex: 1 }}><Txt v="title">{title}</Txt><Txt v="tiny" color="faint">{sub}</Txt></View>
      <Switch value={on} onValueChange={onChange} trackColor={{ true: t.blue, false: t.line2 }} thumbColor="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, borderBottomWidth: 1 },
  allow: { borderRadius: 14, padding: 12, marginTop: 8, marginBottom: 4 },
  hour: { flex: 1, minHeight: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
