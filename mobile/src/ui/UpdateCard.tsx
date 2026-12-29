import { LinearGradient } from "expo-linear-gradient";
import { Linking, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { useUpdate } from "~/lib/update";
import { Icon } from "./Icon";
import { Press } from "./Press";
import { Txt } from "./Txt";

/** «Доступна новая версия»: скачать APK в браузере или отложить до следующей версии. */
export function UpdateCard() {
  const { release, skip } = useUpdate();
  if (!release) return null;
  const mb = release.size ? ` · ${Math.round(release.size / 1e6)} МБ` : "";
  return (
    <Animated.View entering={FadeInDown.duration(450)} exiting={FadeOut.duration(200)}>
      <LinearGradient colors={["#3fae7a", "#22714d"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        <View style={styles.row}>
          <View style={styles.ico}><Icon name="refresh" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Txt v="title" color="white">Доступна версия {release.version}</Txt>
            <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }} numberOfLines={3}>{release.notes || "Новые функции и исправления."}{mb}</Txt>
          </View>
        </View>
        <View style={styles.row}>
          <Press onPress={() => Linking.openURL(release.url).catch(() => {})} haptic="medium" style={[styles.btn, { backgroundColor: "#fff" }]}>
            <Txt v="title" style={{ color: "#14532d" }}>Скачать</Txt>
          </Press>
          <Press onPress={skip} haptic="select" style={[styles.btn, { backgroundColor: "rgba(255,255,255,0.16)" }]}>
            <Txt v="title" color="white">Позже</Txt>
          </Press>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 16, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  ico: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
  btn: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
