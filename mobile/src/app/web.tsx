import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { AndroidWebViewProps, IOSWebViewProps, WebViewNavigation, WebViewProgressEvent } from "react-native-webview/lib/WebViewTypes";
import type { ComponentType, Ref } from "react";

import { SITE } from "~/lib/config";
import { api, refresh } from "~/lib/data";
import { refreshCoins } from "~/lib/coins";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { getLang } from "~/i18n";

// Типы react-native-webview (класс с параметром типа) не сходятся с React 19 — даём компоненту явный тип свойств.
const WebViewC = WebView as unknown as ComponentType<AndroidWebViewProps & Pick<IOSWebViewProps, "allowsInlineMediaPlayback" | "mediaCapturePermissionGrantType" | "allowsBackForwardNavigationGestures"> & { ref?: Ref<WebView> }>;

// Разделы сайта, которые пока не переписаны нативно, — внутри приложения: своя шапка, сайт без шапки и панели (?uh_app=1).
// Первый раз за запуск встроенный браузер получает СВОЮ сессию через одноразовый ключ (/app-embed), дальше она уже есть.
let embedReady = false;
const HOST = new URL(SITE).host;

export default function Web() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { path = "/dashboard", title = "UniHelper" } = useLocalSearchParams<{ path?: string; title?: string }>();
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const web = useRef<WebView>(null);
  const prog = useSharedValue(0);
  const bar = useAnimatedStyle(() => ({ width: `${prog.value * 100}%`, opacity: prog.value >= 1 ? 0 : 1 }));
  const target = path.startsWith("/") ? path : `/${path}`;

  useEffect(() => {
    let off = false;
    (async () => {
      const sep = target.includes("?") ? "&" : "?";
      if (embedReady) return setUri(`${SITE}${target}${sep}uh_app=1`);
      const r = await api("/api/auth/app-session", { method: "POST" }).catch(() => null);
      const j = r?.ok ? ((await r.json()) as { tokenHash?: string }) : null;
      if (off) return;
      if (!j?.tokenHash) return setFailed(true);
      embedReady = true;
      setUri(`${SITE}/app-embed?token_hash=${encodeURIComponent(j.tokenHash)}&next=${encodeURIComponent(target)}&uh_app=1`);
    })();
    return () => { off = true; };
  }, [target]);

  // Тема и язык приложения — до загрузки страницы; согласие на аналитику не спрашиваем внутри приложения.
  const inject = `try{localStorage.setItem('uh-theme','${t.dark ? "dark" : "light"}');localStorage.setItem('uh-lang','${getLang()}');if(!localStorage.getItem('uh-consent'))localStorage.setItem('uh-consent','denied');sessionStorage.setItem('uh-app','1');document.documentElement.dataset.app='1';${Platform.OS === "ios" ? "sessionStorage.setItem('uh-app-os','ios');document.documentElement.dataset.appOs='ios';" : ""}}catch(e){}true;`;

  const leaving = (req: WebViewNavigation) => {
    try {
      const u = new URL(req.url);
      if (u.protocol === "about:" || u.protocol === "data:" || u.protocol === "blob:") return true;
      if (u.host === HOST) return true;
      WebBrowser.openBrowserAsync(req.url).catch(() => {});
      return false;
    } catch {
      return true;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.head, { paddingTop: ins.top + 6, borderBottomColor: t.line, backgroundColor: t.bg }]}>
        <Press onPress={() => { refresh(); refreshCoins(); router.back(); }} haptic="select" style={styles.back} accessibilityLabel="Назад">
          <Icon name="back" size={22} color={t.accent} />
        </Press>
        <Txt v="title" numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>{title}</Txt>
        <Press onPress={() => web.current?.reload()} haptic="select" style={styles.back} accessibilityLabel="Обновить">
          <Icon name="refresh" size={20} color={t.faint} />
        </Press>
      </View>
      <Animated.View style={[styles.bar, { backgroundColor: t.blue }, bar]} />
      {failed ? (
        <View style={styles.center}><Txt color="muted" style={{ textAlign: "center" }}>Не получилось открыть раздел. Проверь интернет и попробуй ещё раз.</Txt></View>
      ) : uri ? (
        <WebViewC
          ref={web}
          source={{ uri }}
          style={{ flex: 1, backgroundColor: t.bg }}
          injectedJavaScriptBeforeContentLoaded={inject}
          onLoadProgress={(e: WebViewProgressEvent) => { prog.value = withTiming(e.nativeEvent.progress, { duration: 200 }); }}
          onShouldStartLoadWithRequest={leaving}
          setSupportMultipleWindows={false}
          mediaPlaybackRequiresUserAction={false}
          // iOS: звук без полноэкранного плеера, микрофон для Speaking/интервью без второго системного вопроса, свайп «назад» по истории.
          allowsInlineMediaPlayback
          mediaCapturePermissionGrantType="grant"
          allowsBackForwardNavigationGestures
          onError={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: 1 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  bar: { height: 2 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
});
