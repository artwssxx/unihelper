import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { XIcon } from "./icons";
import { tr } from "~/i18n";

/**
 * Лист снизу: выезжает пружиной поверх затемнения, закрывается кнопкой, тапом по фону и «Назад».
 * open=false — сначала уезжает, потом пропадает.
 */
export function Sheet({ open, onClose, title, children, scroll = true }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; scroll?: boolean }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(open);
  const y = useSharedValue(height);
  const dim = useSharedValue(0);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open) {
      y.value = withSpring(0, { damping: 20, stiffness: 190, mass: 0.9 });
      dim.value = withTiming(1, { duration: 220 });
      return;
    }
    y.value = withTiming(height, { duration: 230, easing: Easing.in(Easing.cubic) });
    dim.value = withTiming(0, { duration: 230 });
    const id = setTimeout(() => setShown(false), 240);
    return () => clearTimeout(id);
  }, [open, height, y, dim]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const back = useAnimatedStyle(() => ({ opacity: dim.value }));
  if (!shown) return null;
  const body = (
    <View style={{ paddingHorizontal: 20, paddingBottom: ins.bottom + 20, gap: 16 }}>
      {children}
    </View>
  );
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, back]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.bottom} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { backgroundColor: t.surface, borderColor: t.line, maxHeight: height - ins.top - 24 }, sheet]}>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          <View style={styles.head}>
            <Txt v="h3" style={{ flex: 1 }}>{title ?? ""}</Txt>
            <Press onPress={onClose} haptic="select" style={[styles.close, { backgroundColor: t.fill }]} accessibilityLabel="Закрыть">
              <XIcon name="close" size={18} color={t.muted} />
            </Press>
          </View>
          {scroll ? <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>{body}</ScrollView> : body}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: "rgba(5,9,28,0.62)" },
  bottom: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, overflow: "hidden", flexShrink: 1 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginTop: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
