import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { C } from "./api";
import { go, goBack } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Btn, Chips, EmptyState, Meta, Note, Panel, RoundBtn } from "./kit";
import { openDirect, paths } from "./nav";
import { confirmUnblock, useSafety } from "./safety";
import { ActionSheet } from "./sheets";
import { Shell } from "./Shell";
import { getCommunity, loadMe, rememberProfiles, useCommunity } from "./store";
import { needCardAlert } from "./tabs";
import { FriendButton } from "~/features/friends/FriendButton";

// Карточка участника: кто, что ищет, навыки. Контактов нет — только «Написать» внутри UniHelper, жалоба и блокировка.

export function MemberScreen() {
  const { t } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useCommunity();
  const safety = useSafety();
  const [missing, setMissing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const isMe = c.me?.profile?.userId === id;
  const p = isMe ? c.me?.profile ?? null : c.profiles[id] ?? null;
  const blocked = c.blocked.includes(id);

  // Открыли по ссылке (нет в памяти) — берём одну карточку; старый сервер без ?id= — ищем среди видимых в поиске.
  useEffect(() => {
    if (!getCommunity().me) void loadMe();
    if (getCommunity().profiles[id]) return;
    let off = false;
    (async () => {
      const one = await C.person(id);
      if (off) return;
      if (one.ok && one.data.item) rememberProfiles([one.data.item]);
      else {
        const r = await C.people("", "");
        if (off) return;
        if (r.ok) rememberProfiles(r.data.items);
      }
      if (!getCommunity().profiles[id] && getCommunity().me?.profile?.userId !== id) setMissing(true);
    })();
    return () => { off = true; };
  }, [id]);

  async function write() {
    if (!p) return;
    if (!c.hasCard) return needCardAlert();
    setBusy(true);
    const e = await openDirect(p.userId, p.name);
    setBusy(false);
    if (e) Alert.alert(tr("Чат не открылся"), tr(e));
  }

  if (!p) {
    return (
      <Shell>
        {missing ? (
          <EmptyState glyph="user" title="Карточка недоступна" text="Участник удалил карточку, её скрыл модератор, или кто-то из вас заблокировал другого." action={<Btn title="К комьюнити" kind="ghost" onPress={goBack} />} />
        ) : (
          <Card enamel="navy" style={{ alignItems: "center", gap: 12 }}>
            <Skeleton w={84} h={84} r={42} /><Skeleton w="50%" h={22} /><Skeleton w="35%" h={12} />
          </Card>
        )}
      </Shell>
    );
  }

  return (
    <Shell right={!isMe ? <RoundBtn glyph="more" label="Ещё" onPress={() => setMenu(true)} /> : undefined}>
      <Animated.View entering={FadeInDown.duration(420)}>
        <Card enamel="navy" style={{ alignItems: "center", gap: 10, paddingVertical: 26 }}>
          <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={88} />
          <Txt v="h2" color="white" noTranslate style={{ textAlign: "center" }}>{p.name}</Txt>
          <Meta p={p} color="white" style={{ opacity: 0.75, textAlign: "center" }} />
          {isMe && <Txt v="tiny" style={{ color: "rgba(255,255,255,0.65)" }}>Так тебя видят другие участники</Txt>}
        </Card>
      </Animated.View>

      {blocked && (
        <Note kind="warn" glyph="ban" action={<Btn small kind="ghost" title="Разблокировать" onPress={() => confirmUnblock(p.userId, p.name)} style={{ alignSelf: "flex-start", marginLeft: 26 }} />}>
          Ты заблокировал(а) этого участника: вы не видите друг друга в комьюнити и не можете переписываться.
        </Note>
      )}

      {p.lookingFor ? (
        <Panel delay={80}>
          <View style={styles.row}><Glyph name="search" size={17} color={t.accent} width={2.2} /><Txt v="eyebrow">Ищет</Txt></View>
          <Txt noTranslate>{p.lookingFor}</Txt>
        </Panel>
      ) : null}
      {p.bio ? (
        <Panel delay={140}>
          <View style={styles.row}><Glyph name="user" size={17} color={t.accent} width={2.2} /><Txt v="eyebrow">О себе</Txt></View>
          <Txt noTranslate>{p.bio}</Txt>
        </Panel>
      ) : null}
      {p.skills.length > 0 && (
        <Panel delay={200}>
          <View style={styles.row}><Glyph name="spark" size={17} color={t.accent} width={2.2} /><Txt v="eyebrow">Навыки</Txt></View>
          <Chips items={p.skills} />
        </Panel>
      )}
      {!p.lookingFor && !p.bio && !p.skills.length && <Txt v="small" color="faint" style={{ textAlign: "center" }}>Участник пока ничего о себе не написал.</Txt>}

      {isMe ? (
        <Btn title="Изменить карточку" glyph="pen" onPress={() => go(paths.card())} />
      ) : !blocked ? (
        <View style={{ gap: 10 }}>
          <Btn title="Написать" glyph="chat" loading={busy} onPress={() => void write()} />
          <FriendButton userId={p.userId} hasCard={c.hasCard} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn kind="ghost" title="Пожаловаться" glyph="flag" style={{ flex: 1 }} onPress={() => safety.report({ type: "profile", id: p.userId, blockable: { userId: p.userId, name: p.name } })} />
            <Btn kind="danger" title="Заблокировать" glyph="ban" style={{ flex: 1 }} onPress={() => safety.block(p.userId, p.name)} />
          </View>
        </View>
      ) : null}

      <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Контакты в комьюнити не показываются — общение только внутри UniHelper.</Txt>

      <ActionSheet open={menu} onClose={() => setMenu(false)} title={p.name} titleUser actions={[
        { label: "Пожаловаться", glyph: "flag", danger: true, onPress: () => safety.report({ type: "profile", id: p.userId, blockable: blocked ? undefined : { userId: p.userId, name: p.name } }) },
        blocked
          ? { label: "Разблокировать", glyph: "unlock", onPress: () => confirmUnblock(p.userId, p.name) }
          : { label: "Заблокировать", glyph: "ban", danger: true, hint: "Вы перестанете видеть друг друга", onPress: () => safety.block(p.userId, p.name) },
      ]} />
      {safety.sheet}
    </Shell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
