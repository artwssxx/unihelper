import { router, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { AIcon } from "~/features/applications/icons";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { useNotifications } from "./store";

/**
 * Колокольчик со счётчиком непрочитанного — как в шапке сайта. Опрашивает сервер раз в минуту, пока приложение
 * на экране; пришло новое — колокольчик качнётся. Нажатие — экран уведомлений. Размер — как у кнопок шапки (44).
 */
export function NotificationBell({ size = 44, style, onDark }: { size?: number; style?: StyleProp<ViewStyle>; onDark?: boolean }) {
  const { t } = useTheme();
  const { unread } = useNotifications();
  const swing = useSharedValue(0);
  const last = useRef(unread);
  useEffect(() => {
    if (unread > last.current) {
      swing.set(withSequence(withTiming(-16, { duration: 90 }), withTiming(14, { duration: 120 }), withTiming(-9, { duration: 110 }), withTiming(5, { duration: 100 }), withSpring(0, { damping: 8 })));
    }
    last.current = unread;
  }, [unread, swing]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  const label = unread ? trf("Уведомления: новых #", unread) : tr("Уведомления");
  const badge = unread > 99 ? "99+" : String(unread);
  return (
    <Press
      onPress={() => router.push("/notifications" as Href)}
      haptic="select"
      scale={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        onDark ? { backgroundColor: "rgba(8,14,40,0.48)", borderColor: "rgba(255,255,255,0.18)" } : { backgroundColor: t.surface, borderColor: t.line2 },
        style,
      ]}
    >
      <Animated.View style={[styles.pivot, a]}>
        <AIcon name="bell" size={Math.round(size * 0.47)} color={onDark ? "#ffffff" : t.ink} />
      </Animated.View>
      {unread > 0 && (
        <Animated.View key={badge} entering={ZoomIn.springify().damping(12)} style={[styles.badge, { borderColor: onDark ? "transparent" : t.surface, minWidth: badge.length > 1 ? 22 : 20 }]}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: t.acc, borderRadius: 11 }]} />
          <Txt v="tiny" style={styles.badgeText}>{badge}</Txt>
        </Animated.View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center", borderWidth: 1 },
  pivot: { transformOrigin: "50% 15%" },
  badge: { position: "absolute", top: -3, right: -3, height: 20, borderRadius: 11, borderWidth: 2, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  badgeText: { color: "#ffffff", fontSize: 10.5, lineHeight: 13 },
});
