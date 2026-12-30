import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Skeleton } from "~/ui/Skeleton";
import { Txt } from "~/ui/Txt";
import { C } from "./api";
import { KIND_GLYPH, MoreBtn, kindLabel } from "./cards";
import { go, goBack, timeAgo } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Btn, Chips, EmptyState, Meta, Note, Panel, Tag } from "./kit";
import { paths } from "./nav";
import { usePostActions } from "./postActions";
import { Shell } from "./Shell";
import { getCommunity, loadMe, rememberPosts, useCommunity } from "./store";

// Проект «ищу команду», «учимся вместе» или вопрос целиком: кого ищут, автор, «Написать» с черновиком первого сообщения.

export function ProjectScreen() {
  const { t } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useCommunity();
  const [missing, setMissing] = useState(false);
  const p = c.posts[id] ?? null;
  const authorBlocked = Boolean(p?.author && c.blocked.includes(p.author.userId));

  const reload = useCallback(async () => {
    const r = await C.posts();
    if (r.ok) rememberPosts(r.data.items);
    if (!r.ok || !r.data.items.some((x) => x.id === id)) setMissing(true);
  }, [id]);
  // Открыли по ссылке (нет в памяти) — подгружаем ленту и ищем публикацию.
  useEffect(() => {
    if (!getCommunity().me) void loadMe();
    if (getCommunity().posts[id]) return;
    let off = false;
    C.posts().then((r) => {
      if (off) return;
      if (r.ok) rememberPosts(r.data.items);
      if (!r.ok || !r.data.items.some((x) => x.id === id)) setMissing(true);
    });
    return () => { off = true; };
  }, [id]);
  const acts = usePostActions(reload, { onDeleted: goBack });

  if (!p || authorBlocked) {
    return (
      <Shell>
        {missing || authorBlocked ? (
          <EmptyState glyph="rocket" title="Публикация недоступна" text="Её удалили, скрыл модератор, или автор заблокирован." action={<Btn title="К комьюнити" kind="ghost" onPress={goBack} />} />
        ) : (
          <Card style={{ gap: 12 }}><Skeleton w="30%" h={12} /><Skeleton w="85%" h={24} /><Skeleton w="95%" /><Skeleton w="90%" /><Skeleton w="60%" /></Card>
        )}
      </Shell>
    );
  }

  const closed = p.status === "closed";
  return (
    <Shell right={<MoreBtn onPress={() => acts.openMenu(p)} />}>
      <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 12 }}>
        <View style={styles.row}>
          <Tag text={kindLabel(p.kind)} glyph={KIND_GLYPH[p.kind]} fg={t.accent} bg={t.infoBg} />
          {closed ? <Tag text="набор закрыт" fg={t.muted} bg={t.fill} glyph="lock" /> : <Tag text="набор открыт" fg={t.good} bg={t.goodBg} />}
          <Txt v="tiny" color="faint">{timeAgo(p.createdAt)}</Txt>
        </View>
        <Txt v="h2" noTranslate>{p.title}</Txt>
      </Animated.View>

      <Panel delay={80}>
        <Txt noTranslate selectable>{p.body}</Txt>
      </Panel>

      {p.roles.length > 0 && (
        <Panel delay={140}>
          <View style={styles.row}><Glyph name="people" size={17} color={t.accent} width={2.2} /><Txt v="eyebrow">Ищем</Txt></View>
          <Chips items={p.roles} tone="accent" />
        </Panel>
      )}

      {p.author && (
        <Panel delay={200} onPress={() => go(paths.member(p.author!.userId))} label={p.author.name} style={styles.author}>
          <Avatar name={p.author.name} id={p.author.userId} avatar={p.author.avatar} size={46} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="tiny" color="faint">{p.mine ? "Автор — ты" : "Автор"}</Txt>
            <Txt v="title" noTranslate numberOfLines={1}>{p.author.name}</Txt>
            <Meta p={p.author} />
          </View>
          <Glyph name="chevron" size={18} color={t.faint} />
        </Panel>
      )}

      {p.mine ? (
        <View style={{ gap: 10 }}>
          <Btn title={closed ? "Открыть набор снова" : "Закрыть набор"} glyph={closed ? "unlock" : "lock"} kind="ghost" onPress={() => void acts.toggle(p)} />
          <Btn title="Удалить публикацию" glyph="trash" kind="danger" onPress={() => acts.remove(p)} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {p.author && !closed && (c.hasCard ? (
            <Btn title={p.kind === "question" ? "Ответить автору" : "Написать автору"} glyph="chat" loading={acts.busy === p.id} onPress={() => void acts.write(p)} />
          ) : (
            <Note kind="plain" glyph="user" action={<Btn small title="Создать карточку" onPress={() => go(paths.card())} style={{ alignSelf: "flex-start", marginLeft: 26 }} />}>
              Чтобы написать автору, создай карточку участника.
            </Note>
          ))}
          {closed && <Note kind="plain" glyph="lock">Автор закрыл набор — новых участников пока не ищут.</Note>}
          <Btn kind="ghost" title="Пожаловаться" glyph="flag" onPress={() => acts.safety.report({ type: "post", id: p.id, blockable: p.author ? { userId: p.author.userId, name: p.author.name } : undefined })} />
        </View>
      )}
      {!p.mine && !closed && c.hasCard && p.author && (
        <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Первое сообщение уже подставлено — допиши, чем можешь помочь. Телефон и адрес не нужны.</Txt>
      )}
      {acts.sheets}
    </Shell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  author: { flexDirection: "row", alignItems: "center", gap: 12 },
});
