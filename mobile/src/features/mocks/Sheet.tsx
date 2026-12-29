import { useEffect, useState, type ReactNode } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "./glyphs";
import { tr } from "~/i18n";

/** Системная «Назад» сначала закрывает верхнее окно (обработчики вызываются с последнего). */
function useBackClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);
}

/** Плавное появление и исчезновение: держим окно на экране, пока оно уезжает. */
function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const p = useSharedValue(0);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open) {
      p.value = withSpring(1, { damping: 22, stiffness: 210, mass: 0.9 });
      return;
    }
    p.value = withTiming(0, { duration: 220, easing: Easing.in(Easing.quad) });
    const id = setTimeout(() => setMounted(false), 240);
    return () => clearTimeout(id);
  }, [open, p]);
  return { mounted, p };
}

/** Нижний лист поверх экрана: подложка затемняется, лист выезжает снизу пружиной. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { mounted, p } = usePresence(open);
  useBackClose(open, onClose);
  const back = useAnimatedStyle(() => ({ opacity: p.value }));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - Math.min(1, p.value)) * height * 0.6 }] }));
  if (!mounted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]} pointerEvents={open ? "auto" : "none"}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(6,10,30,0.55)" }, back]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      <Animated.View style={[styles.panel, { backgroundColor: t.surface, borderColor: t.line, maxHeight: height * 0.88, paddingBottom: Math.max(ins.bottom, 12) + 8 }, panel]}>
        <View style={[styles.handle, { backgroundColor: t.line2 }]} />
        {title ? (
          <View style={styles.head}>
            <Txt v="h3" style={{ flex: 1 }}>{title}</Txt>
            <Press onPress={onClose} haptic="select" style={[styles.x, { backgroundColor: t.fill }]} accessibilityLabel="Закрыть">
              <Glyph name="close" size={18} color={t.muted} />
            </Press>
          </View>
        ) : null}
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 6, gap: 14 }} showsVerticalScrollIndicator={false} bounces={false}>
          {children}
        </ScrollView>
        {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>{footer}</View> : null}
      </Animated.View>
    </View>
  );
}

export type DialogAction = { label: string; onPress: () => void; kind?: "primary" | "ghost" | "danger" };

/** Окно-вопрос посередине экрана: заголовок, пояснение и до трёх действий. */
export function Dialog({ open, onClose, title, text, actions, tone = "info", icon }: { open: boolean; onClose: () => void; title: string; text?: string; actions: DialogAction[]; tone?: "info" | "warn"; icon?: GlyphName }) {
  const { t } = useTheme();
  const { mounted, p } = usePresence(open);
  useBackClose(open, onClose);
  const back = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value) }));
  const card = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value), transform: [{ scale: 0.92 + 0.08 * p.value }] }));
  if (!mounted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 60, alignItems: "center", justifyContent: "center", padding: 24 }]} pointerEvents={open ? "auto" : "none"}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(6,10,30,0.6)" }, back]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      <Animated.View style={[styles.dialog, { backgroundColor: t.surface, borderColor: t.line }, card]} accessibilityRole="alert">
        <View style={[styles.badge, { backgroundColor: tone === "warn" ? t.warnBg : t.infoBg }]}>
          <Glyph name={icon ?? (tone === "warn" ? "flag" : "checkCircle")} size={24} color={tone === "warn" ? t.warn : t.accent} />
        </View>
        <Txt v="h3" style={{ textAlign: "center" }}>{title}</Txt>
        {text ? <Txt color="muted" style={{ textAlign: "center" }}>{text}</Txt> : null}
        <View style={{ alignSelf: "stretch", gap: 10, marginTop: 6 }}>
          {actions.map((a) => (
            <DialogButton key={a.label} a={a} />
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

function DialogButton({ a }: { a: DialogAction }) {
  const { t } = useTheme();
  const kind = a.kind ?? "ghost";
  const bg = kind === "primary" ? t.cta[1] : kind === "danger" ? t.badBg : t.fill;
  const fg = kind === "primary" ? t.onCta : kind === "danger" ? t.bad : t.ink;
  return (
    <Press onPress={a.onPress} haptic={kind === "primary" ? "medium" : "light"} style={[styles.dBtn, { backgroundColor: bg, borderColor: kind === "ghost" ? t.line2 : "transparent" }]}>
      <Txt v="title" style={{ color: fg }}>{a.label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  panel: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingTop: 10, shadowColor: "#050a24", shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: -6 }, elevation: 24 },
  handle: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
  x: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  dialog: { width: "100%", maxWidth: 400, borderRadius: 28, borderWidth: 1, padding: 22, alignItems: "center", gap: 10, elevation: 24, shadowColor: "#050a24", shadowOpacity: 0.4, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  dBtn: { minHeight: 50, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
});
