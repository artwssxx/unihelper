import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { completeLogin, useAuth } from "~/lib/auth";
import { Button } from "~/ui/Button";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { useTheme } from "~/theme/ThemeProvider";

/** Ссылка unihelper://auth?token_hash=… — возврат со страницы входа на сайте (в том числе из письма в другом браузере). */
export default function Auth() {
  const { t } = useTheme();
  const { token_hash } = useLocalSearchParams<{ token_hash?: string }>();
  const [failed, setFailed] = useState(false);
  const { session } = useAuth();
  useEffect(() => {
    if (!token_hash) { router.replace(session ? "/" : "/login"); return; }
    completeLogin(token_hash).then((ok) => (ok ? router.replace("/") : setFailed(true)));
  }, [token_hash, session]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 16 }}>
      <Sky />
      {failed ? (
        <>
          <Txt v="h3" style={{ textAlign: "center" }}>Ссылка для входа устарела</Txt>
          <Txt color="muted" style={{ textAlign: "center" }}>Такая ссылка работает один раз. Войди ещё раз.</Txt>
          <Button title="Войти" onPress={() => router.replace("/login")} style={{ alignSelf: "stretch" }} />
        </>
      ) : (
        <>
          <ActivityIndicator color={t.accent} size="large" />
          <Txt color="muted">Входим…</Txt>
        </>
      )}
    </View>
  );
}
