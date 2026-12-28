import * as WebBrowser from "expo-web-browser";
import { LinearGradient } from "expo-linear-gradient";
import Constants from "expo-constants";
import { Alert, Linking, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useAuth } from "~/lib/auth";
import { SITE, SOCIAL } from "~/lib/config";
import { clearData, useData } from "~/lib/data";
import { useTheme, type Mode } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon, type IconName } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Screen } from "~/ui/Screen";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";

const initials = (s: string) => s.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "U";
const fmtDate = (iso: string) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Tashkent" }).format(new Date(iso));

export default function Profile() {
  const { t, mode, setMode } = useTheme();
  const { signOut } = useAuth();
  const { me } = useData();
  const name = me?.data.contact?.fullName || me?.user.name || me?.user.email || "Ученик";
  const pro = me?.plan === "pro";
  const out = () => Alert.alert("Выйти из аккаунта?", "Данные останутся в аккаунте — войдёшь снова, и всё будет на месте.", [
    { text: "Отмена", style: "cancel" },
    { text: "Выйти", style: "destructive", onPress: async () => { await signOut(); await clearData(); } },
  ]);
  return (
    <Screen>
      <Animated.View entering={FadeInDown.duration(450)} style={{ alignItems: "center", gap: 10, marginTop: 8 }}>
        <LinearGradient colors={t.cta} style={styles.ava}><Txt v="h2" color="onCta">{initials(name)}</Txt></LinearGradient>
        <Txt v="h2" style={{ textAlign: "center" }}>{name}</Txt>
        <View style={[styles.plan, { backgroundColor: pro ? "rgba(246,196,95,0.16)" : t.fill, borderColor: pro ? t.gold : t.line }]}>
          <Txt v="small" style={{ color: pro ? t.gold : t.muted }}>{pro ? `Pro${me?.planExpiresAt ? ` до ${fmtDate(me.planExpiresAt)}` : ""}` : "Бесплатный тариф"}</Txt>
        </View>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(90).duration(450)} style={{ gap: 10 }}>
        <Txt v="eyebrow">Тема</Txt>
        <Segmented<Mode> items={[{ key: "system", label: "Как в системе" }, { key: "light", label: "День" }, { key: "dark", label: "Ночь" }]} value={mode} onChange={setMode} />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(170).duration(450)}>
        <Card style={{ paddingVertical: 4 }}>
          <Row icon="globe" text="Открыть сайт" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/dashboard`)} />
          <Row icon="send" text="Наш Telegram-канал" onPress={() => Linking.openURL(SOCIAL.telegram)} />
          <Row icon="instagram" text="Наш Instagram" onPress={() => Linking.openURL(SOCIAL.instagram)} last />
        </Card>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(240).duration(450)}>
        <Card style={{ paddingVertical: 4 }}><Row icon="logout" text="Выйти" danger onPress={out} last /></Card>
      </Animated.View>
      <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>UniHelper {Constants.expoConfig?.version ?? ""}</Txt>
    </Screen>
  );
}

function Row({ icon, text, onPress, last, danger }: { icon: IconName; text: string; onPress: () => void; last?: boolean; danger?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} scale={0.98} style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <Icon name={icon} size={20} color={danger ? t.bad : t.accent} />
      <Txt v="title" style={[{ flex: 1 }, danger && { color: t.bad }]}>{text}</Txt>
      {!danger && <Icon name="chevron" size={18} color={t.faint} />}
    </Press>
  );
}

const styles = StyleSheet.create({
  ava: { width: 86, height: 86, borderRadius: 43, alignItems: "center", justifyContent: "center" },
  plan: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56 },
});
