import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { useReminderPermission } from "~/lib/reminders";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "./Icon";
import { Press } from "./Press";
import { Txt } from "./Txt";

const HIDE = "uh-reminder-prompt";

/** Мягкая просьба включить напоминания — один раз, со смыслом: ивенты, серия, план. Системное окно — только по кнопке. */
export function ReminderPrompt() {
  const { t } = useTheme();
  const [perm, ask] = useReminderPermission();
  const [hidden, setHidden] = useState(true);
  useEffect(() => { AsyncStorage.getItem(HIDE).then((v) => setHidden(v === "1")).catch(() => {}); }, []);
  if (hidden || perm !== "undetermined") return null;
  const hide = () => { setHidden(true); AsyncStorage.setItem(HIDE, "1").catch(() => {}); };
  return (
    <Animated.View entering={FadeInDown.duration(450)} exiting={FadeOut.duration(200)} style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }]}>
      <View style={styles.row}>
        <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Icon name="bell" size={20} color={t.accent} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="title">Напоминать о важном?</Txt>
          <Txt v="small" color="muted">Ивент завтра, серия UniCoins вечером и шаги плана на неделю. Настраивается в «Ещё».</Txt>
        </View>
      </View>
      <View style={styles.row}>
        <Press onPress={async () => { await ask(); hide(); }} haptic="medium" style={[styles.btn, { backgroundColor: t.blue }]}><Txt v="title" color="white">Включить</Txt></Press>
        <Press onPress={hide} haptic="select" style={[styles.btn, { backgroundColor: t.fill }]}><Txt v="title">Не сейчас</Txt></Press>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  ico: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btn: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
