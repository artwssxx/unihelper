import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import type { PublicProfile } from "@/lib/community";
import { cardDraft } from "@/lib/communityView";
import { friendLink, matchPerson, parseFriendCode, type FriendPerson, type Relation } from "@/lib/friends";
import { tr, trf, useLang } from "~/i18n";
import { track } from "~/lib/analytics";
import { SITE } from "~/lib/config";
import { useData } from "~/lib/data";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT, NIGHT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { C, errText } from "~/features/community/api";
import { go, toast } from "~/features/community/format";
import { Glyph } from "~/features/community/glyphs";
import { Avatar, Btn, CardSkeletons, EmptyState, Field, Meta, Note, Panel, RoundBtn } from "~/features/community/kit";
import { openDirect, paths } from "~/features/community/nav";
import { useSafety } from "~/features/community/safety";
import { ActionSheet } from "~/features/community/sheets";
import { Shell } from "~/features/community/Shell";
import { loadMe, rememberProfiles } from "~/features/community/store";
import { F, friendAction, loadFriends, setMyCode, useFriends } from "./api";

// Друзья (как /community/friends сайта): моя ссылка «добавь меня в друзья», добавить по коду, заявки мне и от меня,
// список друзей с поиском. «Написать» — личный чат комьюнити. Контактов нет — только карточка участника; блокировка
// прячет людей друг от друга и удаляет дружбу (сервер). ?add=<код> — карточка «добавить в друзья» по ссылке /f/<код>.

export function FriendsScreen() {
  const { t } = useTheme();
  useLang();
  const params = useLocalSearchParams<{ add?: string }>();
  const st = useFriends();
  const safety = useSafety();
  const [preview, setPreview] = useState<string | null>(parseFriendCode(params.add));
  const [seenAdd, setSeenAdd] = useState(params.add ?? "");
  const [pulling, setPulling] = useState(false);
  const [actErr, setActErr] = useState<string | null>(null);
  const [menu, setMenu] = useState<FriendPerson | null>(null);
  if ((params.add ?? "") !== seenAdd) {
    setSeenAdd(params.add ?? "");
    const code = parseFriendCode(params.add);
    if (code) setPreview(code);
  }

  useFocusEffect(useCallback(() => { void loadFriends(); }, []));
  const d = st.data;

  async function act(action: "accept" | "decline" | "cancel" | "remove", p: FriendPerson) {
    setActErr(null);
    const r = await friendAction(action, p.userId);
    if (!r.ok) return setActErr(errText(r));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (action === "accept") {
      track("friend_accept");
      toast("Теперь вы друзья");
    }
  }
  const remove = (p: FriendPerson) =>
    Alert.alert(trf("Удалить «#» из друзей?", p.name), tr("Переписка останется."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: () => void act("remove", p) },
    ]);
  async function write(p: PublicProfile) {
    setActErr(null);
    const e = await openDirect(p.userId, p.name);
    if (e) setActErr(e);
  }
  const openMember = (p: PublicProfile) => {
    rememberProfiles([p]);
    go(paths.member(p.userId));
  };

  return (
    <Shell
      right={<RoundBtn glyph="chat" label="Мои чаты" onPress={() => go(paths.hub("chats"))} />}
      onRefresh={async () => { setPulling(true); await loadFriends(); setPulling(false); }}
      refreshing={pulling}
    >
      <Animated.View entering={FadeInDown.duration(460)} style={{ gap: 6 }}>
        <Txt v="eyebrow">Комьюнити</Txt>
        <Txt v="h1">Мои <Txt v="h1" serif style={{ color: t.acc, fontSize: 40, lineHeight: 40 }}>друзья</Txt></Txt>
        <Txt v="small" color="muted">Одноклассники и ребята из комьюнити: переписка внутри UniHelper и ивенты вместе. Телефон и почта не показываются.</Txt>
      </Animated.View>

      {preview && d && (
        <AddPreview code={preview} hasCard={d.hasCard} onClose={() => setPreview(null)} onWrite={write} />
      )}

      {st.notReady ? (
        <EmptyState glyph="people" title="Друзья появятся совсем скоро" text="Раздел ещё настраивается. Пока можно звать на ивенты ссылкой — кнопка «Поделиться ивентом» на экране ивента." />
      ) : st.error && !d ? (
        <Note kind="bad" glyph="alert" action={<Btn small kind="ghost" title="Попробовать снова" onPress={() => void loadFriends()} style={{ alignSelf: "flex-start", marginLeft: 26 }} />}>{st.error}</Note>
      ) : !d ? (
        <CardSkeletons n={3} avatar />
      ) : (
        <>
          {!d.hasCard ? <QuickCard /> : <MyLink code={d.code} onPreview={setPreview} />}
          {actErr && <Note kind="bad" glyph="alert">{actErr}</Note>}

          {d.incoming.length > 0 && (
            <Section title="Заявки в друзья" count={d.incoming.length}>
              {d.incoming.map((p, i) => (
                <PersonRow key={p.userId} p={p} delay={i * 40} onPress={() => openMember(p)}>
                  <View style={styles.actions}>
                    <Btn small title="Принять" glyph="check" onPress={() => void act("accept", p)} style={{ flex: 1 }} />
                    <Btn small kind="ghost" title="Отклонить" onPress={() => void act("decline", p)} style={{ flex: 1 }} />
                  </View>
                </PersonRow>
              ))}
            </Section>
          )}

          <FriendList friends={d.friends} onWrite={write} onMore={setMenu} onOpen={openMember} />

          {d.outgoing.length > 0 && (
            <Section title="Ждут ответа" count={d.outgoing.length}>
              {d.outgoing.map((p, i) => (
                <PersonRow key={p.userId} p={p} note="заявка отправлена" delay={i * 40} onPress={() => openMember(p)}>
                  <Btn small kind="ghost" title="Отменить заявку" onPress={() => void act("cancel", p)} style={{ alignSelf: "flex-start" }} />
                </PersonRow>
              ))}
            </Section>
          )}
        </>
      )}

      <ActionSheet open={Boolean(menu)} onClose={() => setMenu(null)} title={menu?.name} titleUser actions={menu ? [
        { label: "Написать", glyph: "chat", onPress: () => void write(menu) },
        { label: "Карточка участника", glyph: "user", onPress: () => openMember(menu) },
        { label: "Удалить из друзей", glyph: "trash", onPress: () => remove(menu) },
        { label: "Пожаловаться", glyph: "flag", danger: true, onPress: () => safety.report({ type: "profile", id: menu.userId, blockable: { userId: menu.userId, name: menu.name } }) },
        { label: "Заблокировать", glyph: "ban", danger: true, hint: "Вы перестанете видеть друг друга, дружба закроется", onPress: () => safety.block(menu.userId, menu.name, () => void loadFriends()) },
      ] : []} />
      {safety.sheet}
    </Shell>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Txt v="h3">{title} <Txt v="h3" color="faint" noTranslate>{`· ${count}`}</Txt></Txt>
      {children}
    </View>
  );
}

function PersonRow({ p, note, delay = 0, onPress, children }: { p: PublicProfile; note?: string; delay?: number; onPress: () => void; children?: ReactNode }) {
  return (
    <Panel delay={delay} style={{ gap: 12 }}>
      <View style={styles.row}>
        <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={46} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="title" noTranslate numberOfLines={1} onPress={onPress}>{p.name}</Txt>
          <Meta p={p} />
          {note ? <Txt v="tiny" color="faint">{note}</Txt> : null}
        </View>
      </View>
      {children}
    </Panel>
  );
}

function FriendList({ friends, onWrite, onMore, onOpen }: { friends: FriendPerson[]; onWrite: (p: FriendPerson) => void; onMore: (p: FriendPerson) => void; onOpen: (p: FriendPerson) => void }) {
  const [q, setQ] = useState("");
  const list = friends.filter((p) => matchPerson(p, q));
  return (
    <Section title="Мои друзья" count={friends.length}>
      {!friends.length ? (
        <EmptyState glyph="people" title="Друзей пока нет" text="Отправь свою ссылку однокласснику или добавь человека из раздела «Люди» — кнопкой «В друзья» на его карточке." action={<Btn small kind="ghost" title="Люди в комьюнити" glyph="search" onPress={() => go(paths.hub("people"))} />} />
      ) : (
        <>
          {friends.length > 5 && <Field label="Найти друга" value={q} onChangeText={setQ} max={60} placeholder="Имя, город или навык" autoCorrect={false} />}
          {!list.length ? (
            <Txt v="small" color="muted">Никого не нашли по этому слову.</Txt>
          ) : (
            list.map((p, i) => (
              <Panel key={p.userId} delay={i * 30} onPress={() => onOpen(p)} onLongPress={() => onMore(p)} label={p.name} style={styles.friend}>
                <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={46} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt v="title" noTranslate numberOfLines={1}>{p.name}</Txt>
                  <Meta p={p} />
                </View>
                <Btn small title="Написать" onPress={() => onWrite(p)} />
                <RoundMore onPress={() => onMore(p)} label={trf("Ещё: #", p.name)} />
              </Panel>
            ))
          )}
        </>
      )}
    </Section>
  );
}

function RoundMore({ onPress, label }: { onPress: () => void; label: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" scale={0.9} accessibilityRole="button" accessibilityLabel={label} style={[styles.more, { borderColor: t.line2 }]}>
      <Glyph name="more" size={18} color={t.muted} />
    </Press>
  );
}

/** Моя ссылка для друзей: поделиться, скопировать, сменить; добавить по коду или ссылке друга. */
function MyLink({ code, onPreview }: { code: string | null; onPreview: (code: string) => void }) {
  const { t } = useTheme();
  const [input, setInput] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!code) return null;
  const link = friendLink(SITE, code);
  const share = () => Share.share({ message: `${tr("Добавь меня в друзья в UniHelper")}\n${link}` }).catch(() => {});
  const copy = async () => {
    await Clipboard.setStringAsync(link).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const reset = () =>
    Alert.alert(tr("Сменить ссылку?"), tr("Старая перестанет работать — заявки по ней больше не придут."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Сменить"),
        onPress: async () => {
          setBusy(true);
          const r = await F.resetCode();
          setBusy(false);
          if (r.ok) { setMyCode(r.data.code); toast("Ссылка обновлена"); }
          else Alert.alert(tr("Не получилось"), tr(errText(r)));
        },
      },
    ]);
  const add = () => {
    const c = parseFriendCode(input);
    setBad(!c);
    if (c) { onPreview(c); setInput(""); }
  };
  return (
    <Animated.View entering={FadeInDown.delay(80).duration(420)}>
      <Card enamel="navy" style={{ gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Txt v="h3" color="white">Позови одноклассников</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.8)" }}>Отправь ссылку другу: он откроет её, войдёт в UniHelper и пришлёт заявку — ты её примешь.</Txt>
        </View>
        <View style={[styles.link, { backgroundColor: "rgba(255,255,255,0.1)" }]}>
          <Txt v="small" color="white" noTranslate numberOfLines={1} style={{ flex: 1 }}>{link.replace(/^https?:\/\//, "")}</Txt>
          <View style={styles.codeBox}>
            <Txt v="tiny" style={{ color: "rgba(255,255,255,0.6)" }}>код</Txt>
            <Txt noTranslate style={styles.code}>{code}</Txt>
          </View>
        </View>
        <View style={styles.actions}>
          <DarkBtn title="Поделиться" glyph="send" onPress={share} primary />
          <DarkBtn title={copied ? "Скопировано" : "Скопировать"} glyph={copied ? "check" : "copy"} onPress={() => void copy()} />
        </View>
        <DarkBtn title="Сменить ссылку" glyph="refresh" onPress={reset} disabled={busy} small />
      </Card>
      <Panel delay={140} style={{ marginTop: 12 }}>
        <Field
          label="Код или ссылка друга"
          value={input}
          onChangeText={(v) => { setInput(v); setBad(false); }}
          max={300}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="Например, K7M2Q9XA"
          returnKeyType="search"
          onSubmitEditing={add}
          hint={bad ? undefined : "8 букв и цифр — из ссылки друга или как он продиктует."}
        />
        {bad && <Txt v="small" style={{ color: t.bad }}>Это не похоже на код: 8 букв и цифр, например K7M2Q9XA.</Txt>}
        <Btn title="Найти" glyph="plus" kind="soft" onPress={add} disabled={!input.trim()} />
      </Panel>
    </Animated.View>
  );
}

/** Кнопка на тёмной эмали: главная — светлая, остальные — полупрозрачные. */
function DarkBtn({ title, glyph, onPress, primary, disabled, small }: { title: string; glyph: "send" | "copy" | "check" | "refresh"; onPress: () => void; primary?: boolean; disabled?: boolean; small?: boolean }) {
  const fg = primary ? NIGHT.bg : "#fff";
  return (
    <Press onPress={onPress} disabled={disabled} haptic={primary ? "medium" : "select"} scale={0.96} accessibilityRole="button"
      style={[styles.dark, { backgroundColor: primary ? NIGHT.ink : "rgba(255,255,255,0.12)", opacity: disabled ? 0.5 : 1 }, small ? styles.darkSmall : { flex: 1 }]}>
      <Glyph name={glyph} size={small ? 15 : 17} color={fg} width={2.2} />
      <Txt v="small" style={{ color: fg, fontSize: small ? 13 : 14 }} numberOfLines={1}>{title}</Txt>
    </Press>
  );
}

/** Карточка по ссылке /f/<код>: кто зовёт и кнопка по тому, кто мы друг другу. */
function AddPreview({ code, hasCard, onClose, onWrite }: { code: string; hasCard: boolean; onClose: () => void; onWrite: (p: PublicProfile) => void }) {
  const { t } = useTheme();
  // Ответ сервера — для своего кода: пока по новому коду ответа нет, показываем загрузку.
  const [res, setRes] = useState<{ code: string; d: { person: PublicProfile; relation: Relation } | null; err: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    F.byCode(code).then((r) => {
      if (off) return;
      if (r.ok) setRes({ code, d: { person: r.data.person, relation: r.data.relation }, err: null });
      else setRes({ code, d: null, err: errText(r, "Ссылка не работает. Попроси друга прислать новую.") });
    });
    return () => { off = true; };
  }, [code]);
  const cur = res?.code === code ? res : null;
  const d = cur?.d ?? null;
  const err = cur?.err ?? null;
  const setD = (next: { person: PublicProfile; relation: Relation }) => setRes({ code, d: next, err: null });
  const setErr = (e: string | null) => setRes((x) => (x ? { ...x, err: e } : x));
  async function send(action: "request" | "accept") {
    if (!d) return;
    setBusy(true);
    const r = action === "request" ? await F.requestByCode(code) : await F.act("accept", d.person.userId);
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    track(action === "request" ? "friend_request" : "friend_accept", { source: "link" });
    setD({ ...d, relation: r.data.relation ?? (action === "accept" ? "friends" : "outgoing") });
    void loadFriends();
  }
  const p = d?.person;
  return (
    <Animated.View entering={FadeInDown.duration(380)} layout={LinearTransition}>
      <Card style={{ gap: 12, borderWidth: 2, borderColor: t.accent }}>
        <View style={styles.row}>
          <Txt v="eyebrow" style={{ flex: 1 }}>Приглашение в друзья</Txt>
          <RoundBtn glyph="close" label="Закрыть" onPress={onClose} />
        </View>
        {!d && !err && <CardSkeletons n={1} avatar />}
        {err && <Txt v="small" style={{ color: t.bad }}>{err}</Txt>}
        {p && d && (
          <Animated.View entering={FadeIn.duration(250)} style={{ gap: 12 }}>
            <View style={styles.row}>
              <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={58} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Txt v="h3" noTranslate numberOfLines={1}>{p.name}</Txt>
                <Meta p={p} />
              </View>
            </View>
            {p.bio ? <Txt v="small" color="muted" noTranslate numberOfLines={3}>{p.bio}</Txt> : null}
            {d.relation === "self" ? (
              <Txt v="small">Это твоя ссылка — отправь её друзьям.</Txt>
            ) : d.relation === "friends" ? (
              <View style={styles.actions}>
                <View style={[styles.pill, { backgroundColor: t.goodBg }]}><Glyph name="check" size={14} color={t.good} width={2.4} /><Txt v="tiny" style={{ color: t.good }}>вы друзья</Txt></View>
                <Btn small title="Написать" glyph="chat" onPress={() => onWrite(p)} />
              </View>
            ) : d.relation === "outgoing" ? (
              <Txt v="small">Заявка отправлена — когда друг примет её, он появится в списке.</Txt>
            ) : !hasCard ? (
              <Txt v="small">Сначала создай карточку участника ниже — по ней друг поймёт, кто ты.</Txt>
            ) : d.relation === "incoming" ? (
              <Btn title="Принять заявку" glyph="check" loading={busy} onPress={() => void send("accept")} />
            ) : (
              <Btn title="Добавить в друзья" glyph="plus" loading={busy} onPress={() => void send("request")} />
            )}
          </Animated.View>
        )}
      </Card>
    </Animated.View>
  );
}

/** Нет карточки участника: имя (из анкеты), класс, город и направление — одной кнопкой; в поиске людей карточку не показываем. */
function QuickCard() {
  const { t } = useTheme();
  const { me } = useData();
  const suggested = cardDraft(null, me?.data.profile, me?.data.contact?.fullName || me?.user.name).name;
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const value = name ?? suggested;
  async function create() {
    setBusy(true);
    setMsg(null);
    const p = me?.data.profile;
    const r = await C.saveCard({ name: value.trim(), grade: p?.grade ?? null, city: p?.city || null, major: p?.major || null, bio: "", skills: [], lookingFor: "", visible: false });
    setBusy(false);
    if (!r.ok) return setMsg(errText(r, "Не удалось сохранить."));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    void loadMe();
    void loadFriends();
  }
  return (
    <Panel delay={60}>
      <Txt v="h3">Как тебя увидят друзья</Txt>
      <Txt v="small" color="muted">Друзья видят имя, класс, город и направление из анкеты — без телефона и почты. В общем поиске людей карточку не покажем, это можно включить в комьюнити.</Txt>
      <Field label="Имя для друзей" value={value} onChangeText={setName} max={60} placeholder="Азиз К." autoCapitalize="words" />
      {msg && <Txt v="small" style={{ color: t.bad }}>{msg}</Txt>}
      <Btn title={busy ? "Сохраняем…" : "Готово"} loading={busy} disabled={value.trim().length < 2} onPress={() => void create()} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  actions: { flexDirection: "row", gap: 10, alignItems: "center" },
  friend: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  more: { width: 40, height: 40, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  dark: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 46, paddingHorizontal: 14, borderRadius: 14 },
  darkSmall: { minHeight: 38, paddingHorizontal: 12, borderRadius: 12, alignSelf: "flex-start" },
  link: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, paddingLeft: 13, paddingRight: 8, paddingVertical: 8 },
  codeBox: { alignItems: "flex-end", paddingHorizontal: 6 },
  code: { fontFamily: FONT.heavy, fontSize: 15, letterSpacing: 2, color: "#fff" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
});
