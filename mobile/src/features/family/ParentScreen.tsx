import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import type { ChildSummary } from "@/lib/family";
import { childCodeReady, normChildCode } from "@/lib/familyForm";
import { tr, trf } from "~/i18n";
import { saveData, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { Sheet } from "~/features/quiz/kit";
import { Glyph, type PGlyph } from "~/features/profile/glyphs";
import { Input } from "~/features/profile/Input";
import { ActionRow, IconBox, Notice, Page, Rise, Title, TopBar } from "~/features/profile/kit";
import { addChild, myChildren, removeChild } from "./api";
import { ChildCard, InviteBox } from "./ChildCard";
import { becomeStudent, takeInvite } from "./model";

// Кабинет родителя — как /parent сайта: дети и их прогресс (только итоги). Данные ребёнка видны лишь с его согласия:
// он дал свой код из профиля или принял приглашение — и может отключить родителя в любой момент. Анкета родителю не нужна.

export function ParentScreen() {
  const { t } = useTheme();
  const { me } = useData();
  const [items, setItems] = useState<ChildSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const hasProfile = Boolean(me?.data.profile);
  const role = (me?.data as Record<string, unknown> | undefined)?.role;

  const load = useCallback(async () => {
    const r = await myChildren();
    setFailed(r == null);
    setItems(r ?? []);
  }, []);

  // Вернулись с анкеты ребёнка — ссылка-приглашение и свежий список.
  useFocusEffect(useCallback(() => {
    const url = takeInvite();
    if (url) {
      setInvite(url);
      setMsg({ ok: true, text: tr("Ребёнок зарегистрирован. Отправьте ему ссылку — после входа вы увидите его прогресс.") });
    }
    void load();
  }, [load]));

  // Без своей анкеты аккаунт считаем родительским (как сайт): дальше приложение открывает кабинет родителя, а не анкету.
  const marked = useRef(false);
  useEffect(() => {
    if (!me || hasProfile || role === "parent" || marked.current) return;
    marked.current = true;
    void saveData((d) => (d.profile || d.role === "parent" ? d : { ...d, role: "parent" }));
  }, [me, hasProfile, role]);

  const onRefresh = async () => { setPulling(true); await load(); setPulling(false); };

  const remove = (c: ChildSummary) =>
    Alert.alert(trf("Убрать «#» из кабинета родителя?", c.name), tr("Вы перестанете видеть прогресс. Ребёнок сможет снова дать вам код."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Убрать"), style: "destructive", onPress: async () => {
          const ok = await removeChild(c.linkId);
          if (!ok) setMsg({ ok: false, text: tr("Не получилось убрать — проверьте интернет.") });
          void load();
        },
      },
    ]);

  const toStudent = () =>
    Alert.alert(tr("Я ученик?"), tr("Откроем анкету ученика — подберём вузы и план поступления для вас. Кабинет родителя останется доступен в профиле."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Заполнить анкету"), onPress: () => void becomeStudent() },
    ]);

  return (
    <Page onRefresh={() => void onRefresh()} refreshing={pulling}>
      <TopBar
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/more"))}
        label={router.canGoBack() ? "Назад" : "Ещё"}
        right={<Press onPress={() => router.push("/profile")} haptic="select" accessibilityRole="button" accessibilityLabel="Профиль и аккаунт" style={[styles.round, { borderColor: t.line2, backgroundColor: t.surface }]}><Glyph name="user" size={20} color={t.ink} /></Press>}
      />
      <Title
        eyebrow="Кабинет родителя"
        a="Прогресс вашего "
        em="ребёнка"
        lead="Сила профиля, моки, план поступления, уроки и подобранные вузы — в одном месте. Ребёнок сам решает, кого подключить: он даёт код или принимает приглашение и может отключить родителя в любой момент. Переписку и тексты эссе родитель не видит."
      />

      {msg ? <Notice tone={msg.ok ? "good" : "bad"} text={msg.text} /> : null}
      {invite ? <Animated.View entering={FadeIn}><InviteBox url={invite} /></Animated.View> : null}

      <Rise i={1} style={styles.choices}>
        <Choice icon="family" title="У ребёнка уже есть аккаунт" text="Попросите его открыть «Профиль», блок «Родители», и продиктовать код из 6 символов." onPress={() => setCodeOpen(true)} />
        <Choice icon="user" title="Зарегистрировать ребёнка" text="Заполните короткую анкету за ребёнка — сразу увидите силу профиля и подходящие вузы, а ребёнок получит ссылку для входа." onPress={() => router.push("/parent/new")} />
      </Rise>

      {items == null ? (
        <Card style={{ gap: 12 }}><Skeleton w="50%" h={24} /><Skeleton w="35%" h={12} /><Skeleton h={120} r={18} /><Skeleton h={60} r={14} /></Card>
      ) : items.length === 0 ? (
        <Rise i={2}>
          <Card style={{ gap: 10, alignItems: "flex-start" }}>
            <IconBox name="family" />
            <Txt v="h3">{failed ? "Не удалось загрузить" : "Детей пока нет"}</Txt>
            <Txt v="small" color="muted">{failed ? "Проверьте интернет и потяните экран вниз, чтобы обновить." : "Добавьте ребёнка по коду из его профиля или зарегистрируйте его сами."}</Txt>
            {!failed ? <Button title="Добавить по коду" onPress={() => setCodeOpen(true)} style={{ alignSelf: "stretch" }} /> : null}
          </Card>
        </Rise>
      ) : (
        items.map((c, i) => (
          <Animated.View key={c.linkId} entering={FadeInDown.delay(80 + i * 70).duration(460)}>
            <ChildCard c={c} onRemove={() => remove(c)} />
          </Animated.View>
        ))
      )}

      <Rise i={3}>
        <Card style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
          <ActionRow glyph="user" title="Профиль и аккаунт" sub="Telegram, выход, удаление аккаунта" onPress={() => router.push("/profile")} />
          {!hasProfile ? <ActionRow glyph="grad" title="Я ученик" sub="Заполнить свою анкету" onPress={toStudent} last /> : <ActionRow glyph="grad" title="Мой кабинет ученика" sub="Главная, вузы, план" onPress={() => router.replace("/")} last />}
        </Card>
      </Rise>

      <CodeSheet open={codeOpen} onClose={() => setCodeOpen(false)} onAdded={() => { setCodeOpen(false); setInvite(null); setMsg({ ok: true, text: tr("Ребёнок добавлен — его прогресс ниже.") }); void load(); }} />
    </Page>
  );
}

function Choice({ icon, title, text, onPress }: { icon: PGlyph; title: string; text: string; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="medium" scale={0.98} accessibilityRole="button" accessibilityLabel={title} style={[styles.choice, { backgroundColor: t.surface, borderColor: t.line }]}>
      <IconBox name={icon} />
      <View style={{ flex: 1, gap: 3 }}>
        <Txt v="title">{title}</Txt>
        <Txt v="small" color="muted">{text}</Txt>
      </View>
      <Glyph name="chevron" size={18} color={t.faint} />
    </Press>
  );
}

/** Добавить ребёнка по его коду (6 символов из «Профиль» → «Родители»). */
function CodeSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const { t } = useTheme();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function add() {
    if (!childCodeReady(code) || busy) return;
    setBusy(true);
    setErr(null);
    const r = await addChild({ mode: "code", code: normChildCode(code) });
    setBusy(false);
    if (!r.ok) {
      setErr(r.message ?? tr("Не получилось. Попробуйте ещё раз."));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCode("");
    onAdded();
  }
  return (
    <Sheet open={open} onClose={onClose} title="Код ребёнка">
      <View style={{ paddingHorizontal: 18, gap: 14, paddingBottom: 8 }}>
        <Txt v="small" color="muted">Код показывает сам ребёнок: «Профиль» → «Родители» → «Показать код для родителя». Это и есть его согласие.</Txt>
        <Input
          value={code}
          onChangeText={(v) => { setCode(normChildCode(v)); setErr(null); }}
          placeholder="ABC123"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={8}
          returnKeyType="go"
          onSubmitEditing={() => void add()}
          accessibilityLabel={tr("Код ребёнка")}
          mono
          style={{ fontSize: 24, letterSpacing: 6, textAlign: "center" }}
          autoFocus
        />
        {err ? <Notice tone="bad" text={err} /> : null}
        <Button title={busy ? "Проверяем…" : "Добавить"} onPress={() => void add()} loading={busy} disabled={!childCodeReady(code)} icon={<Glyph name="plus" size={18} color={t.onCta} />} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  choices: { gap: 10 },
  choice: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 22, borderWidth: 1, padding: 16 },
});
