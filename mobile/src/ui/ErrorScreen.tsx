import { Image } from "expo-image";
import { router, type ErrorBoundaryProps } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { report } from "~/lib/report";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "./Button";
import { Sky } from "./Sky";
import { Txt } from "./Txt";

/** Экран вместо упавшего: отчёт уходит сам, ученику — «Попробовать снова» и «На главную», без технических подробностей. */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTheme();
  useEffect(() => { report(error, false); }, [error]);
  return (
    <View style={styles.wrap}>
      <Sky />
      <Image source={require("../../assets/renders/fox.webp")} style={styles.fox} contentFit="contain" />
      <Txt v="h2" style={{ textAlign: "center" }}>Что-то пошло не так</Txt>
      <Txt color="muted" style={{ textAlign: "center", marginTop: 8 }}>Мы уже получили отчёт об ошибке. Попробуй ещё раз — обычно этого хватает.</Txt>
      <View style={{ gap: 10, marginTop: 24, alignSelf: "stretch" }}>
        <Button title="Попробовать снова" onPress={retry} />
        <Button title="На главную" kind="ghost" onPress={() => { try { router.replace("/"); } catch {} }} />
      </View>
      <Txt v="tiny" style={{ color: t.faint, marginTop: 16 }}>Если повторяется — напиши нам в Telegram-канал.</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  fox: { width: 160, height: 160, marginBottom: 12, opacity: 0.9 },
});
