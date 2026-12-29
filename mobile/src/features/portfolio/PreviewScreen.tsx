import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TEMPLATES } from "@/lib/portfolio";
import { templateLocked } from "@/lib/portfolioKit";
import { tr } from "~/i18n";
import { SITE } from "~/lib/config";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { Glyph } from "./glyphs";
import { goBack, RoundBtn, Sheet } from "./kit";
import { PortfolioPage } from "./PageView";
import { ProLockCard } from "./ProLock";
import { updatePortfolio, usePortfolio } from "./store";
import { PAGE_THEMES, themeOf } from "./themes";

const open = (url: string) => { WebBrowser.openBrowserAsync(url).catch(() => {}); };

// Предпросмотр страницы на весь экран — как её увидят по ссылке (/p/<адрес>), с переключением шаблона снизу.
export function PortfolioPreview() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { snap, pf, access, published, changed } = usePortfolio();
  const [lock, setLock] = useState(false);

  if (!snap || !pf) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <View style={{ paddingTop: ins.top + 70, paddingHorizontal: 24, gap: 14 }}>
          <Skeleton h={220} r={24} />
          <Skeleton w="40%" h={14} />
          <Skeleton w="90%" />
          <Skeleton w="75%" />
        </View>
        <View style={[styles.top, { top: ins.top + 8 }]}><RoundBtn glyph="back" label="Назад" onPress={goBack} /></View>
      </View>
    );
  }

  const th = themeOf(snap);
  const darkTop = !th.lightHero;
  return (
    <View style={{ flex: 1, backgroundColor: th.page }}>
      <StatusBar style={th.lightHero ? "dark" : "light"} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <Animated.View key={`${snap.template}-${snap.accent}-${snap.font}`} entering={FadeIn.duration(260)}>
          <PortfolioPage s={snap} onOpen={open} onBadge={() => open(SITE)} topInset={ins.top + 44} bottomInset={ins.bottom + 96} />
        </Animated.View>
      </ScrollView>

      <View style={[styles.top, { top: ins.top + 8 }]} pointerEvents="box-none">
        <RoundBtn glyph="back" label="Назад" onPress={goBack} onDark={darkTop} />
        <View style={[styles.badge, { backgroundColor: darkTop ? "rgba(10,14,28,0.42)" : "rgba(255,255,255,0.9)", borderColor: darkTop ? "rgba(255,255,255,0.22)" : "rgba(17,24,52,0.1)" }]}>
          <Glyph name="eye" size={14} color={darkTop ? "#fff" : "#111834"} width={2.2} />
          <Txt v="tiny" style={{ color: darkTop ? "#fff" : "#111834" }}>{!published ? "Предпросмотр · черновик" : changed ? "Предпросмотр · есть неопубликованные правки" : "Предпросмотр"}</Txt>
        </View>
        {published ? (
          <RoundBtn glyph="share" label="Поделиться" onPress={() => Share.share({ message: `${tr("Моё портфолио")}\n${published.url}` }).catch(() => {})} onDark={darkTop} />
        ) : <View style={{ width: 44 }} />}
      </View>

      <Animated.View entering={FadeInDown.delay(120).duration(420)} style={[styles.dock, { bottom: ins.bottom + 14, backgroundColor: t.dark ? "rgba(18,29,75,0.96)" : "rgba(255,255,255,0.97)", borderColor: t.line2 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dockRow}>
          {TEMPLATES.map((tp) => {
            const locked = templateLocked(tp.id, access.templates);
            const on = pf.template === tp.id;
            const pt = PAGE_THEMES[tp.id];
            const c = pt.hero(snap.accent);
            return (
              <Press
                key={tp.id}
                onPress={() => (locked ? setLock(true) : updatePortfolio({ template: tp.id }))}
                haptic="select"
                scale={0.92}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={locked ? `${tp.label}: шаблон доступен в Pro` : tp.label}
                style={[styles.chip, { backgroundColor: on ? t.blue : "transparent", borderColor: on ? t.blue : t.line2 }]}
              >
                <View style={[styles.dot, { backgroundColor: c[0], borderColor: c[1] === c[0] ? pt.line : c[1] }]}>
                  {locked && <Glyph name="lock" size={10} color={tp.id === "minimal" ? "#111834" : "#fff"} width={2.6} />}
                </View>
                <Txt v="tiny" style={{ color: on ? "#fff" : t.ink }}>{tp.label}</Txt>
              </Press>
            );
          })}
        </ScrollView>
      </Animated.View>

      <Sheet open={lock} onClose={() => setLock(false)} title="Шаблон в Pro">
        <ProLockCard onUnlocked={() => setLock(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: "absolute", left: 14, right: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  badge: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, minHeight: 32 },
  dock: { position: "absolute", left: 14, right: 14, borderRadius: 22, borderWidth: 1, paddingVertical: 8, shadowColor: "#0a1238", shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  dockRow: { paddingHorizontal: 8, gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
