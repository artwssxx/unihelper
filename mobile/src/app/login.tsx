import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown, FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "~/lib/auth";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Clouds, Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { useTheme } from "~/theme/ThemeProvider";

export default function Login() {
  const { t } = useTheme();
  const { signIn } = useAuth();
  const { width } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const foxW = Math.min(width * 0.68, 300);
  const go = async () => {
    setBusy(true); setErr(null);
    const r = await signIn();
    setBusy(false);
    if (r === "error") setErr("Не получилось войти. Попробуй ещё раз.");
  };
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.hero, { paddingTop: ins.top + 30 }]}>
        <Clouds height={170} style={styles.cloudBack} />
        <Animated.View entering={FadeIn.duration(900)}>
          <Floating source={require("../../assets/renders/fox.webp")} w={foxW} h={foxW * 1.16} />
        </Animated.View>
        <Clouds front height={120} style={styles.cloudFront} />
      </View>
      <View style={[styles.body, { paddingBottom: ins.bottom + 24 }]}>
        <Animated.View entering={FadeInDown.delay(150).duration(600)}>
          <Txt v="h1" style={{ textAlign: "center" }}>
            Поступай по <Txt v="h1" serif style={{ color: t.acc }}>плану</Txt>,{"\n"}а не наугад.
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(280).duration(600)}>
          <Txt color="muted" style={{ textAlign: "center", marginTop: 12 }}>
            Подбор вузов и грантов, честная оценка профиля, моки и план — в одном приложении.
          </Txt>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(420).duration(600)} style={{ marginTop: 26, gap: 12 }}>
          <Button title="Войти или зарегистрироваться" onPress={go} loading={busy} />
          <View style={styles.note}>
            <Icon name="phone" size={16} color={t.faint} />
            <Txt v="small" color="faint" style={{ flex: 1 }}>Вход через Telegram, Google или почту откроется в защищённом окне браузера.</Txt>
          </View>
          {err && <Txt v="small" style={{ color: t.bad, textAlign: "center" }}>{err}</Txt>}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: "center", justifyContent: "center" },
  cloudBack: { position: "absolute", left: 0, right: 0, bottom: 40 },
  cloudFront: { position: "absolute", left: 0, right: 0, bottom: -10 },
  body: { paddingHorizontal: 24 },
  note: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 6 },
});
