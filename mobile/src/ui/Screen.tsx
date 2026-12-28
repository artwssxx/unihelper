import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Sky } from "./Sky";

/** Экран вкладки: небо на фоне, прокрутка, обновление свайпом вниз (с вибрацией), запас снизу под панель. */
export function Screen({ children, onRefresh, refreshing = false, pad = true }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean; pad?: boolean }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        contentContainerStyle={{ paddingTop: ins.top + 14, paddingBottom: ins.bottom + 110, paddingHorizontal: pad ? 18 : 0, gap: 16 }}
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); onRefresh(); }}
            tintColor={t.accent}
            colors={[t.blue]}
            progressBackgroundColor={t.surface}
          />
        ) : undefined}
      >
        {children}
      </ScrollView>
    </View>
  );
}
