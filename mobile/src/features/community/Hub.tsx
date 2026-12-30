import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "~/theme/ThemeProvider";
import { Floating, Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { loadFriends, useFriends } from "~/features/friends/api";
import { goBack, go } from "./format";
import { CardSkeletons, Note, Pills, RoundBtn } from "./kit";
import { MyCard } from "./MyCard";
import { paths } from "./nav";
import { useLivePoll } from "./safety";
import { loadChats, loadMe, refreshAll, useCommunity } from "./store";
import { AllTab, ChatsTab, OrgsTab, PeopleTab, PostsTab } from "./tabs";

// Комьюнити (как /community на сайте): моя карточка, проекты «ищу команду» и вопросы, люди, организации с общим чатом
// и личные сообщения. Участники — несовершеннолетние: общение только внутри UniHelper, жалобы и блокировки — везде.

type Tab = "posts" | "all" | "people" | "orgs" | "chats";
const TABS: Tab[] = ["posts", "all", "people", "orgs", "chats"];
const BALLOON_BLUE = require("../../../assets/renders/balloon-blue.webp");
const BALLOON_ORANGE = require("../../../assets/renders/balloon-orange.webp");

export function CommunityHub() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.includes(params.tab as Tab) ? (params.tab as Tab) : "posts");
  const [pulling, setPulling] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const tabsY = useRef(0);
  const scrollY = useRef(0);
  const c = useCommunity();

  const friends = useFriends();
  useFocusEffect(useCallback(() => { void loadMe(); void loadChats(); void loadFriends(); }, []));
  // Список чатов и число непрочитанных: на вкладке чатов — чаще, иначе — реже (как на сайте, 15 с).
  useLivePoll(loadChats, tab === "chats" ? 8000 : 20000);

  const pick = (k: Tab, reveal = false) => {
    setTab(k);
    if (k === "chats") void loadChats();
    // Лента прокручена ниже вкладок — показываем новую вкладку с начала.
    if (reveal || scrollY.current > tabsY.current) requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, tabsY.current - 12), animated: true }));
  };
  const onRefresh = async () => {
    setPulling(true);
    await Promise.all([loadMe(), loadChats(), refreshAll()]);
    setPulling(false);
  };
  const hasCard = c.hasCard;

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={100}
        contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={t.accent} colors={[t.blue]} progressBackgroundColor={t.surface} />}
      >
        <View style={styles.bar}>
          <RoundBtn glyph="back" label="Назад" onPress={goBack} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <RoundBtn glyph="people" label="Друзья" badge={friends.data?.incoming.length} onPress={() => go("/community/friends")} />
            <RoundBtn glyph="chat" label="Мои чаты" badge={c.unread} onPress={() => pick("chats", true)} />
            <RoundBtn glyph="user" label="Моя карточка" onPress={() => go(paths.card())} />
          </View>
        </View>

        <View>
          <Animated.View entering={FadeInDown.duration(480)} style={{ gap: 8, paddingRight: 92 }}>
            <Txt v="eyebrow">Комьюнити</Txt>
            <Txt v="h1">Найди <Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 40 }}>команду</Txt> для проекта</Txt>
          </Animated.View>
          <Txt v="small" color="muted" style={{ marginTop: 8 }}>Школьники и студенты, которые тоже поступают за рубеж: проекты, олимпиадные команды, клубы и волонтёрство.</Txt>
          <View style={styles.balloons} pointerEvents="none">
            <View style={{ position: "absolute", right: 34, top: 0 }}><Floating source={BALLOON_BLUE} w={58} h={78} amp={8} /></View>
            <View style={{ position: "absolute", right: 0, top: 30 }}><Floating source={BALLOON_ORANGE} w={46} h={62} amp={6} delay={900} /></View>
          </View>
        </View>

        <MyCard />

        <Animated.View entering={FadeInDown.delay(120).duration(420)}>
          <Note kind="info" glyph="shield">Общайся внутри UniHelper. Не отправляй телефон, адрес, пароли и фото документов. Если кто-то ведёт себя странно — нажми «Пожаловаться» или заблокируй: модератор проверит.</Note>
        </Animated.View>

        <View onLayout={(e) => { tabsY.current = e.nativeEvent.layout.y; }}>
          <Pills<Tab>
            value={tab}
            onChange={pick}
            items={[
              { key: "posts", label: "Проекты", glyph: "rocket" },
              { key: "all", label: "Все", glyph: "people" },
              { key: "people", label: "Люди", glyph: "people" },
              { key: "orgs", label: "Организации", glyph: "flag" },
              { key: "chats", label: "Чаты", glyph: "chat", badge: c.unread },
            ]}
          />
        </View>

        {c.me || c.meError ? (
          tab === "posts" ? <PostsTab hasCard={hasCard} />
            : tab === "all" ? <AllTab />
            : tab === "people" ? <PeopleTab hasCard={hasCard} />
              : tab === "orgs" ? <OrgsTab hasCard={hasCard} />
                : <ChatsTab onPeople={() => pick("people", true)} />
        ) : (
          <CardSkeletons n={2} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  balloons: { position: "absolute", right: -6, top: -4, width: 100, height: 110 },
});
