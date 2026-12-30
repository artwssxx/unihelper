import Constants from "expo-constants";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert, Linking, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { scoreProfile } from "@/lib/scoring/strength";
import { useAuth } from "~/lib/auth";
import { useCoins } from "~/lib/coins";
import { SITE, SOCIAL } from "~/lib/config";
import { api, clearData, refresh, useData } from "~/lib/data";
import { S, go, openSite, type Section } from "~/lib/nav";
import { useTheme, type Mode } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Icon, type IconName } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Screen } from "~/ui/Screen";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { Avatar } from "~/ui/Avatar";
import { ReminderSettingsCard } from "~/features/reminders/Settings";
import { ConsentRow } from "~/features/analytics/ConsentRow";
import { LANG_OPTIONS, setLang, tr, trf, useLang, type Lang } from "~/i18n";
import { fmtDate as fmtLang } from "~/i18n/dates";

const fmtDate = (iso: string) => fmtLang(iso, { day: "numeric", month: "long", timeZone: "Asia/Tashkent" });

const GROUPS: { title: string; items: Section[] }[] = [
  { title: "Поступление", items: [S.plan, S.programs, S.career, S.unis, S.compare, S.essays, S.activities, S.appReview, S.portfolio] },
  { title: "Учёба", items: [S.mocks, S.lessons, S.flash, S.review, S.notes, S.speaking, S.interview, S.report, S.timer] },
  { title: "Школа и сообщество", items: [S.diary, S.events, S.applications, S.community, S.friends, S.notifications] },
  { title: "Аккаунт", items: [S.quiz, S.profile, S.coins, S.parent] },
  { title: "Помощь", items: [S.support] },
];

/** «Ещё»: кто я (профиль, монеты, тариф) и все разделы — нативные и сайта внутри приложения. */
export default function More() {
  const { mode, setMode } = useTheme();
  const lang = useLang();
  const { signOut } = useAuth();
  const { me, loading } = useData();
  const coins = useCoins();
  const name = me?.data.contact?.fullName || me?.user.name || me?.user.email || tr("Ученик");
  const pro = me?.plan === "pro";
  const score = useMemo(() => (me?.data.profile ? scoreProfile(me.data.profile).score : null), [me]);
  // Аватар — выбор на сайте (/api/me/avatar): рисунок, фото из Telegram или буквы. Вернулись с экрана выбора — обновляем.
  const [avatar, setAvatar] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let off = false;
    api("/api/me/avatar").then((r) => (r.ok ? r.json() : null)).then((j: { avatar?: string | null } | null) => { if (!off && j) setAvatar(j.avatar ?? null); }).catch(() => {});
    return () => { off = true; };
  }, []));
  const out = () => Alert.alert(tr("Выйти из аккаунта?"), tr("Данные останутся в аккаунте — войдёшь снова, и всё будет на месте."), [
    { text: tr("Отмена"), style: "cancel" },
    { text: tr("Выйти"), style: "destructive", onPress: async () => { await signOut(); await clearData(); } },
  ]);
  return (
    <Screen onRefresh={refresh} refreshing={loading && !!me}>
      <Animated.View entering={FadeInDown.duration(450)}>
        <Card enamel="navy" style={{ gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Press onPress={() => openSite("/profile?avatar=1", "Аватар")} haptic="select" accessibilityLabel="Сменить аватар" style={styles.ava}>
              <Avatar avatar={avatar} name={name} size={58} />
              <View style={styles.avaPen}><Icon name="pen" size={12} color="#2f62e8" /></View>
            </Press>
            <View style={{ flex: 1 }}>
              <Txt v="h3" color="white" numberOfLines={1} noTranslate>{name}</Txt>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }} numberOfLines={1}>{me?.user.email ?? ""}</Txt>
            </View>
            <Press onPress={() => router.push("/quiz")} haptic="select" style={styles.edit} accessibilityLabel="Изменить анкету">
              <Icon name="pen" size={18} color="#fff" />
            </Press>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Stat label="сила" value={score == null ? "—" : String(score)} onPress={() => router.push("/")} />
            <Stat label="UniCoins" value={coins ? String(coins.balance) : "…"} coin onPress={() => router.push("/coins")} />
            <Stat label="уровень" value={coins ? String(coins.level.level) : "…"} onPress={() => router.push("/coins")} />
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(70).duration(450)}>
        <Press onPress={() => router.push("/pro")} haptic="medium" scale={0.98}>
          <LinearGradient colors={pro ? ["#3a2a0c", "#1d1606"] : ["#f6c45f", "#e39a2e"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pro}>
            <Image source={require("../../../assets/renders/key.webp")} style={styles.proImg} contentFit="contain" />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h3" style={{ color: pro ? "#f6c45f" : "#2a1a00" }}>{pro ? "У тебя Pro" : "UniHelper Pro"}</Txt>
              <Txt v="small" style={{ color: pro ? "rgba(246,196,95,0.8)" : "rgba(42,26,0,0.75)" }}>
                {pro ? (me?.planExpiresAt ? trf("действует до #", fmtDate(me.planExpiresAt)) : "действует") : "Все функции без ограничений"}
              </Txt>
            </View>
            <Icon name="chevron" size={20} color={pro ? "#f6c45f" : "#2a1a00"} />
          </LinearGradient>
        </Press>
      </Animated.View>

      {GROUPS.map((g, gi) => (
        <Animated.View key={g.title} entering={FadeInDown.delay(130 + gi * 60).duration(450)} style={{ gap: 8 }}>
          <Txt v="eyebrow" style={{ marginLeft: 4 }}>{g.title}</Txt>
          <Card style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
            {g.items.map((s, i) => <Row key={s.key} icon={s.icon} text={s.title} sub={s.sub} onPress={() => go(s)} last={i === g.items.length - 1} web={!!s.web} />)}
          </Card>
        </Animated.View>
      ))}

      <Animated.View entering={FadeInDown.delay(380).duration(450)} style={{ gap: 8 }}>
        <Txt v="eyebrow" style={{ marginLeft: 4 }}>Оформление</Txt>
        <Segmented<Mode> items={[{ key: "system", label: "Как в системе" }, { key: "light", label: "Утро" }, { key: "dark", label: "Ночь" }]} value={mode} onChange={setMode} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(400).duration(450)} style={{ gap: 8 }}>
        <Txt v="eyebrow" style={{ marginLeft: 4 }}>Язык</Txt>
        <Segmented<Lang> items={LANG_OPTIONS} value={lang} onChange={setLang} noTranslate />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(410).duration(450)} style={{ gap: 8 }}>
        <Txt v="eyebrow" style={{ marginLeft: 4 }}>Напоминания</Txt>
        <ReminderSettingsCard />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(415).duration(450)} style={{ gap: 8 }}>
        <Txt v="eyebrow" style={{ marginLeft: 4 }}>Приватность</Txt>
        <ConsentRow />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(420).duration(450)}>
        <Card style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
          <Row icon="send" text="Наш Telegram-канал" onPress={() => Linking.openURL(SOCIAL.telegram)} />
          <Row icon="instagram" text="Наш Instagram" onPress={() => Linking.openURL(SOCIAL.instagram)} />
          <Row icon="globe" text="Открыть сайт в браузере" onPress={() => Linking.openURL(`${SITE}/dashboard`)} />
          <Row icon="logout" text="Выйти" danger onPress={out} last />
        </Card>
      </Animated.View>
      <Press onPress={() => openSite("/privacy", "Конфиденциальность")} haptic="select" style={{ alignSelf: "center", paddingVertical: 8 }}>
        <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>UniHelper {Constants.expoConfig?.version ?? ""} · Конфиденциальность</Txt>
      </Press>
    </Screen>
  );
}

function Stat({ label, value, coin, onPress }: { label: string; value: string; coin?: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} haptic="select" style={styles.stat}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        {coin && <Image source={require("../../../assets/renders/coin.webp")} style={{ width: 20, height: 20 }} contentFit="contain" />}
        <Txt v="h3" color="white">{value}</Txt>
      </View>
      <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }} numberOfLines={1}>{label}</Txt>
    </Press>
  );
}

function Row({ icon, text, sub, onPress, last, danger, web }: { icon: IconName; text: string; sub?: string; onPress: () => void; last?: boolean; danger?: boolean; web?: boolean }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} scale={0.98} haptic="select" style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <View style={[styles.ico, { backgroundColor: danger ? t.badBg : t.infoBg }]}><Icon name={icon} size={19} color={danger ? t.bad : t.accent} /></View>
      <View style={{ flex: 1 }}>
        <Txt v="title" style={danger ? { color: t.bad } : undefined}>{text}</Txt>
        {sub ? <Txt v="tiny" color="faint" numberOfLines={1}>{sub}</Txt> : null}
      </View>
      {!danger && <Icon name={web ? "external" : "chevron"} size={web ? 15 : 18} color={t.faint} />}
    </Press>
  );
}

const styles = StyleSheet.create({
  ava: { width: 58, height: 58, borderRadius: 29 },
  avaPen: { position: "absolute", right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#14214d" },
  edit: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
  stat: { flex: 1, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)", paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  pro: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, padding: 16, paddingLeft: 96, minHeight: 84, overflow: "hidden" },
  proImg: { position: "absolute", left: 6, top: -6, width: 92, height: 92 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 6 },
  ico: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
