import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { AIcon } from "./icons";
import { OrgText, StatusPill } from "./kit";

// Заявка отправлена: галочка в расходящихся кольцах, что дальше и куда придёт ответ.

export function Success({ title, updated, onEvent, onList }: { title: string; updated: boolean; onEvent: () => void; onList: () => void }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <Animated.View entering={FadeIn.duration(260)} style={[StyleSheet.absoluteFill, { backgroundColor: t.bg }]}>
      <Sky />
      <View style={[styles.wrap, { paddingTop: ins.top + 40, paddingBottom: ins.bottom + 20 }]}>
        <View style={styles.center}>
          <View style={styles.burst}>
            <Ring delay={0} />
            <Ring delay={700} />
            <Animated.View entering={ZoomIn.springify().damping(11).stiffness(150).delay(120)} style={[styles.check, { shadowColor: t.ctaGlow }]}>
              <LinearGradient colors={t.cta} style={[StyleSheet.absoluteFill, { borderRadius: 52 }]} />
              <AIcon name="check" size={50} color={t.onCta} width={3} />
            </Animated.View>
          </View>
          <Animated.View entering={FadeInDown.delay(260).duration(420)} style={{ alignItems: "center", gap: 10 }}>
            <Txt v="h1" style={{ textAlign: "center" }}>{updated ? "Изменения отправлены" : "Заявка отправлена"}</Txt>
            <OrgText v="title" color="muted" style={{ textAlign: "center" }} selectable={false}>{title}</OrgText>
            <StatusPill status="submitted" big />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(380).duration(420)} style={[styles.next, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Row icon="bell" text="Организатор рассмотрит заявку — ответ придёт в уведомления приложения и в Telegram-бот, если он подключён." />
            <Row icon="pen" text="Пока решения нет, заявку можно изменить или отозвать на экране ивента." />
            <Row icon="ticket" text="Если заявку примут, билет с QR-кодом появится сразу." />
          </Animated.View>
        </View>
        <Animated.View entering={FadeInDown.delay(500).duration(420)} style={{ gap: 10 }}>
          <Button title="Вернуться к ивенту" onPress={onEvent} />
          <Button title="Мои заявки" kind="ghost" onPress={onList} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

function Row({ icon, text }: { icon: "bell" | "pen" | "ticket"; text: string }) {
  const { t } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={[styles.rowIcon, { backgroundColor: t.infoBg }]}><AIcon name={icon} size={16} color={t.accent} /></View>
      <Txt v="small" color="muted" style={{ flex: 1, paddingTop: 2 }}>{text}</Txt>
    </View>
  );
}

function Ring({ delay }: { delay: number }) {
  const { t } = useTheme();
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.set(withDelay(delay, withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.cubic) }), -1, false)));
  }, [p, delay, reduce]);
  const a = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - p.value), transform: [{ scale: 1 + p.value * 0.9 }] }));
  return <Animated.View style={[styles.ring, { borderColor: t.accent }, a]} />;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 22, justifyContent: "space-between" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 22 },
  burst: { width: 180, height: 180, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 104, height: 104, borderRadius: 52, borderWidth: 2 },
  check: { width: 104, height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 1, shadowRadius: 22, elevation: 10 },
  next: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 12, alignSelf: "stretch" },
  rowIcon: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
