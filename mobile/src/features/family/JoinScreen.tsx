import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { inviteCodeFrom } from "@/lib/familyForm";
import { tr, trf } from "~/i18n";
import { refresh } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Glyph } from "~/features/profile/glyphs";
import { Notice, Page, Small, TopBar, back } from "~/features/profile/kit";
import { claimInvite, inviteInfo } from "./api";

// Приглашение от родителя (ссылка …/join/<код>): кто приглашает, что увидит родитель, «Принять». Принять может только
// сам ученик после входа — это его согласие; анкета, которую заполнил родитель, станет его анкетой, если своей ещё нет.

export function JoinScreen() {
  const { t } = useTheme();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = inviteCodeFrom(params.code);
  const [info, setInfo] = useState<{ childName: string; parentName: string } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!code) return;
    let off = false;
    inviteInfo(code).then((x) => { if (!off) setInfo(x); }).catch(() => { if (!off) setInfo(null); });
    return () => { off = true; };
  }, [code]);

  async function accept() {
    if (!code) return;
    setBusy(true);
    setErr(null);
    const r = await claimInvite(code);
    setBusy(false);
    if (!r.ok) { setErr(r.message ?? tr("Не получилось принять приглашение.")); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setDone(true);
    await refresh();
  }

  return (
    <Page>
      <TopBar label="Закрыть" />
      {!code || info === null ? (
        <Card style={{ gap: 12 }}>
          <Txt v="h3">Приглашение не найдено</Txt>
          <Txt v="small" color="muted">Ссылка устарела или уже использована. Попроси родителя отправить новую или дай ему свой код из «Профиль» → «Родители».</Txt>
          <Button title="Открыть профиль" kind="ghost" onPress={() => router.replace("/profile")} />
        </Card>
      ) : info === undefined ? (
        <Card style={{ gap: 12 }}><Skeleton w="60%" h={24} /><Skeleton h={14} /><Skeleton h={14} w="80%" /><Skeleton h={54} r={16} /></Card>
      ) : done ? (
        <Animated.View entering={FadeIn} style={styles.done}>
          <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.doneIcon, { backgroundColor: t.goodBg }]}><Glyph name="check" size={40} color={t.good} width={2.6} /></Animated.View>
          <Txt v="h2" style={{ textAlign: "center" }}>Готово</Txt>
          <Txt color="muted" style={{ textAlign: "center" }} noTranslate>{trf("# теперь видит твой прогресс. Отключить можно в любой момент: «Профиль» → «Родители».", info.parentName)}</Txt>
          <Button title="На главную" onPress={() => router.replace("/")} style={{ alignSelf: "stretch", marginTop: 8 }} />
        </Animated.View>
      ) : (
        <Card enamel="navy" style={{ gap: 14 }}>
          <Txt v="eyebrow" style={{ color: "#a9bcff" }}>Приглашение</Txt>
          <Txt v="h2" color="white" noTranslate>{trf("# приглашает тебя в UniHelper", info.parentName)}</Txt>
          <Txt style={{ color: "rgba(255,255,255,0.82)" }} noTranslate>{trf("Родитель зарегистрировал(а) тебя как «#» и хочет видеть твой прогресс.", info.childName)}</Txt>
          <View style={[styles.box, { backgroundColor: "rgba(255,255,255,0.08)" }]}>
            <Txt v="small" style={{ color: "rgba(255,255,255,0.85)" }}>Родитель увидит силу профиля, моки, план, уроки и вузы — но не переписку, не тексты эссе и не контакты. Отключить можно в любой момент в профиле.</Txt>
          </View>
          {err ? <Notice tone="bad" text={err} /> : null}
          <Button title={busy ? "Принимаем…" : "Принять приглашение"} onPress={() => void accept()} loading={busy} icon={<Glyph name="family" size={18} color={t.onCta} />} />
          <Small title="Не сейчас" tone="light" onPress={() => back("/")} />
        </Card>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 12 },
  done: { alignItems: "center", gap: 10, paddingTop: 60, paddingHorizontal: 8 },
  doneIcon: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", marginBottom: 8 },
});
