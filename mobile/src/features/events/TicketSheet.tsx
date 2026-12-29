import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { FORMAT_LABEL, eventFormat, whenText, type EventItem } from "@/lib/content/events";
import { checkinLink } from "@/lib/telegram/checkin";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Txt } from "~/ui/Txt";
import { XIcon } from "./icons";
import { QrCode } from "./QrCode";
import { botUsername, syncTicket, type EventRegistration } from "./regs";
import { Sheet } from "./Sheet";
import { getLang } from "~/i18n";

// Билет: QR открывает бота, организатор из команды бота сканирует его камерой и отмечает присутствие —
// участие появляется в портфолио с пометкой «подтверждено». Тот же QR, что на сайте.

export function TicketSheet({ e, reg, open, onClose }: { e: EventItem; reg: EventRegistration; open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const { width } = useWindowDimensions();
  const [bot, setBot] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    botUsername().then(setBot);
    void syncTicket(e.id, reg);
  }, [open, e.id, reg]);
  const value = bot ? checkinLink(bot, reg.ticket) : `unihelper:ticket:${e.id}:${reg.ticket}`;
  const waitlist = reg.status === "waitlist";
  const code = reg.ticket.replace(/-/g, "").slice(0, 8).toUpperCase();
  const qrSize = Math.min(220, width - 140);

  // Блик пробегает по билету один раз, когда он появился.
  const shine = useSharedValue(-1);
  useEffect(() => {
    if (!open) return;
    shine.value = -1;
    shine.value = withDelay(380, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }));
  }, [open, shine]);
  const shineStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shine.value * width }, { rotate: "18deg" }] }));

  return (
    <Sheet open={open} onClose={onClose} title={waitlist ? "Ты в листе ожидания" : "Твой билет"}>
      <Animated.View entering={ZoomIn.springify().damping(16).stiffness(160)} style={styles.shadow}>
        <LinearGradient colors={t.navy} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.ticket}>
          <LinearGradient colors={["rgba(238,127,79,0.32)", "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.4, y: 0.55 }} style={StyleSheet.absoluteFill} />
          <View style={styles.top}>
            <View style={styles.row}>
              <XIcon name="ticket" size={18} color={t.gold} />
              <Txt v="eyebrow" style={{ color: t.gold }}>{waitlist ? "Лист ожидания" : "Билет UniHelper"}</Txt>
            </View>
            <Txt v="h3" color="white" numberOfLines={3} noTranslate>{e.title}</Txt>
            <View style={{ gap: 6 }}>
              <Line icon={<Icon name="calendar" size={16} color="rgba(255,255,255,0.75)" />} text={whenText(e, getLang())} />
              <Line
                icon={eventFormat(e) === "online" ? <XIcon name="wifi" size={16} color="rgba(255,255,255,0.75)" /> : <Icon name="pin" size={16} color="rgba(255,255,255,0.75)" />}
                text={eventFormat(e) === "online" ? FORMAT_LABEL.online : `${e.location} · ${FORMAT_LABEL[eventFormat(e)]}`}
              />
            </View>
          </View>
          <View style={styles.perf}>
            <View style={[styles.notch, { left: -14, backgroundColor: t.surface }]} />
            <View style={styles.dash}>{Array.from({ length: 20 }, (_, i) => <View key={i} style={styles.dashBit} />)}</View>
            <View style={[styles.notch, { right: -14, backgroundColor: t.surface }]} />
          </View>
          <View style={styles.bottom}>
            {waitlist ? (
              <Txt v="small" style={{ color: "rgba(255,255,255,0.82)", textAlign: "center" }}>Мест пока нет. Если кто-то отменит запись, ты автоматически перейдёшь в список участников — билет с QR появится здесь.</Txt>
            ) : (
              <View style={styles.qr}>
                {bot === undefined ? <View style={{ width: qrSize, height: qrSize }} /> : <QrCode value={value} size={qrSize} color={t.navy[1]} />}
              </View>
            )}
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)", letterSpacing: 2 }}>{`№ ${code.slice(0, 4)}-${code.slice(4)}`}</Txt>
          </View>
          <Animated.View pointerEvents="none" style={[styles.shine, shineStyle]}>
            <LinearGradient colors={["transparent", "rgba(255,255,255,0.18)", "transparent"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </LinearGradient>
      </Animated.View>
      {!waitlist && (
        <Txt v="small" color="muted">Покажи QR организатору на входе: он отсканирует его камерой телефона и отметит присутствие — участие появится в портфолио с пометкой «подтверждено». Telegram-бот из профиля напомнит об ивенте в недельной сводке.</Txt>
      )}
      <Button title="Готово" onPress={onClose} />
    </Sheet>
  );
}

function Line({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {icon}
      <Txt v="small" style={{ color: "rgba(255,255,255,0.85)", flex: 1 }} numberOfLines={2}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: 26, shadowColor: "#0a1238", shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 14 }, elevation: 10 },
  ticket: { borderRadius: 26, overflow: "hidden" },
  top: { padding: 20, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  perf: { height: 28, justifyContent: "center" },
  notch: { position: "absolute", top: 0, width: 28, height: 28, borderRadius: 14 },
  dash: { marginHorizontal: 22, flexDirection: "row", justifyContent: "space-between" },
  dashBit: { width: 7, height: 1.5, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.3)" },
  bottom: { padding: 20, paddingTop: 8, alignItems: "center", gap: 12 },
  qr: { backgroundColor: "#ffffff", borderRadius: 20, padding: 12 },
  shine: { position: "absolute", top: -80, bottom: -80, width: 90, left: -90 },
});
