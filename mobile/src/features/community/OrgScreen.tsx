import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { withoutBlockedPeople } from "@/lib/communityView";
import { tr, trf } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { C, errText, type OrgRes } from "./api";
import { MoreBtn, orgKindLabel } from "./cards";
import { go, plural, toast } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Btn, EmptyState, Meta, Note, Panel, Tag } from "./kit";
import { paths } from "./nav";
import { useSafety } from "./safety";
import { ActionSheet } from "./sheets";
import { Shell } from "./Shell";
import { loadChats, rememberProfiles, useCommunity } from "./store";
import { needCardAlert } from "./tabs";

// Организация (клуб, олимпиадная команда, волонтёрство…): описание, участники, вступить/выйти, общий чат.

export function OrgScreen() {
  const { t } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useCommunity();
  const safety = useSafety();
  const [d, setD] = useState<OrgRes | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pulling, setPulling] = useState(false);

  const load = useCallback(async () => {
    const r = await C.org(id);
    if (r.ok) { setD(r.data); rememberProfiles(r.data.members.map((m) => m.profile)); }
    else setD((prev) => (r.status === 404 || r.status === 400 ? null : prev ?? null));
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const openChat = (chatId: string, name: string) => go(paths.chat(chatId, { title: name, kind: "org", org: id }));

  async function join() {
    if (!d) return;
    if (!c.hasCard) return needCardAlert();
    setBusy(true);
    const r = await C.orgAction(id, "join");
    setBusy(false);
    if (!r.ok) {
      if (r.error === "no_profile") return needCardAlert(r.message);
      return Alert.alert(tr("Не получилось"), tr(errText(r)));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    void loadChats();
    void load();
    if (r.data.chatId) openChat(r.data.chatId, d.org.name);
  }

  function leave() {
    if (!d) return;
    Alert.alert(trf("Выйти из «#»?", d.org.name), tr("Ты пропадёшь из участников и общего чата. Вернуться можно в любой момент."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Выйти"),
        style: "destructive",
        onPress: async () => {
          const r = await C.orgAction(id, "leave");
          if (!r.ok) return Alert.alert(tr("Не получилось"), tr(errText(r)));
          toast("Ты вышел(а) из организации");
          void loadChats();
          void load();
        },
      },
    ]);
  }

  if (d === undefined) {
    return (
      <Shell>
        <Card enamel="navy" style={{ gap: 12 }}><Skeleton w={64} h={64} r={20} /><Skeleton w="70%" h={24} /><Skeleton w="40%" h={12} /></Card>
        <Card style={{ gap: 10 }}><Skeleton w="95%" /><Skeleton w="90%" /><Skeleton w="60%" /></Card>
      </Shell>
    );
  }
  if (d === null) {
    return (
      <Shell>
        <EmptyState glyph="people" title="Организация не найдена" text="Возможно, её удалили или ссылка неверная." action={<Btn title="К комьюнити" kind="ghost" onPress={() => router.replace(paths.hub("orgs") as Href)} />} />
      </Shell>
    );
  }

  const o = d.org;
  const members = withoutBlockedPeople(d.members.map((m) => ({ ...m, userId: m.profile.userId })), c.blocked);
  return (
    <Shell right={!o.isOwner ? <MoreBtn onPress={() => setMenu(true)} /> : undefined} onRefresh={async () => { setPulling(true); await load(); setPulling(false); }} refreshing={pulling}>
      <Animated.View entering={FadeInDown.duration(420)}>
        <Card enamel="navy" style={{ gap: 12 }}>
          <View style={styles.row}>
            <Avatar name={o.name} id={o.id} size={62} org />
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>{orgKindLabel(o.kind)}</Txt>
              {o.verified ? (
                <Tag text="проверена модератором" glyph="verified" fg={NIGHT.good} bg={NIGHT.goodBg} />
              ) : (
                <Tag text="не проверена" fg="rgba(255,255,255,0.75)" bg="rgba(255,255,255,0.1)" />
              )}
            </View>
          </View>
          <Txt v="h2" color="white" noTranslate>{o.name}</Txt>
          <View style={styles.row}>
            {o.city ? <><Glyph name="pin" size={15} color="rgba(255,255,255,0.7)" /><Txt v="small" noTranslate style={{ color: "rgba(255,255,255,0.75)" }}>{o.city}</Txt></> : null}
            <Glyph name="people" size={15} color="rgba(255,255,255,0.7)" />
            <Txt v="small" style={{ color: "rgba(255,255,255,0.75)" }}>{`${o.members} ${plural(o.members, ["участник", "участника", "участников"])}`}</Txt>
          </View>
        </Card>
      </Animated.View>

      <Panel delay={80}>
        <Txt v="eyebrow">Чем занимаются</Txt>
        <Txt noTranslate selectable>{o.description}</Txt>
      </Panel>

      {o.isMember ? (
        <View style={{ gap: 10 }}>
          {d.chatId && <Btn title="Открыть общий чат" glyph="chat" onPress={() => openChat(d.chatId!, o.name)} />}
          {o.isOwner ? (
            <Note kind="good" glyph="star">Ты создатель. Модератор может отметить организацию как проверенную.</Note>
          ) : (
            <Btn title="Выйти из организации" glyph="door" kind="ghost" onPress={leave} />
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Btn title="Вступить" glyph="plus" loading={busy} onPress={() => void join()} />
          <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>После вступления откроется общий чат участников. Выйти можно в любой момент.</Txt>
        </View>
      )}

      <View style={{ gap: 10 }}>
        <Txt v="h3">Участники</Txt>
        {members.length === 0 ? (
          <Txt v="small" color="muted">Пока никого не видно.</Txt>
        ) : (
          members.map((m, i) => (
            <Panel key={m.userId} delay={120 + i * 40} onPress={() => go(paths.member(m.userId))} label={m.profile.name} style={styles.member}>
              <Avatar name={m.profile.name} id={m.userId} avatar={m.profile.avatar} size={42} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View style={styles.row}>
                  <Txt v="title" noTranslate numberOfLines={1} style={{ flexShrink: 1 }}>{m.profile.name}</Txt>
                  {m.role === "owner" && <Tag text="создатель" fg={t.accent} bg={t.infoBg} />}
                  {m.userId === c.me?.profile?.userId && <Tag text="это ты" fg={t.good} bg={t.goodBg} />}
                </View>
                <Meta p={m.profile} />
              </View>
              <Glyph name="chevron" size={18} color={t.faint} />
            </Panel>
          ))
        )}
      </View>

      <ActionSheet open={menu} onClose={() => setMenu(false)} title={o.name} titleUser actions={[
        { label: "Пожаловаться на организацию", glyph: "flag", danger: true, onPress: () => safety.report({ type: "org", id: o.id }) },
        ...(o.isMember && !o.isOwner ? [{ label: "Выйти из организации", glyph: "door" as const, onPress: leave }] : []),
      ]} />
      {safety.sheet}
    </Shell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  member: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
});
