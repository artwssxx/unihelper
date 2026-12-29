import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { ru } from "@/lib/i18n/ru";
import type { Major } from "@/lib/types";
import { useTheme } from "~/theme/ThemeProvider";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { QIcon } from "./icons";
import { Ask, Field, Option, Pill, Problem, Rise } from "./kit";
import { MAJORS, MAX_MAJORS, profileMajors } from "./model";
import type { StepProps } from "./steps";
import { tr } from "~/i18n";

// Направления — как MajorPicker сайта: несколько из списка (первое — основное), своё направление и минор по желанию.

export function MajorsStep({ p, set }: StepProps) {
  const { t } = useTheme();
  const chosen = profileMajors(p);
  const [warn, setWarn] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const say = (text: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    setWarn(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setWarn(null), 2600);
  };
  const toggle = (m: Major) => {
    const on = chosen.includes(m);
    if (on && chosen.length === 1) return say("Одно направление обязательно — выбери другое, потом сними это.");
    if (!on && chosen.length >= MAX_MAJORS) return say(`Можно выбрать до ${MAX_MAJORS} направлений.`);
    const next = on ? chosen.filter((x) => x !== m) : [...chosen, m];
    set({ major: next[0], majors: next });
  };
  const makeMain = (m: Major) => set({ major: m, majors: [m, ...chosen.filter((x) => x !== m)] });
  const [more, setMore] = useState(Boolean(p.majorOther || p.minor));
  const minor = (p.minor ?? "").trim().toLowerCase();
  const hints = MAJORS.map((m) => ru.majors[m]).filter((l) => l.toLowerCase() !== minor && (!minor || l.toLowerCase().includes(minor)));

  return (
    <View style={{ gap: 22 }}>
      <Ask section="Цели" a="Какие " em="направления" b=" тебе интересны?" hint="Можно несколько — первое станет основным. Минор и своё направление — по желанию." />
      <Rise i={3} style={{ gap: 10 }}>
        {MAJORS.map((m) => {
          const idx = chosen.indexOf(m);
          return (
            <Option
              key={m}
              multi
              on={idx >= 0}
              title={ru.majors[m]}
              label={idx === 0 ? `${ru.majors[m]}, основное` : ru.majors[m]}
              onPress={() => toggle(m)}
              right={idx === 0 ? <Main /> : idx > 0 ? <Num n={idx + 1} /> : null}
            />
          );
        })}
        {warn ? <Problem text={warn} /> : <Txt v="small" color="faint">{`Можно выбрать до ${MAX_MAJORS} — подбор покажет программы по всем. Основное — первое выбранное.`}</Txt>}
      </Rise>
      {chosen.length > 1 && (
        <Animated.View entering={FadeInDown.duration(300)} style={{ gap: 8 }}>
          <Txt v="small" color="muted">Сделать основным:</Txt>
          <View style={styles.wrap}>
            {chosen.slice(1).map((m) => <Pill key={m} small label={ru.majors[m]} a11y={`Сделать основным: ${ru.majors[m]}`} onPress={() => makeMain(m)} />)}
          </View>
        </Animated.View>
      )}
      <Rise i={4} style={{ gap: 14 }}>
        <Expander open={more} onToggle={() => setMore(!more)} title="Своё направление или минор" />
        {more && (
          <Animated.View entering={FadeInDown.duration(320)} style={{ gap: 14 }}>
            <Field
              label="Своё направление (если нет в списке)"
              maxLength={60}
              placeholder={tr("Например: кибербезопасность")}
              value={p.majorOther ?? ""}
              onChangeText={(v) => set({ majorOther: v || undefined })}
            />
            <Field
              label="Минор (по желанию)"
              maxLength={60}
              placeholder={tr("Например: экономика")}
              value={p.minor ?? ""}
              onChangeText={(v) => set({ minor: v || undefined })}
            />
            {hints.length > 0 && (
              <View style={styles.wrap}>
                {hints.map((l) => <Pill key={l} small label={l} a11y={`Минор: ${l}`} onPress={() => set({ minor: l })} />)}
              </View>
            )}
          </Animated.View>
        )}
        <View style={{ height: 1, backgroundColor: t.line }} />
      </Rise>
    </View>
  );
}

function Main() {
  const { t } = useTheme();
  return (
    <LinearGradient colors={t.cta} style={styles.badge}>
      <Txt v="tiny" color="onCta">основное</Txt>
    </LinearGradient>
  );
}

function Num({ n }: { n: number }) {
  const { t } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: t.fill, borderWidth: 1, borderColor: t.line2 }]}>
      <Txt v="tiny" color="muted">{n}</Txt>
    </View>
  );
}

function Expander({ open, onToggle, title }: { open: boolean; onToggle: () => void; title: string }) {
  const { t } = useTheme();
  const r = useSharedValue(open ? 180 : 0);
  useEffect(() => { r.value = withTiming(open ? 180 : 0, { duration: 220 }); }, [open, r]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Press
      onPress={onToggle}
      haptic="select"
      scale={0.98}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={title}
      style={[styles.expander, { borderTopColor: t.line }]}
    >
      <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
      <Animated.View style={a}><QIcon name="down" size={20} color={t.accent} /></Animated.View>
    </Press>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, minWidth: 24, alignItems: "center", overflow: "hidden" },
  expander: { flexDirection: "row", alignItems: "center", minHeight: 52, borderTopWidth: 1, paddingTop: 4 },
});
