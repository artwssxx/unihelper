import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { looksLikeContact, type Message } from "@/lib/community";
import { chatRows, mergeMessages, withoutBlockedMessages, type ChatRow } from "@/lib/communityView";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { C, errText } from "./api";
import { clock, dayLabel, go, goBack, toast } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Btn, EmptyState, RoundBtn, useKeyboardOpen } from "./kit";
import { paths } from "./nav";
import { confirmUnblock, useLivePoll, useSafety } from "./safety";
import { ActionSheet, type SheetAction } from "./sheets";
import { getCommunity, loadChats, loadMe, markChatRead, useCommunity } from "./store";

// Чат (как /community/chats?c=… на сайте): новые сообщения — опросом раз в 4 с, пока экран открыт и приложение
// не свёрнуто; телефон, адрес или контакт в сообщении — предупреждение до отправки; удержать сообщение —
// скопировать или пожаловаться; блокировка — из меню чата.

type Pending = { key: string; body: string; at: string; state: "sending" | "failed"; error?: string };
type Row = ChatRow | { kind: "pending"; key: string; p: Pending };

const POLL_MS = 4000;
let seq = 0;
const pendingKey = () => `p${Date.now()}-${++seq}`;
const nowIso = () => new Date().toISOString();

export function ChatScreen() {
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const kb = useKeyboardOpen();
  const params = useLocalSearchParams<{ id: string; title?: string; kind?: string; peer?: string; draft?: string; org?: string }>();
  const id = String(params.id ?? "");
  const c = useCommunity();
  const summary = c.chats?.find((x) => x.id === id) ?? null;
  const kind: "direct" | "org" = summary?.kind ?? (params.kind === "org" ? "org" : "direct");
  const title = summary?.title ?? params.title ?? tr("Чат");
  const peerId = summary?.peerId ?? params.peer ?? null;
  const myId = c.me?.profile?.userId ?? null;

  const [msgs, setMsgs] = useState<Message[] | null>(null);
  const [gone, setGone] = useState(false);
  const [text, setText] = useState(() => params.draft ?? "");
  const [warn, setWarn] = useState(false);
  const [closedByPeer, setClosedByPeer] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [menu, setMenu] = useState(false);
  const [msgMenu, setMsgMenu] = useState<Message | null>(null);
  // Сообщения первой загрузки появляются сразу; с анимацией — только новые (их id больше).
  const [baseId, setBaseId] = useState<number | null>(null);
  const safety = useSafety();
  const input = useRef<TextInputInstance>(null);
  const lastId = useRef(0);
  const inflight = useRef(false);

  const iBlocked = kind === "direct" && Boolean(peerId && c.blocked.includes(peerId));
  const blocked = iBlocked || closedByPeer;

  const pull = useCallback(async () => {
    if (!id || inflight.current) return;
    inflight.current = true;
    const r = await C.messages(id, lastId.current);
    inflight.current = false;
    if (!r.ok) {
      if (r.status === 404) setGone(true);
      setMsgs((m) => m ?? []);
      return;
    }
    const items = r.data.items;
    for (const m of items) if (m.id > lastId.current) lastId.current = m.id;
    setMsgs((m) => (items.length ? mergeMessages(m, items) : (m ?? [])));
    const top = lastId.current;
    setBaseId((b) => b ?? top);
    markChatRead(id);
  }, [id]);

  useFocusEffect(useCallback(() => {
    void pull();
    // Открыли чат по ссылке или уведомлению: подтягиваем карточку и список чатов (название, собеседник).
    if (!getCommunity().me) void loadMe();
    if (!getCommunity().chats) void loadChats();
  }, [pull]));
  useLivePoll(pull, POLL_MS, !gone);

  async function send(force = false, again?: Pending) {
    const body = (again?.body ?? text).trim();
    if (!body || blocked) return;
    if (!force && looksLikeContact(body)) {
      setWarn(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    setWarn(false);
    const key = again?.key ?? pendingKey();
    const at = nowIso();
    setPending((p) => (again ? p.map((x) => (x.key === key ? { ...x, state: "sending" } : x)) : [...p, { key, body, at, state: "sending" }]));
    if (!again) setText("");
    const r = await C.send(id, body);
    if (r.ok) {
      const mine: Message = { id: r.data.id, userId: myId, author: c.me?.profile?.name ?? "", body, createdAt: at, mine: true };
      setMsgs((m) => mergeMessages(m, [mine]));
      setPending((p) => p.filter((x) => x.key !== key));
      void pull();
      void loadChats();
    } else {
      if (r.error === "blocked") setClosedByPeer(true);
      setPending((p) => p.map((x) => (x.key === key ? { ...x, state: "failed", error: errText(r, "Не отправилось. Попробуй ещё раз.") } : x)));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  }

  const visible = useMemo(() => (msgs ? withoutBlockedMessages(msgs, c.blocked) : null), [msgs, c.blocked]);
  const rows: Row[] = useMemo(() => {
    const base: Row[] = visible ? chatRows(visible) : [];
    const p: Row[] = pending.map((x) => ({ kind: "pending" as const, key: x.key, p: x }));
    return [...base, ...p].reverse(); // список перевёрнут: новые — снизу, у строки ввода
  }, [visible, pending]);

  const headerActions: SheetAction[] =
    kind === "direct" && peerId
      ? [
          { label: "Карточка участника", glyph: "user", onPress: () => go(paths.member(peerId)) },
          { label: "Пожаловаться на участника", glyph: "flag", danger: true, onPress: () => safety.report({ type: "profile", id: peerId, blockable: iBlocked ? undefined : { userId: peerId, name: title } }) },
          iBlocked
            ? { label: "Разблокировать", glyph: "unlock", onPress: () => confirmUnblock(peerId, title) }
            : { label: "Заблокировать", glyph: "ban", danger: true, hint: "Переписка станет недоступна, вы перестанете видеть друг друга", onPress: () => safety.block(peerId, title) },
        ]
      : [
          ...(params.org ? [{ label: "Об организации", glyph: "people" as const, onPress: () => go(paths.org(params.org!)) }] : []),
          { label: "Скопировать название", glyph: "copy", onPress: () => { void Clipboard.setStringAsync(title); toast("Скопировано"); } },
        ];

  const msgActions = (m: Message): SheetAction[] => [
    { label: "Скопировать текст", glyph: "copy", onPress: () => { void Clipboard.setStringAsync(m.body); toast("Скопировано"); } },
    ...(!m.mine ? [{ label: "Пожаловаться на сообщение", glyph: "flag" as const, danger: true, onPress: () => safety.report({ type: "message", id: m.id, blockable: m.userId ? { userId: m.userId, name: m.author } : undefined }) }] : []),
    ...(!m.mine && m.userId ? [{ label: "Заблокировать автора", glyph: "ban" as const, danger: true, onPress: () => safety.block(m.userId!, m.author) }] : []),
  ];

  const openPeer = () => {
    if (kind === "direct" && peerId) go(paths.member(peerId));
    else if (params.org) go(paths.org(params.org));
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Sky />
      <View style={[styles.head, { paddingTop: ins.top + 8, borderBottomColor: t.line, backgroundColor: t.bg }]}>
        <RoundBtn glyph="back" label="Назад" onPress={goBack} />
        <Press onPress={openPeer} haptic="select" scale={0.98} style={styles.who} accessibilityRole="button" accessibilityLabel={kind === "org" ? "Об организации" : "Карточка участника"}>
          <Avatar name={title} id={peerId ?? id} size={42} org={kind === "org"} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="title" noTranslate numberOfLines={1}>{title}</Txt>
            <Txt v="tiny" color="faint" numberOfLines={1}>{kind === "org" ? "общий чат организации" : "личные сообщения"}</Txt>
          </View>
        </Press>
        <RoundBtn glyph="more" label="Меню чата" onPress={() => setMenu(true)} />
      </View>

      {gone ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 18 }}>
          <EmptyState glyph="chat" title="Чат не найден" text="Возможно, ты больше не участник этого чата." action={<Btn title="К чатам" kind="ghost" onPress={() => go(paths.hub("chats"))} />} />
        </View>
      ) : visible === null ? (
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 16, gap: 10 }}>
          <Skeleton w="62%" h={44} r={20} />
          <Skeleton w="48%" h={44} r={20} style={{ alignSelf: "flex-end" }} />
          <Skeleton w="70%" h={60} r={20} />
          <Skeleton w="40%" h={44} r={20} style={{ alignSelf: "flex-end" }} />
        </View>
      ) : rows.length === 0 ? (
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 16 }}>
          <Animated.View entering={FadeInDown.duration(420)} style={[styles.first, { backgroundColor: t.surface, borderColor: t.line }]}>
            <View style={[styles.firstIcon, { backgroundColor: t.infoBg }]}><Glyph name="chat" size={26} color={t.accent} /></View>
            <Txt v="title" style={{ textAlign: "center" }}>Напиши первым</Txt>
            <Txt v="small" color="muted" style={{ textAlign: "center" }}>Представься и расскажи, чем хочешь заниматься. Общайтесь здесь — телефон и адрес не нужны, пока вы лично не знакомы.</Txt>
            <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Удержи сообщение, чтобы скопировать его или пожаловаться.</Txt>
          </Animated.View>
        </View>
      ) : (
        <FlatList
          data={rows}
          inverted
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12 }}
          renderItem={({ item }) => (
            item.kind === "day" ? <DayPill day={item.day} />
              : item.kind === "pending" ? <PendingBubble p={item.p} onRetry={() => void send(true, item.p)} onDrop={() => setPending((p) => p.filter((x) => x.key !== item.key))} />
                : <Bubble row={item} org={kind === "org"} animate={baseId != null && item.m.id > baseId} onLong={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setMsgMenu(item.m); }} onAuthor={() => item.m.userId && go(paths.member(item.m.userId))} />
          )}
        />
      )}

      {!gone && (
        <View style={[styles.inputBar, { paddingBottom: kb ? 10 : ins.bottom + 10, borderTopColor: t.line, backgroundColor: t.bg }]}>
          {warn && (
            <Animated.View entering={FadeInUp.duration(220)} style={[styles.warn, { backgroundColor: t.warnBg }]}>
              <View style={{ flexDirection: "row", gap: 9 }}>
                <Glyph name="shield" size={18} color={t.warn} width={2.1} />
                <Txt v="small" style={{ flex: 1, color: t.ink }}>Похоже, в сообщении телефон, адрес или контакт. Лучше общаться здесь, пока вы лично не знакомы.</Txt>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Btn small kind="ghost" title="Исправить" onPress={() => { setWarn(false); input.current?.focus(); }} style={{ flex: 1 }} />
                <Btn small kind="soft" title="Всё равно отправить" onPress={() => void send(true)} style={{ flex: 1 }} />
              </View>
            </Animated.View>
          )}
          {blocked ? (
            <Animated.View entering={FadeIn.duration(220)} style={[styles.blocked, { backgroundColor: t.fill }]}>
              <Glyph name="ban" size={18} color={t.muted} />
              <Txt v="small" color="muted" style={{ flex: 1 }}>{iBlocked ? "Участник заблокирован. Переписка недоступна." : "Переписка с этим участником недоступна."}</Txt>
              {iBlocked && peerId && <Btn small kind="ghost" title="Разблокировать" onPress={() => confirmUnblock(peerId, title)} />}
            </Animated.View>
          ) : (
            <View style={styles.inputRow}>
              <View style={[styles.input, { backgroundColor: t.surface, borderColor: warn ? t.warn : t.line2 }]}>
                <TextInput
                  ref={input}
                  value={text}
                  onChangeText={(v) => { setText(v); if (warn) setWarn(false); }}
                  placeholder={tr("Сообщение")}
                  placeholderTextColor={t.faint}
                  multiline
                  maxLength={2000}
                  accessibilityLabel={tr("Сообщение")}
                  style={[styles.field, { color: t.ink }]}
                />
                {text.length > 1800 && <Txt v="tiny" color="faint" style={{ alignSelf: "flex-end", paddingBottom: 12 }}>{`${text.length}/2000`}</Txt>}
              </View>
              <Press onPress={() => void send()} haptic="medium" disabled={!text.trim()} accessibilityRole="button" accessibilityLabel="Отправить"
                style={[styles.send, { backgroundColor: text.trim() ? t.blue : t.fill }]}>
                <Glyph name="send" size={19} color={text.trim() ? "#fff" : t.faint} width={2.1} />
              </Press>
            </View>
          )}
        </View>
      )}

      <ActionSheet open={menu} onClose={() => setMenu(false)} title={title} titleUser
        sub={kind === "direct" ? "Если собеседник просит телефон, адрес, фото или деньги — пожалуйся и заблокируй. Модератор проверит." : "Сообщения видят все участники организации."}
        actions={headerActions} />
      <ActionSheet open={Boolean(msgMenu)} onClose={() => setMsgMenu(null)} title={msgMenu?.mine ? "Моё сообщение" : "Сообщение"} sub={msgMenu?.body} subUser actions={msgMenu ? msgActions(msgMenu) : []} />
      {safety.sheet}
    </KeyboardAvoidingView>
  );
}

function DayPill({ day }: { day: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.day, { backgroundColor: t.dark ? "rgba(18,29,75,0.85)" : "rgba(255,255,255,0.85)", borderColor: t.line }]}>
      <Txt v="tiny" color="muted">{dayLabel(day)}</Txt>
    </View>
  );
}

function Bubble({ row, org, animate, onLong, onAuthor }: { row: Extract<ChatRow, { kind: "msg" }>; org: boolean; animate: boolean; onLong: () => void; onAuthor: () => void }) {
  const { t } = useTheme();
  const { m, head, tail } = row;
  const mine = m.mine;
  const showAva = org && !mine;
  return (
    <Animated.View entering={animate ? FadeInUp.springify().damping(17) : undefined} style={[styles.msgRow, { justifyContent: mine ? "flex-end" : "flex-start", marginTop: head ? 8 : 2 }]}>
      {showAva && (
        <View style={{ width: 32, alignSelf: "flex-end" }}>
          {tail ? <Press onPress={onAuthor} haptic="select" accessibilityLabel={m.author}><Avatar name={m.author} id={m.userId ?? undefined} size={30} /></Press> : null}
        </View>
      )}
      <Press onLongPress={onLong} delayLongPress={320} haptic={false} scale={0.98} accessibilityHint={tr("Удержи — скопировать или пожаловаться")}
        style={[
          styles.bubble,
          mine ? { backgroundColor: t.blue } : { backgroundColor: t.surface, borderColor: t.line, borderWidth: 1 },
          tail && (mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }),
        ]}>
        {showAva && head ? <Txt v="tiny" noTranslate style={{ color: t.accent, fontFamily: FONT.bold, marginBottom: 2 }}>{m.author}</Txt> : null}
        <Txt noTranslate selectable={false} style={{ color: mine ? "#fff" : t.ink, fontSize: 15.5, lineHeight: 21 }}>{m.body}</Txt>
        <Txt v="tiny" style={{ color: mine ? "rgba(255,255,255,0.72)" : t.faint, alignSelf: "flex-end", marginTop: 2, fontSize: 10.5 }}>{clock(m.createdAt)}</Txt>
      </Press>
    </Animated.View>
  );
}

function PendingBubble({ p, onRetry, onDrop }: { p: Pending; onRetry: () => void; onDrop: () => void }) {
  const { t } = useTheme();
  const failed = p.state === "failed";
  return (
    <Animated.View entering={FadeInUp.springify().damping(17)} style={[styles.msgRow, { justifyContent: "flex-end", marginTop: 8 }]}>
      <View style={{ alignItems: "flex-end", gap: 4, maxWidth: "82%" }}>
        <Press onPress={failed ? onRetry : undefined} onLongPress={failed ? onDrop : undefined} haptic={failed ? "light" : false} scale={0.98}
          style={[styles.bubble, { maxWidth: "100%", backgroundColor: t.blue, opacity: failed ? 0.55 : 0.8, borderBottomRightRadius: 6 }]}>
          <Txt noTranslate style={{ color: "#fff", fontSize: 15.5, lineHeight: 21 }}>{p.body}</Txt>
          <View style={{ alignSelf: "flex-end", marginTop: 2 }}>{failed ? <Glyph name="alert" size={13} color="#fff" /> : <ActivityIndicator size="small" color="rgba(255,255,255,0.8)" style={{ transform: [{ scale: 0.6 }] }} />}</View>
        </Press>
        {failed && <Txt v="tiny" style={{ color: t.bad }}>{`${p.error ?? "Не отправилось."} ${tr("Нажми — повторить, удержи — убрать.")}`}</Txt>}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1 },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  first: { borderWidth: 1, borderRadius: 24, padding: 20, alignItems: "center", gap: 8 },
  firstIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  day: { alignSelf: "center", borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginVertical: 10 },
  msgRow: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  bubble: { maxWidth: "80%", borderRadius: 20, paddingHorizontal: 13, paddingTop: 8, paddingBottom: 6 },
  inputBar: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10, gap: 8 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: { flex: 1, flexDirection: "row", borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, minHeight: 46 },
  field: { flex: 1, fontFamily: FONT.regular, fontSize: 15.5, maxHeight: 130, paddingTop: 12, paddingBottom: 12 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  warn: { borderRadius: 16, padding: 12, gap: 10 },
  blocked: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 10, minHeight: 50 },
});
