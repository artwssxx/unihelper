import "~/lib/intlShim";
import { InstrumentSerif_400Regular_Italic } from "@expo-google-fonts/instrument-serif";
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold, useFonts } from "@expo-google-fonts/manrope";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavTheme, usePathname, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider, useAuth } from "~/lib/auth";
import { clearData, loadCache, refresh } from "~/lib/data";
import { syncNoticeTask } from "~/lib/noticeTask"; // объявляет фоновую задачу уведомлений при загрузке
import { installReporting, report, setReportScreen } from "~/lib/report";
import { setAnalyticsContext, trackScreen } from "~/lib/analytics";
import { langReady, tr, useLang } from "~/i18n";
import { ThemeProvider, useTheme } from "~/theme/ThemeProvider";
import { ErrorScreen } from "~/ui/ErrorScreen";
import { OfflineBanner } from "~/ui/OfflineBanner";
import { ToastHost } from "~/ui/Toast";

SplashScreen.preventAutoHideAsync().catch(() => {});
installReporting();

function Root() {
  const { t } = useTheme();
  const { session, ready } = useAuth();
  const path = usePathname();
  useEffect(() => { setReportScreen(path); if (session) void trackScreen(path); }, [path, session]);
  const [fonts] = useFonts({ Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold, InstrumentSerif_400Regular_Italic });
  // Язык: ждём выбор ученика с телефона до первого кадра (иначе первый экран нарисуется на языке телефона).
  // При смене языка экраны рисуются заново (key): React Compiler кеширует tr("…") в разметке, и без этого
  // открытые экраны остались бы на прошлом языке. Состояние навигации хранит контейнер — открытые экраны остаются.
  const lang = useLang();
  const [langLoaded, setLangLoaded] = useState(false);
  useEffect(() => { langReady.finally(() => setLangLoaded(true)); }, []);
  useEffect(() => { setAnalyticsContext({ theme: t.dark ? "dark" : "light", lang }); }, [t.dark, lang]);
  useEffect(() => {
    if (!ready) return;
    if (session) loadCache().then(refresh);
    else clearData();
    void syncNoticeTask(Boolean(session));
  }, [ready, session]);
  useEffect(() => { if (fonts && ready && langLoaded) SplashScreen.hideAsync().catch(() => {}); }, [fonts, ready, langLoaded]);
  if (!fonts || !ready || !langLoaded) return null;
  const nav = t.dark ? DarkTheme : DefaultTheme;
  return (
    <NavTheme value={{ ...nav, colors: { ...nav.colors, background: t.bg, card: t.bg, text: t.ink, border: t.line, primary: t.blue } }}>
      <StatusBar style={t.dark ? "light" : "dark"} />
      <Stack key={lang} unstable_screenErrorBoundary={ErrorScreen} screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: t.bg } }}>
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
          <Stack.Screen name="calculator" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="yuni" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="mocks/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="mocks/run" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="mocks/result" options={{ animation: "fade" }} />
          <Stack.Screen name="mocks/history" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="mocks/writing" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="mocks/speaking" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="mocks/report" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="mocks/full" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="interview" options={{ animation: "slide_from_bottom", gestureEnabled: false }} />
          <Stack.Screen name="event/[id]" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="diary" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="lessons/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="lessons/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="lessons/notes" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="essays/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="essays/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="essays/practice" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="apply/[id]" options={{ animation: "slide_from_bottom", gestureEnabled: false }} />
          <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="support" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="activities/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="activities/[id]" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="app-review" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="profile" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="profile/grades" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="profile/languages" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="profile/connect" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="profile/join" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="parent/index" options={{ animation: "fade" }} />
          <Stack.Screen name="parent/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="unis/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="unis/uni" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="unis/add" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="compare" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="portfolio/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="portfolio/preview" options={{ animation: "fade_from_bottom" }} />
          <Stack.Screen name="flashcards" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="flashcards/[deck]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="review" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="community/index" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="community/chat/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="community/member/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="community/project/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="community/org/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="community/card" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="community/new-post" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="community/new-org" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="community/friends" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="timer" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="career" options={{ animation: "slide_from_right" }} />
        </Stack.Protected>
        <Stack.Screen name="auth" />
        <Stack.Screen name="e/[id]" options={{ animation: "none" }} />
        <Stack.Screen name="join/[code]" options={{ animation: "none" }} />
        <Stack.Screen name="f/[code]" options={{ animation: "none" }} />
      </Stack>
      {session && <OfflineBanner />}
      {Platform.OS === "ios" && <ToastHost />}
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

/** Ошибка выше экранов (в оформлении или входе): без темы и шрифтов — простой экран и отчёт. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { report(error, true); }, [error]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: "#0b1433" }}>
      <Text style={{ color: "#eef1fa", fontSize: 22, fontWeight: "800", textAlign: "center" }}>{tr("Что-то пошло не так")}</Text>
      <Text style={{ color: "#a9b2ca", fontSize: 15, textAlign: "center", marginTop: 8 }}>{tr("Мы получили отчёт об ошибке. Попробуй открыть приложение ещё раз.")}</Text>
      <Pressable onPress={retry} style={{ marginTop: 22, backgroundColor: "#3f5de9", borderRadius: 16, paddingHorizontal: 24, paddingVertical: 14 }}>
        <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>{tr("Попробовать снова")}</Text>
      </Pressable>
    </View>
  );
}
