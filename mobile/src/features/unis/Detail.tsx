import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { shopItem } from "@/lib/coins";
import { languageRequirements, LANG_NAME, programLangs } from "@/lib/languages";
import type { Profile, Program } from "@/lib/types";
import { buyItem } from "~/features/coins/api";
import { refreshCoins, useCoins } from "~/lib/coins";
import { openPath } from "~/lib/nav";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { sendLead } from "./api";
import { Glyph } from "./glyphs";
import { Sheet } from "./kit";

// Части экрана программы: языки обучения, причины оценок под замком Pro (за UniCoins — для одной программы навсегда),
// консультация в вузе Узбекистана (контакт уходит вузу только по кнопке и с согласием).

/** Языки обучения: порог, какими экзаменами подтверждают и уровень ученика. Без английского трека IELTS не показываем. */
export function LanguageBlock({ program, profile }: { program: Program; profile: Profile | null }) {
  const { t } = useTheme();
  const reqs = languageRequirements(program, profile);
  return (
    <View style={{ gap: 10 }}>
      {reqs.length > 1 ? <Txt v="small" color="muted">Можно учиться на любом из этих языков — хватает одного.</Txt> : null}
      {reqs.map((r) => (
        <View key={r.lang} style={[styles.lang, { borderColor: t.line2 }]}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 6 }}>
            <Txt v="title" style={{ fontSize: 15 }}>Обучение на языке: {r.name}</Txt>
            <Txt v="small">{r.level}</Txt>
          </View>
          {r.certificates.length ? (
            <Txt v="small" color="muted">{r.lang === "en" ? "Подтверждают: " : "Уровень подтверждают: "}<Txt v="small" color="muted" noTranslate>{r.certificates.join(", ")}</Txt></Txt>
          ) : null}
          {!r.school ? (
            r.mine ? (
              <Txt v="small" color="muted">Твой уровень: <Txt v="small">{r.mine}</Txt></Txt>
            ) : (
              <Press onPress={() => openPath("/profile", "Профиль")} haptic="select" style={{ minHeight: 36, justifyContent: "center", alignSelf: "flex-start" }}>
                <Txt v="small" color="muted">Твой уровень не указан — <Txt v="small" color="accent">добавь в профиле</Txt></Txt>
              </Press>
            )
          ) : null}
        </View>
      ))}
    </View>
  );
}

const PRICE = shopItem("fit_reasons")?.price ?? 15;

/** Причины оценок: в Pro или за UniCoins для этой программы. Пример под шторкой — не настоящие данные. */
export function ReasonsGate({ program }: { program: Program }) {
  const { t } = useTheme();
  const coins = useCoins();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!coins) void refreshCoins(); }, [coins]);
  const english = programLangs(program).some((x) => x.lang === "en");
  const localLang = programLangs(program).find((x) => x.lang !== "en");
  const enough = coins ? coins.balance >= PRICE : true;
  const preview = [
    english || !localLang ? "IELTS на уровне типичного профиля поступивших, но ниже желательного для гранта" : `Уровень языка (${LANG_NAME[localLang.lang]}) нужно подтвердить сертификатом`,
    "GPA выше минимального порога программы",
    "Финансирование: грант покрывает обучение, проживание — частично",
    "Сильнее всего заявку поднимут эссе и рекомендации",
  ];

  async function buy() {
    setBusy(true);
    setMsg(null);
    const r = await buyItem("fit_reasons", program.id);
    setBusy(false);
    if (!r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setMsg(r.message ?? "Не получилось.");
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setAsk(false);
    await refreshCoins();
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ overflow: "hidden", borderRadius: 18 }}>
        <View style={{ gap: 8, opacity: 0.42 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {preview.map((x, i) => <Bullet key={i} text={x} />)}
        </View>
        <LinearGradient colors={["transparent", t.surface]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={[styles.lock, { backgroundColor: t.surface, borderColor: t.line2 }]}>
          <Glyph name="lock" size={14} color={t.acc} />
          <Txt v="tiny">Pro</Txt>
        </View>
      </View>
      <Card enamel="navy" style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="h3" color="white">Причины оценок — в Pro</Txt>
            <Txt v="small" style={{ color: "rgba(255,255,255,0.82)" }}>Что именно мешает поступлению и финансированию и что усилить в первую очередь. Можно открыть для этой программы за UniCoins.</Txt>
          </View>
          <Image source={require("../../../assets/renders/key.webp")} style={{ width: 56, height: 56 }} contentFit="contain" />
        </View>
        <Button title="Оформить Pro" onPress={() => router.push("/pro" as Href)} />
        {!ask ? (
          <Press onPress={() => setAsk(true)} haptic="select" style={styles.coinBtn}>
            <Image source={require("../../../assets/renders/coin.webp")} style={{ width: 24, height: 26 }} contentFit="contain" />
            <Txt v="title" color="white">{`Открыть за ${PRICE} UniCoins`}</Txt>
          </Press>
        ) : (
          <Animated.View entering={FadeIn.duration(200)} style={styles.confirm}>
            <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }}>
              {coins ? `У тебя ${coins.balance} UniCoins. ` : ""}{enough ? `Списать ${PRICE} и открыть причины оценки этой программы навсегда?` : `Не хватает ${PRICE - (coins?.balance ?? 0)} UniCoins — их дают задания и уроки.`}
            </Txt>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Press onPress={() => setAsk(false)} haptic="select" style={[styles.cBtn, { borderColor: "rgba(255,255,255,0.3)" }]}><Txt v="small" color="white">Отмена</Txt></Press>
              {enough ? (
                <Press onPress={() => void buy()} disabled={busy} haptic="medium" style={[styles.cBtn, { backgroundColor: t.gold, borderColor: t.gold }]}>
                  <Txt v="small" style={{ color: "#14214d" }}>{busy ? "Открываем…" : "Открыть"}</Txt>
                </Press>
              ) : (
                <Press onPress={() => router.push("/coins" as Href)} haptic="select" style={[styles.cBtn, { backgroundColor: t.gold, borderColor: t.gold }]}>
                  <Txt v="small" style={{ color: "#14214d" }}>Как заработать</Txt>
                </Press>
              )}
            </View>
            {msg ? <Txt v="tiny" style={{ color: "#ffb4a8" }}>{msg}</Txt> : null}
          </Animated.View>
        )}
      </Card>
    </View>
  );
}

export function Bullet({ text, noTranslate }: { text: string; noTranslate?: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 9 }}>
      <View style={[styles.dot, { backgroundColor: t.accent }]} />
      <Txt v="small" color="muted" style={{ flex: 1 }} noTranslate={noTranslate}>{text}</Txt>
    </View>
  );
}

type Contact = { fullName?: string; phone?: string; email?: string } | null | undefined;

/** «Хочу консультацию» (вузы Узбекистана из каталога): имя, телефон и краткий профиль уходят вузу только по кнопке и с согласием. */
export function LeadSheet({ open, onClose, program, profile, profileId, contact }: { open: boolean; onClose: () => void; program: Program; profile: Profile; profileId: string | null; contact: Contact }) {
  const { t } = useTheme();
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const hasContact = Boolean(contact?.fullName && contact?.phone);
  async function send() {
    if (!hasContact) return setState("error");
    setState("sending");
    const ok = await sendLead({ programId: program.id, profileId: profileId && /^[0-9a-f-]{36}$/.test(profileId) ? profileId : null, profile, contact });
    setState(ok ? "done" : "error");
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  }
  const close = () => { onClose(); setTimeout(() => { setState("idle"); setConsent(false); }, 300); };
  return (
    <Sheet open={open} onClose={close} title={state === "done" ? "Заявка отправлена" : "Консультация"}>
      {state === "done" ? (
        <>
          <Txt color="muted">Приёмная комиссия <Txt noTranslate>{program.university}</Txt> свяжется с тобой по телефону.</Txt>
          <Button title="Готово" onPress={close} />
        </>
      ) : (
        <>
          <Txt v="title" noTranslate>{program.university}</Txt>
          <Txt v="small" color="muted">Передадим вузу имя, телефон и краткий профиль. Без этой кнопки вуз твои данные не получает. Оценка и порядок в подборке от оплаты вузов не зависят.</Txt>
          {!hasContact ? <Txt v="small" style={{ color: t.bad }}>В профиле нет контактов — пройди анкету заново.</Txt> : null}
          <Press onPress={() => setConsent(!consent)} haptic="select" style={[styles.consent, { borderColor: t.line2 }]}>
            <Switch value={consent} onValueChange={setConsent} trackColor={{ true: t.blue, false: t.fill }} thumbColor="#fff" />
            <Txt v="small" style={{ flex: 1 }}>Согласен(на) передать мои контакты и профиль в <Txt v="small" noTranslate>{program.university}</Txt></Txt>
          </Press>
          {state === "error" ? <Txt v="small" style={{ color: t.bad }}>Не получилось отправить. Попробуй ещё раз.</Txt> : null}
          <Button title={state === "sending" ? "Отправляем…" : "Отправить"} loading={state === "sending"} disabled={!consent || !hasContact} onPress={() => void send()} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lang: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 4 },
  lock: { position: "absolute", right: 10, top: 6, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 4 },
  coinBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(255,255,255,0.07)" },
  confirm: { borderRadius: 16, padding: 12, gap: 10, backgroundColor: "rgba(255,255,255,0.08)" },
  cBtn: { flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  consent: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, padding: 12 },
});
