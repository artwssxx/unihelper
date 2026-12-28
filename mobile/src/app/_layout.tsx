import "~/lib/intlShim";
import { InstrumentSerif_400Regular_Italic } from "@expo-google-fonts/instrument-serif";
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold, useFonts } from "@expo-google-fonts/manrope";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavTheme } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider, useAuth } from "~/lib/auth";
import { clearData, loadCache, refresh } from "~/lib/data";
import { ThemeProvider, useTheme } from "~/theme/ThemeProvider";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { t } = useTheme();
  const { session, ready } = useAuth();
  const [fonts] = useFonts({ Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold, InstrumentSerif_400Regular_Italic });
  useEffect(() => {
    if (!ready) return;
    if (session) loadCache().then(refresh);
    else clearData();
  }, [ready, session]);
  useEffect(() => { if (fonts && ready) SplashScreen.hideAsync().catch(() => {}); }, [fonts, ready]);
  if (!fonts || !ready) return null;
  const nav = t.dark ? DarkTheme : DefaultTheme;
  return (
    <NavTheme value={{ ...nav, colors: { ...nav.colors, background: t.bg, card: t.bg, text: t.ink, border: t.line, primary: t.blue } }}>
      <StatusBar style={t.dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: t.bg } }}>
        {/* Без входа закрытые экраны ведут на «Вход», после входа «Вход» ведёт во вкладки (иначе Router выбирает первый доступный экран). */}
        <Stack.Protected guard={!session} redirectTo="(tabs)">
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={!!session} redirectTo="login">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="program/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="quiz" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="coins" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="pro" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="plan" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="web" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="yuni" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="mocks/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="mocks/run" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="mocks/result" options={{ animation: "fade" }} />
          <Stack.Screen name="mocks/history" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="event/[id]" options={{ animation: "slide_from_bottom" }} />
        </Stack.Protected>
        <Stack.Screen name="auth" />
      </Stack>
    </NavTheme>
  );
}

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <AuthProvider>
          <Root />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
