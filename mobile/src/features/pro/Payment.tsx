import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { PRO_PRICE, PRO_PRICE_LABEL } from "@/lib/plans";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph, type GlyphName } from "~/features/coins/glyphs";
import { Glow, SectionHead, alpha } from "~/features/coins/kit";
import { fmtSize, pickReceipt, submitReceipt, type Checkout, type Receipt } from "./api";
import { trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";

const until = (iso: string) => fmtDate(iso, { day: "numeric", month: "long", timeZone: "Asia/Tashkent" });

/** Оплата Pro на месяц: перевод на карту → скриншот чека → проверка командой. Состояния — как на сайте (/pricing/buy). */
export function PaymentSection({ checkout, failed, onRetry, onSent, toast }: {
  checkout: Checkout | null;
  failed: boolean;
  onRetry: () => void;
  onSent: () => void;
  toast: (text: string, ok?: boolean) => void;
}) {
  const payment = checkout?.payment;
  const [now] = useState(() => Date.now());
  const active = payment?.status === "approved" && !!payment.access_until && Date.parse(payment.access_until) > now;
  return (
    <View style={{ gap: 12 }}>
      <SectionHead eyebrow="Pro на месяц" title="Оплата" />
      {failed && !checkout ? (
        <Card style={{ gap: 12 }}>
          <Notice tone="bad" glyph="alert" text="Не удалось загрузить оплату. Проверь интернет и попробуй ещё раз." />
          <Button title="Повторить" kind="ghost" onPress={onRetry} />
        </Card>
      ) : !checkout ? (
        <Card style={{ gap: 12 }}><Skeleton h={18} w="70%" /><Skeleton h={180} r={22} /><Skeleton h={54} r={16} /></Card>
      ) : payment?.status === "pending" ? (
        <Pending onRefresh={onRetry} />
      ) : !checkout.card ? (
        <Card style={{ gap: 8 }}>
          <Txt v="title">Оплата скоро откроется.</Txt>
          <Txt v="small" color="muted">Pro на день или неделю уже можно открыть за UniCoins — ниже.</Txt>
        </Card>
      ) : (
        <Flow card={checkout.card} active={active ? payment!.access_until! : null} rejected={payment?.status === "rejected"} onSent={onSent} toast={toast} />
      )}
    </View>
  );
}

function Flow({ card, active, rejected, onSent, toast }: { card: string; active: string | null; rejected: boolean; onSent: () => void; toast: (text: string, ok?: boolean) => void }) {
  const { t } = useTheme();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const copy = async (text: string, done: string) => {
    try {
      await Clipboard.setStringAsync(text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(done);
    } catch {
      toast("Не получилось скопировать.", false);
    }
  };
  const pick = async () => {
    setError("");
    const r = await pickReceipt();
    if (!r) return;
    if (r.error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setError(r.error);
      return;
    }
    if (r.receipt) setReceipt(r.receipt);
  };
  const send = async () => {
    if (!receipt) return;
    setBusy(true);
    setError("");
    const r = await submitReceipt(receipt);
    setBusy(false);
    if (!r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setError(r.error);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast("Чек отправлен. Pro включится после проверки.");
    setReceipt(null);
    onSent();
  };
  return (
    <Card style={{ gap: 18 }}>
      <Txt v="small" color="muted">{`${PRO_PRICE_LABEL} — месяц всех функций Pro. Оплата переводом на карту, чек проверяем вручную; после подтверждения Pro включится сам.`}</Txt>
      {active && <Notice tone="good" glyph="checkCircle" text={trf("Pro оплачен до #. Можно продлить заранее — месяц добавится к сроку.", until(active))} />}
      {rejected && <Notice tone="warn" glyph="alert" text="Чек отклонён. Если перевод уже сделан, приложи корректный скриншот." />}
      <Step n={1} title={`Переведи ${PRO_PRICE_LABEL} на карту`}>
        <BankCard number={card} onCopy={() => copy(card.replace(/\s/g, ""), "Номер карты скопирован.")} />
        <Press onPress={() => copy(String(PRO_PRICE), "Сумма скопирована.")} haptic={false} scale={0.98} style={[styles.amount, { backgroundColor: t.fill, borderColor: t.line }]} accessibilityRole="button" accessibilityLabel={`Сумма перевода ${PRO_PRICE_LABEL}. Скопировать`}>
          <Txt v="small" color="muted" style={{ flex: 1 }}>Сумма перевода</Txt>
          <Txt v="title">{PRO_PRICE_LABEL}</Txt>
          <Glyph name="copy" size={16} color={t.accent} />
        </Press>
      </Step>
      <Step n={2} title="Сохрани скриншот чека">
        <Txt v="small" color="muted">Сделай скриншот экрана об успешном переводе в приложении банка.</Txt>
      </Step>
      <Step n={3} title="Прикрепи чек и отправь">
        {receipt ? (
          <Animated.View entering={FadeIn.duration(260)} style={[styles.preview, { backgroundColor: t.fill, borderColor: t.line }]}>
            <Image source={{ uri: receipt.uri }} style={[styles.thumb, { borderColor: t.line2 }]} contentFit="cover" />
            <View style={{ flex: 1, gap: 3 }}>
              <Txt v="title">Скриншот чека</Txt>
              <Txt v="tiny" color="faint">{`${receipt.type.replace("image/", "").toUpperCase()} · ${fmtSize(receipt.size)}`}</Txt>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <Press onPress={pick} disabled={busy} haptic="select" style={[styles.small, { borderColor: t.line2 }]} accessibilityRole="button">
                  <Txt v="tiny">Заменить</Txt>
                </Press>
                <Press onPress={() => setReceipt(null)} disabled={busy} haptic="select" style={[styles.small, { borderColor: t.line2 }]} accessibilityRole="button">
                  <Txt v="tiny" color="muted">Убрать</Txt>
                </Press>
              </View>
            </View>
          </Animated.View>
        ) : (
          <Press onPress={pick} scale={0.98} haptic="select" style={[styles.drop, { borderColor: alpha(t.accent, 0.55), backgroundColor: t.infoBg }]} accessibilityRole="button" accessibilityLabel="Выбрать скриншот чека">
            <View style={[styles.dropIcon, { backgroundColor: t.surface }]}><Glyph name="image" size={22} color={t.accent} /></View>
            <Txt v="title" style={{ color: t.accent }}>Выбрать скриншот</Txt>
            <Txt v="tiny" color="faint">PNG, JPEG или WebP, до 3 МБ</Txt>
          </Press>
        )}
        {error ? <Notice tone="bad" glyph="alert" text={error} /> : null}
        <Button title={busy ? "Отправляем…" : "Отправить чек"} onPress={send} loading={busy} disabled={!receipt || busy} />
      </Step>
    </Card>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(n * 70).duration(380)} style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.num}>
          <Txt v="small" style={{ color: t.navy[1], fontFamily: FONT.heavy }}>{n}</Txt>
        </LinearGradient>
        <Txt v="title" style={{ flex: 1 }}>{title}</Txt>
      </View>
      {children}
    </Animated.View>
  );
}

/** Карта для перевода — как банковская: эмаль, чип, крупный номер; нажатие копирует номер. */
function BankCard({ number, onCopy }: { number: string; onCopy: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onCopy} scale={0.98} haptic="light" accessibilityRole="button" accessibilityLabel={`Номер карты ${number}. Нажми, чтобы скопировать`}>
      <LinearGradient colors={t.cardBlue} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bank}>
        <LinearGradient colors={["rgba(255,255,255,0.2)", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.8 }} style={StyleSheet.absoluteFill} />
        <Glow size={240} color={t.gold} opacity={0.32} style={{ right: -90, top: -110 }} />
        <View style={styles.bankTop}>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.82)", letterSpacing: 1.4 }}>КАРТА ДЛЯ ПЕРЕВОДА</Txt>
          <Glyph name="card" size={20} color="rgba(255,255,255,0.85)" />
        </View>
        <LinearGradient colors={[t.gold, t.acc]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chip}>
          <View style={[styles.chipLine, { top: 10 }]} />
          <View style={[styles.chipLine, { top: 20 }]} />
          <View style={styles.chipMid} />
        </LinearGradient>
        <Txt style={styles.number} numberOfLines={1} adjustsFontSizeToFit>{number}</Txt>
        <View style={styles.bankTop}>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.78)" }}>Нажми, чтобы скопировать номер</Txt>
          <Glyph name="copy" size={18} color="#fff" />
        </View>
      </LinearGradient>
    </Press>
  );
}

/** Чек на проверке: песочные часы переворачиваются, кнопка — проверить статус ещё раз. */
function Pending({ onRefresh }: { onRefresh: () => void }) {
  const reduce = useReducedMotion();
  const r = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    r.value = withRepeat(withSequence(withDelay(1400, withTiming(180, { duration: 700, easing: Easing.inOut(Easing.cubic) })), withDelay(1400, withTiming(360, { duration: 700, easing: Easing.inOut(Easing.cubic) })), withTiming(0, { duration: 0 })), -1, false);
  }, [r, reduce]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Animated.View entering={ZoomIn.springify().damping(16)}>
      <Card enamel="navy" style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={styles.pendIcon}>
            <Animated.View style={a}><Glyph name="hourglass" size={26} color="#fff" width={2.2} /></Animated.View>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="h3" color="white">Чек на проверке</Txt>
            <Txt v="small" style={{ color: "rgba(255,255,255,0.78)" }}>Чек получен и ожидает подтверждения.</Txt>
          </View>
        </View>
        <Txt v="small" style={{ color: "rgba(255,255,255,0.72)" }}>Команда сверит перевод вручную — после подтверждения Pro включится сам.</Txt>
        <Press onPress={onRefresh} haptic="select" style={styles.pendBtn} accessibilityRole="button">
          <Glyph name="refresh" size={18} color="#fff" />
          <Txt v="title" color="white">Обновить статус</Txt>
        </Press>
      </Card>
    </Animated.View>
  );
}

function Notice({ tone, glyph, text }: { tone: "good" | "warn" | "bad"; glyph: GlyphName; text: string }) {
  const { t } = useTheme();
  const fg = tone === "good" ? t.good : tone === "warn" ? t.warn : t.bad;
  const bg = tone === "good" ? t.goodBg : tone === "warn" ? t.warnBg : t.badBg;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]} accessibilityRole="alert">
      <Glyph name={glyph} size={18} color={fg} />
      <Txt v="small" style={{ color: fg, flex: 1 }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  amount: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, minHeight: 48 },
  preview: { flexDirection: "row", gap: 12, borderRadius: 16, borderWidth: 1, padding: 10 },
  thumb: { width: 64, height: 104, borderRadius: 10, borderWidth: 1 },
  small: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  drop: { borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", alignItems: "center", paddingVertical: 20, gap: 6 },
  dropIcon: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  bank: { borderRadius: 22, padding: 18, gap: 14, overflow: "hidden", minHeight: 176, justifyContent: "space-between" },
  bankTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: { width: 44, height: 32, borderRadius: 7, overflow: "hidden" },
  chipLine: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: "rgba(19,29,74,0.35)" },
  chipMid: { position: "absolute", left: 15, width: 14, top: 0, bottom: 0, borderLeftWidth: 1, borderRightWidth: 1, borderColor: "rgba(19,29,74,0.35)" },
  number: { fontFamily: FONT.heavy, fontSize: 22, lineHeight: 28, letterSpacing: 1.5, color: "#ffffff", fontVariant: ["tabular-nums"] },
  pendIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  pendBtn: { minHeight: 48, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.14)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 12 },
});
