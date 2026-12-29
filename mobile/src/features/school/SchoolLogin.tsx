import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, type TextInputInstance } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { loginReady, type ImportResult, type SchoolSystem } from "@/lib/gradesEdit";
import { tr } from "~/i18n";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/profile/glyphs";
import { Input } from "~/features/profile/Input";
import { Check, Notice } from "~/features/profile/kit";
import { schoolLogin } from "./api";
import { SYSTEM_NAME, SystemMark } from "./marks";

// Вход в eMaktab (школы) или EMIS (лицеи) по логину ученика — как SystemLogin сайта.
// Пароль живёт только в этом поле: уходит на сервер в одном запросе и стирается после ответа. Исключение — капча eMaktab:
// пока ученик вводит код с картинки, пароль нужен для повторной отправки, поэтому остаётся в поле до ответа.
// На диск (AsyncStorage) и в отчёты об ошибках не попадает ни пароль, ни логин; автозаполнение системы для полей выключено.
// Логин помним только в памяти до закрытия приложения и только для этого аккаунта — чтобы при обновлении дневника ввести один пароль.

const lastLogin = new Map<string, string>();

const TEXT: Record<SchoolSystem, { login: string; placeholder: string; note: string; keep: string }> = {
  emaktab: {
    login: "Логин eMaktab",
    placeholder: "логин ученика",
    note: "Войди аккаунтом ученика, не родителя. Пароль нужен один раз — чтобы зайти в eMaktab и забрать отметки за учебный год.",
    keep: "Сохраним сессию eMaktab (не пароль) на 2 недели — дневник обновится сам, когда откроешь приложение.",
  },
  emis: {
    login: "Логин EMIS",
    placeholder: "логин лицеиста (как в кабинете студента)",
    note: "Логин и пароль — те же, что в кабинете студента EMIS (emis.edu.uz). Пароль нужен один раз — чтобы забрать оценки за семестры, углублённые предметы отметятся сами.",
    keep: "Сохраним сессию EMIS (не пароль), пока EMIS её держит, — дневник обновится сам, когда откроешь приложение.",
  },
};

type Captcha = { image: string | null; state: string; message: string };

export function SchoolLogin({ system, onResult }: { system: SchoolSystem; onResult: (r: ImportResult) => void }) {
  const { t } = useTheme();
  const txt = TEXT[system];
  const uid = useData().me?.user.id ?? "";
  const loginKey = `${uid}:${system}`;
  const [login, setLogin] = useState(() => lastLogin.get(loginKey) ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<Captcha | null>(null);
  const [answer, setAnswer] = useState("");
  const pwRef = useRef<TextInputInstance>(null);
  const codeRef = useRef<TextInputInstance>(null);
  const abort = useRef<AbortController | null>(null);

  // Ушли с экрана — запрос отменяем; пароль уходит вместе с компонентом.
  useEffect(() => () => { abort.current?.abort(); }, []);

  const ready = loginReady(login, password, { needed: Boolean(captcha), answer });

  async function go() {
    if (!ready || busy) return;
    setBusy(true);
    setErr(null);
    const ctl = new AbortController();
    abort.current = ctl;
    const r = await schoolLogin(system, { login, password, remember, ...(captcha && answer.trim() ? { captcha: { answer, state: captcha.state } } : {}) }, ctl.signal);
    if (ctl.signal.aborted) return;
    abort.current = null;
    setBusy(false);
    if (r.kind === "captcha") {
      // Пароль остаётся только на время ввода кода — сервер ждёт его вместе с кодом.
      setCaptcha({ image: r.image, state: r.state, message: r.message });
      setAnswer("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setTimeout(() => codeRef.current?.focus(), 250);
      return;
    }
    setPassword("");
    setShow(false);
    setCaptcha(null);
    setAnswer("");
    if (r.kind === "ok") {
      lastLogin.set(loginKey, login.trim());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onResult(r.result);
      return;
    }
    setErr(r.message);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={styles.head}>
        <SystemMark system={system} size={44} />
        <View style={{ flex: 1 }}>
          <Txt v="h3">{system === "emaktab" ? "Вход через eMaktab" : "Вход через EMIS"}</Txt>
          <Txt v="small" color="muted">{system === "emaktab" ? "электронный дневник школы" : "система академических лицеев"}</Txt>
        </View>
      </View>

      <View style={[styles.safe, { backgroundColor: t.goodBg }]}>
        <Glyph name="lock" size={18} color={t.good} />
        <Txt v="small" style={{ flex: 1, color: t.ink }}>Пароль не сохраняется — ни на телефоне, ни на сервере UniHelper. Он уходит в {SYSTEM_NAME[system]} один раз, по защищённому соединению.</Txt>
      </View>

      <Input
        label={txt.login}
        value={login}
        onChangeText={setLogin}
        placeholder={tr(txt.placeholder)}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        textContentType="none"
        spellCheck={false}
        maxLength={80}
        returnKeyType="next"
        onSubmitEditing={() => pwRef.current?.focus()}
        editable={!busy}
        accessibilityLabel={tr(txt.login)}
      />
      <Input
        ref={pwRef}
        label="Пароль"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        textContentType="none"
        spellCheck={false}
        maxLength={128}
        returnKeyType={captcha ? "next" : "go"}
        onSubmitEditing={() => (captcha ? codeRef.current?.focus() : void go())}
        editable={!busy}
        accessibilityLabel={tr("Пароль")}
        right={
          <Press onPress={() => setShow((x) => !x)} haptic="select" hitSlop={6} accessibilityRole="button" accessibilityLabel={show ? "Скрыть пароль" : "Показать пароль"} style={styles.eye}>
            <Glyph name={show ? "eyeOff" : "eye"} size={20} color={t.faint} />
          </Press>
        }
      />

      {captcha && (
        <Animated.View entering={FadeInDown.duration(320)} style={[styles.captcha, { backgroundColor: t.fill, borderColor: t.line2 }]}>
          <Txt v="title" style={{ fontSize: 15 }}>{captcha.message}</Txt>
          {captcha.image ? (
            <View style={styles.capImgWrap}>
              <Image source={{ uri: captcha.image }} style={styles.capImg} contentFit="contain" accessibilityLabel={tr("Код с картинки")} />
            </View>
          ) : (
            <Txt v="small" color="muted">Картинка не загрузилась — нажми «Войти» ещё раз.</Txt>
          )}
          <Input
            ref={codeRef}
            value={answer}
            onChangeText={setAnswer}
            placeholder={tr("Код с картинки")}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            maxLength={20}
            returnKeyType="go"
            onSubmitEditing={() => void go()}
            editable={!busy}
            accessibilityLabel={tr("Код с картинки")}
            mono
          />
        </Animated.View>
      )}

      <Check on={remember} onChange={setRemember} title="Обновлять дневник автоматически" sub={`${txt.keep} Отключить можно в профиле или в дневнике.`} disabled={busy} />

      <Txt v="small" color="faint">{txt.note}</Txt>
      {err ? <Notice tone="bad" text={err} /> : null}

      <Button
        title={busy ? (system === "emaktab" ? "Загружаем отметки… (до минуты)" : "Загружаем оценки…") : captcha ? "Войти с кодом" : "Войти и загрузить оценки"}
        onPress={() => void go()}
        loading={busy}
        disabled={!ready}
        icon={busy ? undefined : <Glyph name="lock" size={18} color={t.onCta} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  safe: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, padding: 12 },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  captcha: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  capImgWrap: { alignSelf: "flex-start", backgroundColor: "#fff", borderRadius: 12, padding: 6 },
  capImg: { width: 200, height: 64 },
});
