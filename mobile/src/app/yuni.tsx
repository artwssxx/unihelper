import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Icon } from "~/ui/Icon";
import { Press } from "~/ui/Press";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";

type Msg = { role: "user" | "assistant"; content: string };
const KEY = "uh-yuni-v1";
const SUGGEST = ["Хватит ли мне IELTS 6,5?", "С чего начать подготовку к гранту?", "Что подтянуть в первую очередь?", "Какие сроки подачи у моих вузов?"];

export default function Yuni() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const { me } = useData();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const { q } = useLocalSearchParams<{ q?: string }>();
  useEffect(() => { if (q) setText(q); }, [q]);
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Msg>>(null);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => v && setMsgs(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { AsyncStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))).catch(() => {}); }, [msgs]);

  const send = async (q: string) => {
    const content = q.trim();
    if (!content || busy || !me?.data.profile) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs([...next, { role: "assistant", content: "" }]); setText(""); setBusy(true);
    try {
      const res = await api("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile: me.data.profile, messages: next.slice(-16) }) });
      if (res.status === 429) throw new Error("limit");
      if (!res.ok || !res.body) throw new Error("fail");
      const reader = res.body.getReader(); const dec = new TextDecoder(); let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...next, { role: "assistant", content: acc }]);
      }
    } catch (e) {
      setMsgs([...next, { role: "assistant", content: e instanceof Error && e.message === "limit" ? "На сегодня сообщения закончились. Возвращайся завтра — или открой больше в магазине UniCoins на сайте." : "Не получилось ответить. Проверь интернет и попробуй ещё раз." }]);
    } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Sky />
      <View style={[styles.head, { paddingTop: ins.top + 10, borderBottomColor: t.line }]}>
        <Press onPress={() => router.back()} haptic="select" accessibilityLabel="Назад" style={{ width: 36, height: 44, justifyContent: "center" }}>
          <Icon name="back" size={22} color={t.accent} />
        </Press>
        <Image source={require("../../assets/renders/fox.webp")} style={styles.ava} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <Txt v="h3">Юни</Txt>
          <Txt v="tiny" color="faint">{busy ? "печатает…" : "ИИ-советник · отвечает с учётом твоего профиля"}</Txt>
        </View>
        {msgs.length > 0 && <Press onPress={() => setMsgs([])} haptic="select"><Txt v="small" color="accent">Очистить</Txt></Press>}
      </View>
      <FlatList
        ref={list}
        data={msgs}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 16, flexGrow: 1 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={<Empty onPick={send} />}
        renderItem={({ item }) => <Bubble m={item} />}
      />
      <View style={[styles.inputBar, { paddingBottom: ins.bottom + 12, borderTopColor: t.line }]}>
        <View style={[styles.input, { backgroundColor: t.surface, borderColor: t.line2 }]}>
          <TextInput value={text} onChangeText={setText} placeholder="Спроси Юни…" placeholderTextColor={t.faint} multiline style={{ flex: 1, color: t.ink, fontFamily: FONT.regular, fontSize: 15, maxHeight: 120, paddingVertical: 10 }} />
          <Press onPress={() => send(text)} haptic="medium" disabled={busy || !text.trim()} style={[styles.send, { backgroundColor: text.trim() ? t.blue : t.fill }]}>
            <Icon name="send" size={18} color={text.trim() ? "#fff" : t.faint} />
          </Press>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Empty({ onPick }: { onPick: (q: string) => void }) {
  const { t } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: "flex-end", gap: 10 }}>
      <Animated.View entering={FadeInDown.duration(500)}>
        <Txt v="h2">Привет! Я Юни —{"\n"}помогу с <Txt v="h2" serif style={{ color: t.acc }}>поступлением</Txt></Txt>
        <Txt color="muted" style={{ marginTop: 8 }}>Отвечаю с учётом твоего профиля и подборки. Дедлайны и суммы не выдумываю: если данных нет, отправлю на официальный сайт.</Txt>
      </Animated.View>
      {SUGGEST.map((s, i) => (
        <Animated.View key={s} entering={FadeInDown.delay(120 + i * 70).duration(420)}>
          <Press onPress={() => onPick(s)} scale={0.98} style={[styles.sugg, { backgroundColor: t.surface, borderColor: t.line }]}>
            <Txt v="title" style={{ flex: 1 }}>{s}</Txt><Icon name="chevron" size={18} color={t.faint} />
          </Press>
        </Animated.View>
      ))}
    </View>
  );
}

function Bubble({ m }: { m: Msg }) {
  const { t } = useTheme();
  const me = m.role === "user";
  return (
    <Animated.View entering={FadeInUp.springify().damping(16)} style={[styles.bubble, me ? { alignSelf: "flex-end", backgroundColor: t.blue, borderBottomRightRadius: 6 } : { alignSelf: "flex-start", backgroundColor: t.surface, borderColor: t.line, borderWidth: 1, borderBottomLeftRadius: 6 }]}>
      {m.content ? <Txt style={{ color: me ? "#fff" : t.ink }} selectable>{m.content}</Txt> : <Dots />}
    </Animated.View>
  );
}

function Dots() {
  const { t } = useTheme();
  return <View style={{ flexDirection: "row", gap: 5, paddingVertical: 6 }}>{[0, 1, 2].map((i) => <Dot key={i} i={i} color={t.faint} />)}</View>;
}
function Dot({ i, color }: { i: number; color: string }) {
  const y = useSharedValue(0);
  useEffect(() => { y.value = withDelay(i * 140, withRepeat(withSequence(withTiming(-5, { duration: 260 }), withTiming(0, { duration: 260 })), -1)); }, [y, i]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }, a]} />;
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  ava: { width: 44, height: 50 },
  inputBar: { paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1 },
  input: { flexDirection: "row", alignItems: "flex-end", gap: 8, borderRadius: 22, borderWidth: 1, paddingLeft: 16, paddingRight: 6, paddingVertical: 6 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sugg: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, paddingHorizontal: 16, minHeight: 54 },
  bubble: { maxWidth: "86%", borderRadius: 20, paddingHorizontal: 15, paddingVertical: 11 },
});
