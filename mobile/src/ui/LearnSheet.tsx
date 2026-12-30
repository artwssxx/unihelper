import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { S, go, type Section } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { Icon } from "./Icon";
import { Press } from "./Press";
import { Txt } from "./Txt";
import { tr } from "~/i18n";

const BIG: { s: Section; img: number; tone: "blue" | "navy" }[] = [
  { s: S.mocks, img: require("../../assets/renders/plane.webp"), tone: "blue" },
  { s: S.yuni, img: require("../../assets/renders/fox.webp"), tone: "navy" },
];
const SMALL: Section[] = [S.lessons, S.flash, S.speaking, S.interview, S.essays, S.review, S.notes, S.timer];

/** Лист «Учиться» из центральной кнопки: выезжает пружиной, плитки появляются по очереди. */
export function LearnSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(open);
  const y = useSharedValue(height);
  const fade = useSharedValue(0);
  useEffect(() => {
    if (open) {
      setShown(true); // eslint-disable-line react-hooks/set-state-in-effect -- лист должен смонтироваться до анимации появления
      fade.value = withTiming(1, { duration: 220 });
      y.value = withSpring(0, { damping: 20, stiffness: 190, mass: 0.9 });
    } else if (shown) {
      fade.value = withTiming(0, { duration: 200 });
      y.value = withTiming(height, { duration: 240 }, (done) => { if (done) runOnJS(setShown)(false); });
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = useAnimatedStyle(() => ({ opacity: fade.value }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const pick = (s: Section) => { onClose(); setTimeout(() => go(s), 160); };
  if (!shown) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent onRequestClose={onClose} animationType="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,8,28,0.62)" }, back]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
      </Animated.View>
      <Animated.View style={[styles.sheet, { backgroundColor: t.bg, borderColor: t.line2, paddingBottom: ins.bottom + 96 }, sheet]}>
        <View style={[styles.grip, { backgroundColor: t.line2 }]} />
        <Txt v="eyebrow">Учиться</Txt>
        <Txt v="h2" style={{ marginTop: 4 }}>Чем займёмся <Txt v="h2" serif style={{ color: t.acc }}>сегодня?</Txt></Txt>
        <View style={styles.bigRow}>
          {BIG.map((b, i) => (
            <Animated.View key={b.s.key} entering={open ? FadeInDown.delay(60 + i * 60).springify().damping(16) : undefined} style={{ flex: 1 }}>
              <Press onPress={() => pick(b.s)} haptic="medium" style={styles.bigWrap}>
                <LinearGradient colors={b.tone === "blue" ? t.cardBlue : t.navy} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.big}>
                  <View style={styles.rim} />
                  <Image source={b.img} style={styles.bigImg} contentFit="contain" />
                  <Txt v="h3" color="white">{b.s.title}</Txt>
                  <Txt v="tiny" style={{ color: "rgba(255,255,255,0.78)", marginTop: 2 }}>{b.s.sub}</Txt>
                </LinearGradient>
              </Press>
            </Animated.View>
          ))}
        </View>
        <View style={styles.grid}>
          {SMALL.map((s, i) => (
            <Animated.View key={s.key} entering={open ? FadeInDown.delay(150 + i * 45).springify().damping(16) : undefined} style={styles.cell}>
              <Press onPress={() => pick(s)} style={[styles.small, { backgroundColor: t.surface, borderColor: t.line }]}>
                <View style={[styles.ico, { backgroundColor: t.infoBg }]}><Icon name={s.icon} size={20} color={t.accent} /></View>
                <View style={{ flex: 1 }}>
                  <Txt v="title" numberOfLines={2} style={{ fontSize: 14.5, lineHeight: 18 }}>{s.title}</Txt>
                  <Txt v="tiny" color="faint" numberOfLines={2}>{s.sub}</Txt>
                </View>
              </Press>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: 32, borderTopRightRadius: 32, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 18, paddingTop: 10 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 14 },
  bigRow: { flexDirection: "row", gap: 12, marginTop: 16 },
  bigWrap: { borderRadius: 24, shadowColor: "#0a1238", shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  big: { borderRadius: 24, padding: 16, paddingTop: 92, overflow: "hidden", minHeight: 168 },
  bigImg: { position: "absolute", right: -6, top: -4, width: 112, height: 104 },
  rim: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.2)" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  cell: { width: "48.5%" },
  small: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, padding: 12, minHeight: 68 },
  ico: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
