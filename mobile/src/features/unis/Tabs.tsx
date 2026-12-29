import { LinearGradient } from "expo-linear-gradient";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon, type IconName } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";

export type UniTab = "match" | "mine" | "custom" | "world";
export type TabItem = { key: UniTab; label: string; count: string; icon: IconName };

/** Вкладки раздела «Вузы»: Подбор / Мой список / Свои вузы / Все вузы мира. Выбранная — эмалью, ряд прокручивается вбок. */
export function UniTabs({ items, value, onChange }: { items: TabItem[]; value: UniTab; onChange: (k: UniTab) => void }) {
  const { t } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
      {items.map((it) => {
        const on = it.key === value;
        const body = (
          <>
            <Icon name={it.icon} size={17} color={on ? "#fff" : t.muted} />
            <Txt v="small" style={{ color: on ? "#fff" : t.ink }}>{it.label}</Txt>
            <View style={[styles.count, { backgroundColor: on ? "rgba(255,255,255,0.18)" : t.fill }]}>
              <Txt v="tiny" style={{ color: on ? "#fff" : t.faint }}>{it.count}</Txt>
            </View>
          </>
        );
        return (
          <Press key={it.key} onPress={() => onChange(it.key)} haptic="select" scale={0.96} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            {on ? (
              <LinearGradient colors={t.dark ? t.cardBlue : t.navy} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.pill, styles.onShadow]}>
                <View style={styles.rim} />
                {body}
              </LinearGradient>
            ) : (
              <View style={[styles.pill, { backgroundColor: t.surface, borderColor: t.line, borderWidth: 1 }]}>{body}</View>
            )}
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, paddingLeft: 12, paddingRight: 8, minHeight: 46, overflow: "hidden" },
  onShadow: { shadowColor: "#0a1238", shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.22)" },
  count: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, minWidth: 24, alignItems: "center" },
});
