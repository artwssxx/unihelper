import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { FitResult, Program } from "@/lib/types";
import { countryName } from "@/lib/countries";
import { toggleMine, useData } from "~/lib/data";
import { ADMISSION, FUNDING, admissionTone, fundingTone } from "~/lib/fit";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "./Press";
import { Txt } from "./Txt";

const mono = (s: string) => s.replace(/\(.*?\)/g, "").split(/[\s-]+/).filter((w) => /^[A-ZА-ЯЁ]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || s.slice(0, 2).toUpperCase();
const TONES: [string, string][] = [["#4b6dff", "#3046c9"], ["#f58a52", "#c4532a"], ["#24357c", "#131d4a"], ["#3fae7a", "#22714d"], ["#8c6bff", "#5a3fd1"]];
const toneOf = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];

/** Карточка программы: монограмма вуза, две отдельные метки (поступление и финансирование) и звёздочка «в мой список». */
export function ProgramRow({ program, fit }: { program: Program; fit: FitResult }) {
  const { t } = useTheme();
  const { me } = useData();
  const on = (me?.data.myPrograms ?? []).includes(program.id);
  const a = admissionTone(fit.admission.label, t), f = fundingTone(fit.funding.label, t);
  const s = useSharedValue(1);
  const star = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const toggle = async () => {
    s.value = withSequence(withTiming(1.35, { duration: 110 }), withSpring(1, { damping: 8, stiffness: 260 }));
    Haptics.impactAsync(on ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const r = await toggleMine(program.id);
    if (r === "limit") Alert.alert("Список заполнен", "В бесплатном тарифе в «Моём списке» до 3 программ. В Pro — без лимита.", [
      { text: "Понятно", style: "cancel" }, { text: "Про Pro", onPress: () => router.push("/pro") },
    ]);
    else if (r === "error") Alert.alert("Не сохранилось", "Проверь интернет и попробуй ещё раз.");
  };
  return (
    <Press onPress={() => router.push({ pathname: "/program/[id]", params: { id: program.id } })} scale={0.98}>
      <View style={[styles.card, { backgroundColor: t.surface, borderColor: on ? t.acc : t.line }, !t.dark && styles.dayShadow]}>
        <LinearGradient colors={toneOf(program.university)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.mono}>
          <Txt v="title" color="white">{mono(program.university)}</Txt>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.75)", fontSize: 10 }}>{program.country}</Txt>
        </LinearGradient>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt v="title" numberOfLines={2}>{program.university}</Txt>
          <Txt v="small" color="muted" numberOfLines={1}>{program.name} · {countryName(program.country) || program.country}</Txt>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Mark label="Поступление" value={ADMISSION[fit.admission.label]} fg={a.fg} bg={a.bg} />
            <Mark label="Финансирование" value={FUNDING[fit.funding.label]} fg={f.fg} bg={f.bg} />
          </View>
        </View>
        <Press onPress={toggle} haptic={false} hitSlop={8} style={styles.star} accessibilityLabel={on ? "Убрать из моего списка" : "Добавить в мой список"}>
          <Animated.View style={star}>
            <Svg width={24} height={24} viewBox="0 0 24 24">
              <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill={on ? t.acc : "none"} stroke={on ? t.acc : t.faint} strokeWidth={1.8} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </Press>
      </View>
    </Press>
  );
}

function Mark({ label, value, fg, bg }: { label: string; value: string; fg: string; bg: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Txt v="tiny" color="faint">{label}:</Txt>
      <View style={[styles.val, { backgroundColor: bg }]}><Txt v="tiny" style={{ color: fg }}>{value}</Txt></View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 22, borderWidth: 1, padding: 14 },
  dayShadow: { shadowColor: "#1e2d64", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  mono: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  star: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -8, marginRight: -8 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  val: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
});
