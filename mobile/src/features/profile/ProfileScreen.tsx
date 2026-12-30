import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Diary } from "@/lib/diary";
import { isParentAccount } from "@/lib/familyForm";
import { majorsLabel } from "@/lib/majorsLabel";
import { scoreProfile } from "@/lib/scoring/strength";
import { LEVEL_TITLE } from "~/lib/levels";
import type { Profile } from "@/lib/types";
import { tr } from "~/i18n";
import { refresh, useData, type Me } from "~/lib/data";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Ring } from "~/ui/Ring";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { AvatarSheet } from "~/features/avatar/AvatarSheet";
import { useMyAvatar } from "~/features/avatar/store";
import { ParentsCard } from "~/features/family/ParentsCard";
import { Avatar } from "~/ui/Avatar";
import { schoolLinks, type SchoolLink } from "~/features/school/api";
import { AccountCard, DeleteAccount, TelegramCard } from "./Account";
import { Certificates } from "./Certificates";
import { Glyph } from "./glyphs";
import { GradesCard, SchoolCard } from "./GradesCard";
import { LanguagesCard } from "./Languages";
import { Page, Rise, TopBar } from "./kit";

// Профиль — нативно, как /profile сайта: кто я и сила профиля, оценки по предметам (eMaktab, EMIS, фото, вручную),
// дневник и автообновление, сертификаты IELTS/SAT, другие языки, родители, Telegram, аккаунт и удаление.
// Анкету (класс, город, GPA, тесты, страны, контакты) правит экран /quiz.

const gradeLabel = (g: number) => (g <= 11 ? `${g} класс` : `${g - 11} курс`);

export function ProfileScreen() {
  const { me, loading } = useData();
  const [links, setLinks] = useState<SchoolLink[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pulling, setPulling] = useState(false);
  const loadLinks = useCallback(() => { schoolLinks().then(setLinks).catch(() => {}); }, []);
  // Вернулись с экрана входа в eMaktab/EMIS или редактора — свежие данные и сессии дневника.
  useFocusEffect(useCallback(() => { loadLinks(); }, [loadLinks]));

  const onRefresh = async () => {
    setPulling(true);
    await refresh();
    loadLinks();
    setReloadKey((k) => k + 1);
    setPulling(false);
  };

  const profile = (me?.data.profile ?? null) as Profile | null;
  const diary = ((me?.data as Record<string, unknown> | undefined)?.diary ?? null) as Diary | null;
  const parent = isParentAccount(me?.data as Record<string, unknown> | undefined);

  return (
    <Page onRefresh={() => void onRefresh()} refreshing={pulling || (loading && !me)}>
      <TopBar />
      {!me ? (
        <Loading />
      ) : (
        <>
          <Rise i={0}><Hero me={me} profile={profile} /></Rise>
          {profile ? (
            <>
              <Rise i={1}><GradesCard profile={profile} /></Rise>
              <Rise i={2}><SchoolCard diary={diary} links={links} onChanged={loadLinks} /></Rise>
              <Rise i={3}><Certificates profile={profile} /></Rise>
              <Rise i={4}><LanguagesCard profile={profile} /></Rise>
              <Rise i={5}><ParentsCard reloadKey={reloadKey} /></Rise>
            </>
          ) : parent ? (
            <Rise i={1}>
              <Card style={{ gap: 12 }}>
                <Txt v="h3">Кабинет родителя</Txt>
                <Txt v="small" color="muted">Прогресс ребёнка: сила профиля, моки, план поступления, уроки и подобранные вузы.</Txt>
                <Button title="Открыть кабинет родителя" onPress={() => router.push("/parent")} />
              </Card>
            </Rise>
          ) : null}
          <Rise i={6}><TelegramCard /></Rise>
          <Rise i={7}><AccountCard me={me} /></Rise>
          <Rise i={8}><DeleteAccount /></Rise>
        </>
      )}
    </Page>
  );
}

function Hero({ me, profile }: { me: Me; profile: Profile | null }) {
  const name = me.data.contact?.fullName || me.user.name || me.user.email || tr("Ученик");
  const s = useMemo(() => (profile ? scoreProfile(profile) : null), [profile]);
  const meta = profile ? [tr(gradeLabel(profile.grade)), profile.city, majorsLabel(profile)].filter(Boolean).join(" · ") : null;
  // Аватар — как в профиле сайта: рисунок, фото из Telegram/Google, своё фото или буквы (лист выбора снизу).
  const { avatar } = useMyAvatar();
  const [avatarOpen, setAvatarOpen] = useState(false);
  return (
    <Card enamel="navy" style={{ gap: 16 }}>
      <AvatarSheet open={avatarOpen} onClose={() => setAvatarOpen(false)} name={name} />
      <View style={styles.who}>
        <Press onPress={() => setAvatarOpen(true)} haptic="select" accessibilityRole="button" accessibilityLabel="Сменить аватар" style={styles.ava}>
          <Avatar avatar={avatar} name={name} size={58} />
          <View style={styles.avaPen}><Glyph name="pen" size={11} color="#2f62e8" /></View>
        </Press>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h2" color="white" numberOfLines={2} noTranslate>{name}</Txt>
          {meta ? <Txt v="small" style={{ color: "rgba(255,255,255,0.7)" }} numberOfLines={2} noTranslate>{meta}</Txt> : null}
        </View>
      </View>
      {s ? (
        <View style={styles.strength}>
          <Ring value={s.score} size={112} stroke={10} />
          <View style={{ flex: 1, gap: 6 }}>
            <Txt v="eyebrow" style={{ color: "#a9bcff" }}>Сила профиля</Txt>
            <Txt v="title" color="white">{LEVEL_TITLE[s.overall]}</Txt>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)" }}>из 100 · не шанс поступления</Txt>
          </View>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Txt style={{ color: "rgba(255,255,255,0.82)" }}>Заполни анкету — посчитаем силу профиля, подберём вузы и план. Это пара минут.</Txt>
          <Button title="Заполнить анкету" onPress={() => router.push("/quiz")} />
        </View>
      )}
      {s?.tips.length ? (
        <View style={{ gap: 8 }}>
          <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>Что поднимет силу профиля</Txt>
          {s.tips.map((tip, i) => (
            <View key={i} style={styles.tip}>
              <View style={styles.tipNum}><Txt v="tiny" style={{ color: "#14214d" }}>{i + 1}</Txt></View>
              <Txt v="small" style={{ flex: 1, color: "rgba(255,255,255,0.88)" }}>{tip}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      {profile ? (
        <Press onPress={() => router.push("/quiz")} haptic="select" scale={0.97} accessibilityRole="button" style={[styles.edit, { borderColor: "rgba(255,255,255,0.18)" }]}>
          <Glyph name="pen" size={16} color="#fff" />
          <Txt v="small" color="white">Изменить анкету</Txt>
        </Press>
      ) : null}
    </Card>
  );
}

function Loading() {
  return (
    <>
      <Card enamel="navy" style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}><Skeleton w={58} h={58} r={29} /><View style={{ flex: 1, gap: 8 }}><Skeleton w="70%" h={22} /><Skeleton w="45%" h={12} /></View></View>
        <Skeleton h={112} r={20} />
      </Card>
      {[0, 1, 2].map((i) => (
        <Card key={i} style={{ gap: 12 }}><Skeleton w="45%" h={18} /><Skeleton h={14} /><Skeleton h={54} r={16} /></Card>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: 14 },
  ava: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" },
  avaPen: { position: "absolute", right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#14214d" },
  strength: { flexDirection: "row", alignItems: "center", gap: 16 },
  tip: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  tipNum: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#ffb38a", alignItems: "center", justifyContent: "center", marginTop: 1 },
  edit: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, borderRadius: 14, borderWidth: 1, backgroundColor: "rgba(255,255,255,0.08)" },
});
