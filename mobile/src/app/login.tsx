import * as WebBrowser from "expo-web-browser";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import {
  appleAvailable, appleLogin, cancelTelegramLogin, googleAvailable, googleLogin, reopenTelegram, sendEmailLink, startTelegramLogin, useTelegramLogin,
} from "~/features/login/methods";
import { Intro } from "~/features/login/Intro";
import { useAuth } from "~/lib/auth";
import { SITE } from "~/lib/config";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Clouds, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { tr } from "~/i18n";

/** Вход: Telegram (через бота), Google (системное окно), почта (ссылка из письма) — всё из приложения. Браузер — запасной путь. */
export default function Login() {
  const { t } = useTheme();
  const { signIn } = useAuth();
  const ins = useSafeAreaInsets();
  const tg = useTelegramLogin();
  const [busy, setBusy] = useState<"google" | "apple" | "browser" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mail, setMail] = useState(false);

  const google = async () => {
    setBusy("google"); setErr(null);
    const r = await googleLogin();
    setBusy(null);
    if (r === "not_configured") setErr("Вход через Google ещё настраивается. Войди через Telegram или почту.");
    else if (r === "no_play") setErr("На телефоне нет сервисов Google Play. Войди через Telegram или почту.");
    else if (r === "error") setErr("Не получилось войти через Google. Попробуй ещё раз.");
  };
  const apple = async () => {
    setBusy("apple"); setErr(null);
    const r = await appleLogin();
    setBusy(null);
    if (r === "unavailable") setErr("Вход через Apple недоступен на этом устройстве. Войди через Telegram или почту.");
    else if (r === "error") setErr("Не получилось войти через Apple. Попробуй ещё раз.");
  };
  const browser = async () => {
    setBusy("browser"); setErr(null);
    const r = await signIn();
    setBusy(null);
    if (r === "error") setErr("Не получилось войти. Попробуй ещё раз.");
  };

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.hero, { paddingTop: ins.top + 10 }]}>
        <Clouds height={150} style={styles.cloudBack} />
        <Intro />
      </View>
      <View style={[styles.body, { paddingBottom: ins.bottom + 18 }]}>
        <Animated.View entering={FadeInDown.delay(240).duration(600)}>
          <Txt v="small" color="faint" style={{ textAlign: "center" }}>Войди или создай аккаунт — тот же, что на сайте.</Txt>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(360).duration(600)} style={{ marginTop: 12, gap: 10 }}>
          <Press onPress={startTelegramLogin} haptic="medium" style={styles.glow} accessibilityLabel="Войти через Telegram">
            <LinearGradient colors={["#37b8f5", "#229ed9"]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.btn}>
              <View style={styles.shine} />
              {tg.phase === "starting" ? <ActivityIndicator color="#fff" /> : <TelegramMark />}
              <Txt v="title" color="white">Войти через Telegram</Txt>
            </LinearGradient>
          </Press>
          {appleAvailable && (
            <Press onPress={apple} disabled={!!busy} style={[styles.btn, { backgroundColor: t.dark ? "#ffffff" : "#000000" }]} accessibilityLabel="Войти через Apple">
              {busy === "apple" ? <ActivityIndicator color={t.dark ? "#000" : "#fff"} /> : <AppleMark color={t.dark ? "#000000" : "#ffffff"} />}
              <Txt v="title" style={{ color: t.dark ? "#000000" : "#ffffff" }}>Войти через Apple</Txt>
            </Press>
          )}
          {googleAvailable && (
            <Press onPress={google} disabled={!!busy} style={[styles.btn, styles.google]} accessibilityLabel="Войти через Google">
              {busy === "google" ? <ActivityIndicator color="#1f1f1f" /> : <GoogleMark />}
              <Txt v="title" style={{ color: "#1f1f1f" }}>Войти через Google</Txt>
            </Press>
          )}
          <Press onPress={() => { setErr(null); setMail(true); }} style={[styles.btn, { borderWidth: 1, borderColor: t.line2, backgroundColor: t.fill }]} accessibilityLabel="Войти по почте">
            <Icon name="send" size={19} color={t.ink} />
            <Txt v="title">Войти по почте</Txt>
          </Press>
          {err && <Txt v="small" style={{ color: t.bad, textAlign: "center" }}>{err}</Txt>}
          <View style={styles.foot}>
            <Press onPress={browser} haptic="select" style={styles.link} disabled={!!busy}>
              <Txt v="small" color="faint">{busy === "browser" ? "Открываем…" : "Другие способы — в браузере"}</Txt>
            </Press>
            <Txt v="small" color="faint">·</Txt>
            <Press onPress={() => WebBrowser.openBrowserAsync(`${SITE}/privacy`)} haptic="select" style={styles.link}>
              <Txt v="small" color="faint">Конфиденциальность</Txt>
            </Press>
          </View>
        </Animated.View>
      </View>

      <TelegramSheet />
      <EmailSheet open={mail} onClose={() => setMail(false)} />
    </View>
  );
}

// ── Ожидание подтверждения в боте ──
function TelegramSheet() {
  const { t } = useTheme();
  const tg = useTelegramLogin();
  const open = tg.phase === "waiting" || tg.phase === "finishing" || tg.phase === "denied" || tg.phase === "expired" || tg.phase === "error";
  const fly = useSharedValue(0);
  useEffect(() => {
    fly.value = withRepeat(withSequence(withTiming(-6, { duration: 700, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 700, easing: Easing.inOut(Easing.sin) })), -1);
  }, [fly]);
  const plane = useAnimatedStyle(() => ({ transform: [{ translateY: fly.value }, { rotate: "-8deg" }] }));
  const waiting = tg.phase === "waiting" || tg.phase === "finishing";
  const title = tg.phase === "finishing" ? "Входим…" : waiting ? "Подтверди вход в Telegram" : tg.phase === "denied" ? "Вход отменён" : tg.phase === "expired" ? "Время вышло" : "Не получилось";
  const text = waiting
    ? "Мы открыли чат с ботом UniHelper. Нажми там «Войти в приложение» и вернись сюда — вход завершится сам."
    : tg.phase === "denied" ? "Ты нажал «Это не я» в боте. Если это ошибка — начни вход ещё раз."
    : tg.phase === "expired" ? "На подтверждение даётся 5 минут. Начни вход ещё раз."
    : "Проверь интернет и попробуй ещё раз. Если Telegram не установлен — войди через Google или почту.";
  return (
    <Sheet open={open} onClose={cancelTelegramLogin}>
      <Animated.View style={[styles.badge, plane]}>
        <LinearGradient colors={["#37b8f5", "#229ed9"]} style={styles.badgeIn}><TelegramMark size={34} /></LinearGradient>
      </Animated.View>
      <Txt v="h2" style={{ textAlign: "center" }}>{title}</Txt>
      <Txt color="muted" style={{ textAlign: "center" }}>{text}</Txt>
      {waiting ? (
        <>
          <View style={styles.wait}><ActivityIndicator color={t.accent} /><Txt v="small" color="faint">Ждём подтверждения…</Txt></View>
          <Button title="Открыть Telegram ещё раз" kind="ghost" onPress={reopenTelegram} />
        </>
      ) : (
        <Button title="Начать заново" onPress={startTelegramLogin} />
      )}
      <Press onPress={cancelTelegramLogin} haptic="select" style={{ alignSelf: "center", padding: 10 }}><Txt v="small" color="faint">Отмена</Txt></Press>
    </Sheet>
  );
}

// ── Почта: ссылка из письма ──
function EmailSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTheme();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);
  const send = async () => {
    setBusy(true); setErr(null);
    const r = await sendEmailLink(email);
    setBusy(false);
    if (r === "ok") { setSentTo(email.trim().toLowerCase()); setWait(60); }
    else setErr(r === "invalid" ? "Проверь адрес почты." : r === "limit" ? "Слишком много писем подряд — подожди минуту и попробуй снова." : "Не получилось отправить письмо. Попробуй ещё раз.");
  };
  return (
    <Sheet open={open} onClose={() => { onClose(); setErr(null); }}>
      {sentTo ? (
        <>
          <Txt v="h2" style={{ textAlign: "center" }}>Проверь почту</Txt>
          <Txt color="muted" style={{ textAlign: "center" }}>
            Мы отправили ссылку для входа на <Txt v="title">{sentTo}</Txt>. Открой её на этом телефоне — приложение откроется уже со входом. Письма нет — загляни в «Спам».
          </Txt>
          <Button title={wait > 0 ? `Отправить ещё раз через ${wait} с` : "Отправить ещё раз"} kind="ghost" disabled={wait > 0 || busy} onPress={send} />
          <Press onPress={() => { setSentTo(null); setWait(0); }} haptic="select" style={{ alignSelf: "center", padding: 10 }}><Txt v="small" color="accent">Другая почта</Txt></Press>
        </>
      ) : (
        <>
          <Txt v="h2" style={{ textAlign: "center" }}>Вход по почте</Txt>
          <Txt color="muted" style={{ textAlign: "center" }}>Пришлём ссылку — пароль не нужен. Нет аккаунта — создадим.</Txt>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={t.faint}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            autoFocus
            returnKeyType="send"
            onSubmitEditing={send}
            style={[styles.input, { color: t.ink, borderColor: err ? t.bad : t.line2, backgroundColor: t.surface }]}
          />
          {err && <Txt v="small" style={{ color: t.bad }}>{err}</Txt>}
          <Button title="Прислать ссылку" onPress={send} loading={busy} disabled={!email.trim()} />
        </>
      )}
    </Sheet>
  );
}

function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <Modal transparent visible={open} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,8,28,0.6)" }]} onPress={onClose} accessibilityLabel={tr("Закрыть")} />
        <Animated.View entering={FadeInDown.springify().damping(18)} style={[styles.sheet, { backgroundColor: t.bg, borderColor: t.line2, paddingBottom: ins.bottom + 18 }]}>
          <View style={[styles.grip, { backgroundColor: t.line2 }]} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function TelegramMark({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M21.5 4.2 2.9 11.4c-.9.4-.9 1.4 0 1.7l4.7 1.5 1.8 5.6c.2.7 1.1.9 1.6.4l2.6-2.4 4.9 3.6c.6.4 1.4.1 1.6-.6l3.2-15.2c.2-.9-.7-1.6-1.6-1.2Z" fill="#fff" />
      <Path d="m9.2 14.4 8.6-7.6-10.2 6.3" fill="#cfe9f7" />
    </Svg>
  );
}

/** Логотип Apple (одноцветный, как требует Apple: чёрный на светлом, белый на тёмном). */
function AppleMark({ color }: { color: string }) {
  return (
    <Svg width={18} height={20} viewBox="0 0 814 1000">
      <Path fill={color} d="M788 341c-6 4-110 63-110 193 0 151 132 204 136 206-1 3-21 73-70 145-44 63-90 126-160 126s-88-41-169-41c-79 0-107 42-171 42s-109-58-160-130C25 798-22 670-22 548c0-195 127-298 252-298 66 0 122 44 163 44 39 0 101-46 177-46 29 0 132 3 200 93zM554 159c31-37 53-88 53-139 0-7-1-14-2-20-50 2-110 34-146 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 9 1 14 1 45 0 101-30 134-71z" />
    </Svg>
  );
}

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6C12.4 13.4 17.7 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
      <Path fill="#FBBC05" d="M10.5 28.8A14.5 14.5 0 0 1 9.5 24c0-1.7.3-3.3.9-4.8l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6z" />
      <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-3.9-13.5-9.7l-7.9 6C6.6 42.6 14.6 48 24 48z" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1 },
  cloudBack: { position: "absolute", left: 0, right: 0, bottom: 150, opacity: 0.7 },
  cloudFront: { position: "absolute", left: 0, right: 0, bottom: -10 },
  body: { paddingHorizontal: 22 },
  glow: { borderRadius: 16, shadowColor: "#229ed9", shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  btn: { minHeight: 54, borderRadius: 16, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, overflow: "hidden" },
  shine: { position: "absolute", left: 0, right: 0, top: 0, height: 1, backgroundColor: "rgba(255,255,255,0.4)" },
  google: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "rgba(17,24,52,0.12)" },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 2 },
  link: { paddingVertical: 8, paddingHorizontal: 6 },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 22, paddingTop: 10, gap: 14 },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 4 },
  badge: { alignSelf: "center", borderRadius: 30, shadowColor: "#229ed9", shadowOpacity: 0.5, shadowRadius: 16, elevation: 8 },
  badgeIn: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  wait: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  input: { minHeight: 54, borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, fontFamily: FONT.regular, fontSize: 16 },
});
