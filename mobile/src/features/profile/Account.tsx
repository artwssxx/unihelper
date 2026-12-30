import { EXTERNAL_PAY } from "~/lib/platform";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, Linking, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { tr, trf } from "~/i18n";
import { fmtDate } from "~/i18n/dates";
import { useAuth } from "~/lib/auth";
import { clearData, refresh, type Me } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Txt } from "~/ui/Txt";
import { deleteAccount, setTelegramNotify, telegramLinkUrl, telegramStatus, type TgStatus } from "./api";
import { Glyph } from "./glyphs";
import { Input } from "./Input";
import { ActionRow, Check, Notice, Section, Small } from "./kit";

// Аккаунт (как AccountCard сайта): чем вошёл, тариф; Telegram-бот (привязка, уведомления); копия данных на телефоне; выход.
// Удаление аккаунта — с подтверждением словом «удалить» и ещё одним вопросом; затем выход и очистка данных на телефоне.

const PROVIDER: Record<string, string> = { telegram: "Telegram", google: "Google", email: "почту" };

export function AccountCard({ me }: { me: Me }) {
  const { session, signOut } = useAuth();
  const meta = (session?.user.user_metadata ?? {}) as Record<string, unknown>;
  const raw = String(meta.provider || session?.user.app_metadata?.provider || "email");
  const via = PROVIDER[raw] ?? raw;
  const email = me.user.email && !/@telegram\.unihelper\.app$/i.test(me.user.email) ? me.user.email : null;
  const pro = me.plan === "pro";
  const until = pro && me.planExpiresAt ? fmtDate(me.planExpiresAt, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" }) : null;

  const out = () =>
    Alert.alert(tr("Выйти из аккаунта?"), tr("Данные останутся в аккаунте — войдёшь снова, и всё будет на месте."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Выйти"), style: "destructive", onPress: async () => { await signOut(); await clearData(); } },
    ]);
  const clearCopy = () =>
    Alert.alert(tr("Очистить копию на телефоне?"), tr("Аккаунт и весь прогресс сохранятся — подтянутся заново с сервера. Черновики анкеты и заявок на телефоне удалятся."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Очистить"), style: "destructive", onPress: async () => { await clearData(); await refresh(); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } },
    ]);

  return (
    <Section icon="user" title="Аккаунт" sub="Профиль, моки и прогресс синхронизируются между телефоном, сайтом и Telegram.">
      <View style={{ gap: 4 }}>
        <Txt v="small" color="muted" noTranslate>{trf("Вход через #", tr(via))}{email ? ` · ${email}` : ""}</Txt>
        <Txt v="small" color="muted" noTranslate>{`${tr("Тариф")}: ${pro ? `Pro${until ? ` ${trf("до #", until)}` : ""}` : "Free"}`}</Txt>
      </View>
      <View>
        <ActionRow glyph="star" title={pro ? "Мой Pro" : "UniHelper Pro"} sub={pro ? (EXTERNAL_PAY ? "Срок и продление" : "Срок действия") : EXTERNAL_PAY ? "30 000 сум в месяц" : "Хард-режим и без лимитов"} onPress={() => router.push("/pro")} />
        <ActionRow glyph="pen" title="Изменить анкету" sub="Класс, город, GPA, тесты, страны, контакты" onPress={() => router.push("/quiz")} />
        <ActionRow glyph="refresh" title="Очистить копию на телефоне" sub="Аккаунт и прогресс останутся" onPress={clearCopy} />
        <ActionRow glyph="logout" title="Выйти" danger onPress={out} last right={<View />} />
      </View>
    </Section>
  );
}

/** Telegram-бот: напоминания, ответы и ивенты в Telegram. Привязка — по ссылке t.me (действует час). */
export function TelegramCard() {
  const { t } = useTheme();
  const [st, setSt] = useState<TgStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { telegramStatus().then((x) => x && setSt(x)).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  // Вернулись из Telegram после привязки — обновляем статус.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") load(); });
    return () => sub.remove();
  }, [load]);
  if (!st?.available) return null;

  async function connect() {
    setBusy(true);
    setErr(null);
    const r = await telegramLinkUrl();
    setBusy(false);
    if ("url" in r) Linking.openURL(r.url).catch(() => setErr("Не получилось открыть Telegram."));
    else setErr(r.message);
  }
  async function toggle(notify: boolean) {
    setSt((x) => (x ? { ...x, notify } : x));
    if (!(await setTelegramNotify(notify))) { setSt((x) => (x ? { ...x, notify: !notify } : x)); setErr("Не сохранилось — проверь интернет."); }
  }

  return (
    <Section icon="send" title="Telegram" sub={st.linked ? undefined : "Раз в неделю — план и ивенты, сразу — новые сообщения из комьюнити и ответы. UniHelper можно открыть прямо в Telegram."}>
      {st.linked ? (
        <Animated.View entering={FadeIn} style={{ gap: 10 }}>
          <View style={[styles.linked, { backgroundColor: t.goodBg }]}>
            <Glyph name="checkCircle" size={18} color={t.good} />
            <Txt v="small" style={{ flex: 1, color: t.ink }} noTranslate>
              {trf("Бот @# подключён", st.bot ?? "")}{st.username ? ` ${trf("к @#", st.username)}` : ""}
            </Txt>
          </View>
          <Check on={st.notify} onChange={(v) => void toggle(v)} title="Присылать напоминания и уведомления" sub="План на неделю, ивенты и ответы — в Telegram." />
        </Animated.View>
      ) : (
        <View style={{ gap: 10 }}>
          <Button title={busy ? "Готовим ссылку…" : "Подключить Telegram"} onPress={() => void connect()} loading={busy} icon={<Glyph name="send" size={18} color={t.onCta} />} />
          <Txt v="tiny" color="faint">Откроется Telegram — нажми «Старт», и аккаунт подключится. Ссылка действует час.</Txt>
        </View>
      )}
      {err ? <Notice tone="bad" text={err} /> : null}
    </Section>
  );
}

/** Удалить аккаунт: слово «удалить» + ещё одно подтверждение; потом выход и очистка данных на телефоне. */
export function DeleteAccount() {
  const { t } = useTheme();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "err">("idle");
  const ready = word.trim().toLowerCase() === tr("удалить").toLowerCase() || word.trim().toLowerCase() === "удалить";

  const confirm = () =>
    Alert.alert(tr("Удалить аккаунт навсегда?"), tr("Профиль, прогресс, моки, эссе, портфолио, монеты, связь с родителями и сообщения удалятся. Это нельзя отменить."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить навсегда"), style: "destructive", onPress: () => void remove() },
    ]);
  async function remove() {
    setState("busy");
    const ok = await deleteAccount();
    if (!ok) { setState("err"); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await signOut().catch(() => {});
    await clearData();
  }

  return (
    <Section icon="trash" tone="bad" title="Удалить аккаунт" sub="Удалятся профиль, прогресс, моки, эссе, портфолио, монеты, связь с родителями и сообщения в комьюнити. Это нельзя отменить.">
      {!open ? (
        <Small title="Удалить аккаунт" glyph="trash" tone="danger" onPress={() => setOpen(true)} />
      ) : (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
          <Input
            label={tr("Чтобы подтвердить, напиши «удалить»")}
            value={word}
            onChangeText={setWord}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            maxLength={20}
            editable={state !== "busy"}
            accessibilityLabel={tr("Чтобы подтвердить, напиши «удалить»")}
          />
          <View style={styles.row}>
            <Small title="Отмена" onPress={() => { setOpen(false); setWord(""); setState("idle"); }} />
            <Small title={state === "busy" ? "Удаляем…" : "Удалить навсегда"} glyph="trash" tone="danger" busy={state === "busy"} disabled={!ready} onPress={confirm} />
          </View>
          {state === "err" ? <Notice tone="bad" text="Не получилось удалить. Попробуй ещё раз или напиши нам в Telegram." /> : null}
        </Animated.View>
      )}
      {open ? <Txt v="tiny" style={{ color: t.faint }}>После удаления ты выйдешь из приложения, а данные на телефоне сотрутся.</Txt> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  linked: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
